#!/usr/bin/env node
// Viruette Demo Vault — media manager.
//
// Turns a recording into the three encrypted files the app needs (a small streaming copy,
// the untouched original for downloads, and the song analysis that drives the visuals),
// updates the encrypted track list and, with `publish`, pushes them to the `media` branch.
//
//   npm run vault -- init                       create a new vault (asks for a passphrase)
//   npm run vault -- add <file> --id hibernator [--title ..] [--theme ..] [--order n]
//                        [--version v2] [--notes ".."] [--bpm 138] [--downbeat 0..3]
//                                               add a song or replace its recording
//   npm run vault -- set <id> title="New title" order=2 notes="rough mix" version=v3 theme=swam
//   npm run vault -- events <id> <events.json>  attach hand-timed visual events
//   npm run vault -- list
//   npm run vault -- remove <id>
//   npm run vault -- reanalyze [id]             rebuild analysis (after an app update)
//   npm run vault -- passwd                     change the passphrase (re-encrypts everything)
//   npm run vault -- public                     no passphrase for listeners: anyone with the link gets in
//   npm run vault -- private                    ask for a passphrase again (sets a new one)
//   npm run vault -- pull                       fetch the published vault into media/ (new machine)
//   npm run vault -- publish                    push media/ to the `media` branch (the site rebuilds)
//
// The passphrase is read from $VAULT_PASSPHRASE, else from vault/.passphrase, else asked for.
// Needs: Node 20+, ffmpeg on PATH. Raw recordings never leave your machine unencrypted.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze, packAnalysis, SR, ANALYSIS_VERSION } from '../src/analysis/analyze.js';
import * as vc from '../src/vault/crypto.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MEDIA = process.env.VAULT_MEDIA_DIR || path.join(ROOT, 'media');
const INDEX = path.join(MEDIA, 'vault.json');
const THEMES = ['wretched', 'tired', 'hibernator', 'swam', 'suffocate'];
const die = (m) => { console.error('✖ ' + m); process.exit(1); };
const say = (m) => console.log(m);

const NOTIFY_WORKFLOW = `name: Publish media
# New recordings were pushed: ask the main branch to rebuild the site with them.
on:
  push:
    branches: [media]
permissions:
  actions: write
  contents: read
jobs:
  kick:
    runs-on: ubuntu-latest
    steps:
      - run: gh workflow run deploy.yml --repo "$GITHUB_REPOSITORY" --ref main
        env:
          GH_TOKEN: \${{ github.token }}
`;
function mediaGit() {
  fs.mkdirSync(MEDIA, { recursive: true });
  const git = (...a) => spawnSync('git', ['-C', MEDIA, ...a], { encoding: 'utf8' });
  const top = git('rev-parse', '--show-toplevel');
  if (top.status !== 0 || path.resolve(top.stdout.trim()) !== path.resolve(MEDIA)) {
    const url = process.env.VAULT_REMOTE || spawnSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).stdout.trim();
    if (!url) die('No git remote found. Set VAULT_REMOTE to the repository URL.');
    git('init', '-q', '-b', 'media'); git('remote', 'add', 'origin', url);
  }
  return git;
}

function args(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); opt[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true); }
    else pos.push(a);
  }
  return { pos, opt };
}
async function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((res) => rl.question(q, (a) => { rl.close(); res(a); }));
}
async function passphrase(prompt = 'Vault passphrase: ') {
  if (process.env.VAULT_PASSPHRASE) return process.env.VAULT_PASSPHRASE;
  const f = path.join(ROOT, 'vault', '.passphrase');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  return (await ask(prompt)).trim();
}
function ffmpeg(a, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { input, maxBuffer: 1 << 30 });
  if (r.error) die('ffmpeg is required but was not found on PATH (https://ffmpeg.org/download.html)');
  if (r.status !== 0) die('ffmpeg failed: ' + r.stderr.toString().slice(0, 400));
  return r.stdout;
}
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const today = () => new Date().toISOString().slice(0, 10);
const rid = () => Math.random().toString(36).slice(2, 10);
const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.aif': 'audio/aiff', '.aiff': 'audio/aiff', '.ogg': 'audio/ogg' };

async function open(pass) {
  if (!fs.existsSync(INDEX)) die(`No vault at ${INDEX}. Run: npm run vault -- init`);
  const index = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
  const key = await vc.importKey(await vc.deriveKeyBytes(pass ?? await passphrase(), index.kdf.salt, index.kdf.iterations));
  let body;
  try { body = await vc.decryptJson(key, index.body); } catch { die('Wrong passphrase.'); }
  return { index, key, body };
}
async function save({ index, key, body }) {
  body.tracks.sort((a, b) => a.order - b.order);
  index.body = await vc.encryptJson(key, body);
  index.rev = (index.rev || 0) + 1; index.updated = new Date().toISOString();
  fs.writeFileSync(INDEX, JSON.stringify(index));
}
const rm = (f) => { if (f) { try { fs.unlinkSync(path.join(MEDIA, f)); } catch {} } };
async function put(key, data) { const name = rid() + '.bin'; fs.writeFileSync(path.join(MEDIA, name), await vc.encrypt(key, data)); return name; }

function decodePcm(file) {
  const out = ffmpeg(['-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  return new Float32Array(out.buffer, out.byteOffset, out.length >> 2);
}
function runAnalysis(file, t) {
  const o = t.overrides || {};
  const res = analyze(decodePcm(file), { bpm: o.bpm, beatOffset: o.beatOffset, downbeat: o.downbeat });
  return res;
}

const cmd = {
  async init({ opt }) {
    fs.mkdirSync(MEDIA, { recursive: true });
    if (fs.existsSync(INDEX) && !opt.force) die('A vault already exists here (use --force to start over).');
    const pass = opt.pass || await passphrase('Choose a vault passphrase (share this with the band): ');
    if (vc.normalise(pass).length < 10) die('Use a longer passphrase — four random words is a good shape.');
    const salt = vc.randomSalt();
    const key = await vc.importKey(await vc.deriveKeyBytes(pass, salt));
    const index = { v: 1, kdf: { name: 'PBKDF2-SHA256', iterations: vc.KDF_ITERATIONS, salt }, rev: 0 };
    await save({ index, key, body: { band: 'VIRUETTE', title: 'Proofs of Concept', tracks: [] } });
    say('✔ New vault created in ' + path.relative(ROOT, MEDIA) + '/');
  },

  async add({ pos, opt }) {
    const file = pos[0];
    if (!file || !fs.existsSync(file)) die('Usage: vault add <audio file> --id <track id>');
    const ext = path.extname(file).toLowerCase();
    if (!MIME[ext]) die('Unsupported file type ' + ext + ' (use mp3, wav, m4a, flac or aiff).');
    const v = await open();
    const id = opt.id ? slug(String(opt.id)) : slug(opt.title || path.basename(file, ext));
    let t = v.body.tracks.find((x) => x.id === id);
    const isNew = !t;
    if (isNew) {
      t = { id, title: opt.title || path.basename(file, ext), order: v.body.tracks.length + 1, theme: THEMES.includes(id) ? id : 'wretched', version: 'v1', notes: '', events: [], overrides: {} };
      v.body.tracks.push(t);
    } else if (!opt.version) {
      const m = /^v(\d+)$/.exec(t.version || ''); t.version = m ? 'v' + (+m[1] + 1) : t.version;
    }
    for (const k of ['title', 'theme', 'version', 'notes']) if (opt[k] != null && opt[k] !== true) t[k] = String(opt[k]);
    if (opt.order != null) t.order = +opt.order;
    if (!THEMES.includes(t.theme)) die(`Unknown theme "${t.theme}". Themes: ${THEMES.join(', ')}`);
    t.overrides ||= {};
    for (const k of ['bpm', 'beatOffset', 'downbeat']) if (opt[k] != null) t.overrides[k] = +opt[k];

    say(`${isNew ? 'Adding' : 'Replacing'} “${t.title}” (${t.id}, ${t.version}, theme ${t.theme})`);
    say('  · analysing…');
    const an = runAnalysis(file, t);
    say(`    ${an.meta.duration.toFixed(1)} s, ${an.meta.bpm} BPM${an.meta.grid ? ' (steady grid)' : ' (tracked beats)'}, ${an.meta.sections.length} sections`);
    say('  · encoding streaming copy (AAC)…');
    const tmp = path.join(os.tmpdir(), `vault-${rid()}.m4a`);
    ffmpeg(['-i', file, '-vn', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', opt.bitrate || '192k', '-movflags', '+faststart', tmp]);
    const stream = fs.readFileSync(tmp); fs.unlinkSync(tmp);
    const original = fs.readFileSync(file);
    say('  · encrypting…');
    const old = [t.stream?.file, t.download?.file, t.analysis?.file];
    t.stream = { file: await put(v.key, stream), mime: 'audio/mp4', bytes: stream.length };
    t.download = { file: await put(v.key, original), mime: MIME[ext], bytes: original.length, name: `VIRUETTE - ${t.title} (${t.version})${ext}` };
    t.analysis = { file: await put(v.key, packAnalysis(an)), v: ANALYSIS_VERSION };
    t.duration = an.meta.duration; t.bpm = an.meta.bpm; t.updated = today();
    old.forEach(rm);
    await save(v);
    say(`✔ Done. Streaming ${(stream.length / 1e6).toFixed(1)} MB, download ${(original.length / 1e6).toFixed(1)} MB. Run “npm run vault -- publish” to put it online.`);
  },

  async set({ pos }) {
    const v = await open(); const t = v.body.tracks.find((x) => x.id === pos[0]);
    if (!t) die('No such track. Try: npm run vault -- list');
    for (const kv of pos.slice(1)) {
      const i = kv.indexOf('='); if (i < 0) die('Use key=value'); const k = kv.slice(0, i), val = kv.slice(i + 1);
      if (['title', 'notes', 'version', 'theme'].includes(k)) t[k] = val;
      else if (k === 'order') t.order = +val;
      else if (['bpm', 'beatOffset', 'downbeat'].includes(k)) { t.overrides ||= {}; if (val === '') delete t.overrides[k]; else t.overrides[k] = +val; say('  (run “reanalyze” to apply timing overrides)'); }
      else die('Unknown field ' + k);
    }
    if (!THEMES.includes(t.theme)) die(`Unknown theme. Themes: ${THEMES.join(', ')}`);
    if (t.download) t.download.name = `VIRUETTE - ${t.title} (${t.version})${path.extname(t.download.name)}`;
    await save(v); say('✔ Updated ' + t.id);
  },

  async events({ pos }) {
    const v = await open(); const t = v.body.tracks.find((x) => x.id === pos[0]);
    if (!t) die('No such track.');
    const ev = JSON.parse(fs.readFileSync(pos[1], 'utf8'));
    if (!Array.isArray(ev) || ev.some((e) => typeof e.t !== 'number' || !e.type)) die('Events file must be a JSON array of { "t": seconds, "type": "..." } objects.');
    t.events = ev; await save(v); say(`✔ ${ev.length} events attached to ${t.id}`);
  },

  async list() {
    const v = await open();
    say(`${v.body.band} — ${v.body.title}  (rev ${v.index.rev})`);
    for (const t of v.body.tracks) say(`  ${t.order}. ${t.title.padEnd(22)} id=${t.id.padEnd(12)} ${String(t.version).padEnd(4)} ${t.updated}  theme=${t.theme}  ${Math.floor(t.duration / 60)}:${String(Math.round(t.duration % 60)).padStart(2, '0')}  ${t.bpm} BPM  events=${(t.events || []).length}${t.notes ? '  “' + t.notes + '”' : ''}`);
  },

  async remove({ pos }) {
    const v = await open(); const i = v.body.tracks.findIndex((x) => x.id === pos[0]);
    if (i < 0) die('No such track.');
    const [t] = v.body.tracks.splice(i, 1); [t.stream?.file, t.download?.file, t.analysis?.file].forEach(rm);
    v.body.tracks.forEach((x, n) => { x.order = n + 1; });
    await save(v); say('✔ Removed ' + t.id);
  },

  async reanalyze({ pos }) {
    const v = await open();
    for (const t of v.body.tracks) {
      if (pos[0] && t.id !== pos[0]) continue;
      const tmp = path.join(os.tmpdir(), `vault-${rid()}${path.extname(t.download.name)}`);
      fs.writeFileSync(tmp, await vc.decrypt(v.key, fs.readFileSync(path.join(MEDIA, t.download.file))));
      const an = runAnalysis(tmp, t); fs.unlinkSync(tmp);
      rm(t.analysis?.file); t.analysis = { file: await put(v.key, packAnalysis(an)), v: ANALYSIS_VERSION };
      t.duration = an.meta.duration; t.bpm = an.meta.bpm;
      say(`✔ ${t.id}: ${an.meta.bpm} BPM, ${an.meta.sections.length} sections`);
    }
    await save(v);
  },

  async passwd({ opt }) {
    const v = await open();
    const next = opt.pass || (await ask('New passphrase: ')).trim();
    if (vc.normalise(next).length < 10) die('Use a longer passphrase.');
    const salt = vc.randomSalt(); const bytes = await vc.deriveKeyBytes(next, salt); const key = await vc.importKey(bytes);
    for (const t of v.body.tracks) for (const part of ['stream', 'download', 'analysis']) {
      const f = path.join(MEDIA, t[part].file);
      fs.writeFileSync(f, await vc.encrypt(key, await vc.decrypt(v.key, fs.readFileSync(f))));
    }
    v.index.kdf.salt = salt; v.key = key; if (v.index.open) v.index.open = vc.b64.to(bytes); await save(v);
    const pf = path.join(ROOT, 'vault', '.passphrase'); if (fs.existsSync(pf)) fs.writeFileSync(pf, next + '\n');
    say(v.index.open ? '✔ Passphrase changed (the vault is still open to anyone with the link). Remember to publish.' : '✔ Passphrase changed. Everyone will be asked for the new one. Remember to publish.');
  },

  // No passphrase for listeners: the key is published with the track list, so the site opens
  // for anyone who has the link. The files stay in the same format; only the lock comes off.
  async public() {
    const index = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
    const bytes = await vc.deriveKeyBytes(await passphrase(), index.kdf.salt, index.kdf.iterations);
    try { await vc.decryptJson(await vc.importKey(bytes), index.body); } catch { die('Wrong passphrase.'); }
    index.open = vc.b64.to(bytes); index.rev = (index.rev || 0) + 1; index.updated = new Date().toISOString();
    fs.writeFileSync(INDEX, JSON.stringify(index));
    say('✔ The vault no longer asks for a passphrase. Anyone with the link can listen and download. Remember to publish.');
  },
  // Put the lock back. The old key was public, so everything is re-encrypted under a new passphrase.
  async private(a) {
    const index = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
    if (!index.open) return say('The vault already asks for a passphrase.');
    delete index.open; fs.writeFileSync(INDEX, JSON.stringify(index));
    await cmd.passwd(a);
  },

  // media/ is its own little git checkout of the `media` branch. It is created on first use.
  async pull() {
    const git = mediaGit();
    const f = git('fetch', '--depth', '1', 'origin', 'media');
    if (f.status !== 0) return say('No media branch online yet — nothing to pull.');
    if (fs.existsSync(INDEX) && git('status', '--porcelain').stdout.trim() && git('rev-parse', '-q', '--verify', 'HEAD').status === 0) die('media/ has unpublished changes. Publish them, or delete the media folder and pull again.');
    git('reset', '--hard', 'FETCH_HEAD'); say('✔ media/ now matches what is online.');
  },

  async publish({ opt }) {
    if (!fs.existsSync(INDEX)) die('Nothing to publish — no vault yet.');
    const git = mediaGit();
    const wf = path.join(MEDIA, '.github', 'workflows'); fs.mkdirSync(wf, { recursive: true });
    fs.writeFileSync(path.join(wf, 'notify.yml'), NOTIFY_WORKFLOW);
    fs.writeFileSync(path.join(MEDIA, 'README.md'), 'Encrypted media for the Viruette vault. Every file here is AES-256-GCM ciphertext; see the main branch.\n');
    git('add', '-A');
    const tree = git('write-tree').stdout.trim();
    const head = git('rev-parse', '-q', '--verify', 'HEAD^{tree}');
    if (head.status === 0 && head.stdout.trim() === tree && !opt.force) return say('Nothing new to publish.');
    // One commit, no history: replaced mixes do not pile up in the repository.
    const c = git('commit-tree', tree, '-m', opt.m || `Vault ${today()}`); if (c.status !== 0) die(c.stderr || c.stdout);
    git('update-ref', 'refs/heads/media', c.stdout.trim()); git('symbolic-ref', 'HEAD', 'refs/heads/media'); git('reset', '-q');
    const p = git('push', '--force', 'origin', 'refs/heads/media:refs/heads/media'); if (p.status !== 0) die(p.stderr);
    say('✔ Published. The site refreshes itself in a minute or two.');
  },
};

const [name, ...rest] = process.argv.slice(2);
if (!cmd[name]) { say(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); process.exit(name ? 1 : 0); }
await cmd[name](args(rest));
