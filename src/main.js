import './styles.css';
import { Vault } from './vault/media.js';
import { Player } from './player.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const BASE = import.meta.env.BASE_URL;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const pad2 = (n) => String(n).padStart(2, '0');
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1].slice(2)}` : ''; };

// ---------- settings (remembered per device) ----------
const mq = (q) => window.matchMedia && window.matchMedia(q).matches;
const settings = Object.assign(
  { autoplay: true, loop: false, reduceMotion: mq('(prefers-reduced-motion: reduce)'), reduceFlash: mq('(prefers-reduced-motion: reduce)'), lowPower: false, live: true, quality: 'auto' },
  (() => { try { return JSON.parse(localStorage.getItem('viruette.settings') || '{}'); } catch { return {}; } })(),
);
const saveSettings = () => { try { localStorage.setItem('viruette.settings', JSON.stringify(settings)); } catch {} };

const vault = new Vault();
const player = new Player(vault, settings);
let viz = null, stageOpen = false, hudTimer = 0, wakeLock = null;

function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }
function screen(name) { app.dataset.screen = name; }

// ---------- landing art: whole device pixels per art pixel ----------
function fitLanding() {
  const dpr = window.devicePixelRatio || 1, w = window.innerWidth, h = window.innerHeight;
  // upright screens are covered edge to edge; wide ones get the artwork as a centred panel
  const need = w / h > 0.8 ? h / 688 : Math.max(w / 384, h / 688);
  const scale = Math.ceil(need * dpr - 0.001) / dpr;
  document.documentElement.style.setProperty('--land-w', `${384 * scale}px`);
  document.documentElement.classList.toggle('wide', w / h > 0.8);
  // the lettering too: as large as fits, on whole device pixels
  const room = Math.min(w - 56, 400, h * 0.5), ls = Math.max(1, Math.floor((room / 200) * dpr)) / dpr;
  document.documentElement.style.setProperty('--logo-w', `${200 * ls}px`);
}
fitLanding(); window.addEventListener('resize', fitLanding);

// ---------- gate ----------
async function boot() {
  screen('boot');
  try { await vault.load(); } catch (e) { screen('gate'); $('#gate-msg').textContent = navigator.onLine === false ? 'OFFLINE — CONNECT ONCE TO OPEN THE VAULT' : 'THE VAULT IS NOT ONLINE YET'; $('#gate-form button').disabled = true; return; }
  if (vault.isOpen) {
    // no passphrase: the landing screen is just a title card with one button
    try { await vault.openPublic(); document.documentElement.dataset.open = '1'; $('#gate-form button span').textContent = 'ENTER'; screen('gate'); return; } catch { /* fall through to the passphrase */ }
  }
  if (await vault.resume()) return enter(false);
  screen('gate');
  if (!('ontouchstart' in window)) $('#pass').focus();
}
$('#gate-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (document.documentElement.dataset.open) return enter(false);
  const input = $('#pass'), msg = $('#gate-msg'), pass = input.value;
  if (!pass.trim()) return;
  msg.textContent = 'TURNING THE LOCK…'; input.blur();
  await new Promise((r) => setTimeout(r, 30));
  const ok = await vault.unlock(pass).catch(() => false);
  if (!ok) { msg.textContent = 'THE DOOR STAYS SHUT'; const g = $('#gate'); g.classList.remove('wrong'); void g.offsetWidth; g.classList.add('wrong'); input.select(); return; }
  msg.textContent = ''; input.value = ''; enter(true);
});

function enter(fresh) {
  renderTracks();
  $('#vault').hidden = false;
  $('#vault-rev').textContent = `${vault.tracks.length} RECORDINGS · REV ${vault.index.rev}`;
  screen('vault');
  if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'media-keep', files: vault.mediaFiles() });
  if (fresh) toast('VAULT OPEN');
}

// ---------- track list ----------
function renderTracks() {
  const ol = $('#tracks'); ol.textContent = '';
  vault.tracks.forEach((t, i) => {
    const li = document.createElement('li');
    li.className = 'card'; li.dataset.theme = t.theme; li.dataset.i = i; li.style.setProperty('--i', i);
    const notes = t.notes ? `<p class="card-notes"></p>` : '';
    li.innerHTML = `
      <header class="card-head"><span class="card-no">${pad2(i + 1)}</span><h2 class="card-title"></h2></header>
      <button class="card-cover" aria-label="Open ${i + 1}" style="background-image:url('${BASE}art/${t.theme}/cover.png')"></button>
      <div class="card-info">
        <p class="card-meta"><b>${fmt(t.duration)}</b> · ${(t.version || 'v1').toUpperCase()}<br>${fmtDate(t.updated)}</p>
        ${notes}
        <div class="card-actions">
          <button class="plate play" aria-label="Play"><i class="ic ic-play"></i></button>
          <button class="plate dl" aria-label="Download"><i class="ic ic-download"></i></button>
        </div>
      </div>`;
    $('.card-title', li).textContent = t.title;
    if (t.notes) $('.card-notes', li).textContent = t.notes;
    $('.card-cover', li).setAttribute('aria-label', `Play ${t.title} and open the visualizer`);
    $('.play', li).setAttribute('aria-label', `Play ${t.title}`);
    $('.dl', li).setAttribute('aria-label', `Download ${t.title}`);
    $('.card-cover', li).addEventListener('click', (e) => { if (player.index !== i) player.play(i); else if (!player.playing) player.toggle(); openStage(e.currentTarget); });
    $('.play', li).addEventListener('click', () => { if (player.index === i) player.toggle(); else player.play(i); });
    $('.dl', li).addEventListener('click', (e) => download(t, e.currentTarget));
    ol.appendChild(li);
  });
  syncUI();
}

// ---------- downloads ----------
const ready = new Map(); // track id -> File waiting for a second tap (iOS home-screen app needs a gesture)
async function download(track, btn) {
  if (btn.dataset.busy) return;
  const pending = ready.get(track.id);
  if (pending) { ready.delete(track.id); clearPct(btn); return deliver(pending); }
  btn.dataset.busy = '1';
  const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = '0%'; btn.appendChild(pct);
  try {
    const file = await vault.original(track, (p) => { pct.textContent = `${Math.round(p * 100)}%`; });
    if (isIOS && standalone && navigator.canShare && navigator.canShare({ files: [file] })) { ready.set(track.id, file); pct.textContent = 'SAVE'; toast('READY — TAP AGAIN TO SAVE'); }
    else { clearPct(btn); deliver(file); }
  } catch (e) { clearPct(btn); toast('DOWNLOAD FAILED — TRY AGAIN'); }
  delete btn.dataset.busy;
}
const clearPct = (btn) => { const p = $('.pct', btn); if (p) p.remove(); };
async function deliver(file) {
  if (isIOS && standalone && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast(isIOS ? 'SAVED TO DOWNLOADS (FILES APP)' : 'DOWNLOADED');
}

// ---------- shared UI state ----------
function syncUI() {
  const t = player.track, playing = player.playing, busy = player.loading;
  document.querySelectorAll('.card').forEach((c) => {
    const cur = +c.dataset.i === player.index;
    c.classList.toggle('current', cur); c.classList.toggle('paused', cur && !playing);
    $('.play .ic', c).className = `ic ${cur && (playing || busy) ? 'ic-pause' : 'ic-play'}`;
  });
  const icon = `ic ${playing || busy ? 'ic-pause' : 'ic-play'}`;
  $('#mini-play .ic').className = icon; $('#btn-play .ic').className = icon;
  for (const id of ['#mini-play', '#btn-play']) $(id).setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('#mini').hidden = !t;
  $('#btn-loop').setAttribute('aria-pressed', String(!!settings.loop));
  if (!t) return;
  const theme = t.theme;
  $('#mini').dataset.theme = theme; $('#stage').dataset.theme = theme;
  $('.mini-cover').style.backgroundImage = `url('${BASE}art/${theme}/cover.png')`;
  $('.mini-title').textContent = t.title;
  $('.mini-sub').textContent = busy ? `LOADING ${Math.round(player.loadProgress * 100)}%` : `${fmt(player.time())} / ${fmt(player.duration)}`;
  $('.hud-no').textContent = `${pad2(player.index + 1)} / ${pad2(vault.tracks.length)}`;
  $('.hud-name').textContent = t.title; $('.hud-ver').textContent = `${(t.version || 'v1').toUpperCase()} · ${fmtDate(t.updated)}`;
  $('#t-dur').textContent = fmt(player.duration);
  $('#btn-prev').disabled = false; $('#btn-next').disabled = player.index >= vault.tracks.length - 1;
  $('#stage').classList.toggle('loading', busy);
  $('#stage-load span').textContent = busy ? `LOADING ${Math.round(player.loadProgress * 100)}%` : '';
  syncTime();
}
let scrubbing = false, scrubT = 0;
function syncTime() {
  if (!player.track) return;
  const d = player.duration || 1, t = scrubbing ? scrubT : player.time(), p = Math.max(0, Math.min(1, t / d));
  $('.mini-bar i').style.width = `${p * 100}%`;
  if (!player.loading) $('.mini-sub').textContent = `${fmt(t)} / ${fmt(d)}`;
  $('.scrub-fill').style.width = `${p * 100}%`; $('.scrub-knob').style.left = `${p * 100}%`;
  $('#t-now').textContent = fmt(t); $('#scrub').setAttribute('aria-valuenow', Math.round(p * 100)); $('#scrub').setAttribute('aria-valuetext', `${fmt(t)} of ${fmt(d)}`);
}
player.addEventListener('state', () => { syncUI(); wake(); });
player.addEventListener('track', () => { syncUI(); if (stageOpen) loadWorld(); });
player.addEventListener('progress', syncUI);
player.addEventListener('time', syncTime);
player.addEventListener('ready', () => { syncUI(); if (stageOpen) loadWorld(); });
player.addEventListener('error', (e) => toast(e.detail.message.toUpperCase()));
setInterval(() => { if (player.playing) syncTime(); }, 250);

// ---------- stage (immersive visualizer) ----------
function sizeCanvas() {
  const c = $('#viz'), vw = window.innerWidth, vh = window.innerHeight;
  // the worlds are composed for portrait: between 9:20 and 3:4, centred
  let w = vw, h = vh;
  if (w / h > 0.75) w = Math.round(h * 0.75); else if (w / h < 0.45) h = Math.round(w / 0.45);
  c.style.width = `${w}px`; c.style.height = `${h}px`;
  if (viz) viz.resize();
}
window.addEventListener('resize', sizeCanvas);
window.addEventListener('orientationchange', () => setTimeout(sizeCanvas, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', sizeCanvas);

async function ensureViz() {
  if (viz) return viz;
  const { Visualizer } = await import('./viz/engine.js');
  sizeCanvas();
  viz = new Visualizer($('#viz'), settings);
  viz.getTime = () => player.time(); viz.isPlaying = () => player.playing; viz.getLive = () => player.live();
  if (settings.lowPower) viz.tier = 3;
  window.__viz = viz;
  return viz;
}
let worldTicket = 0;
async function loadWorld() {
  if (!player.track || !player.features) return;
  const ticket = ++worldTicket;
  try {
    const v = await ensureViz();
    if (ticket !== worldTicket) return;
    await v.setWorld(player.track.theme, player.features, player.seed);
    if (ticket === worldTicket && stageOpen) v.start();
  } catch (e) { console.error(e); toast('VISUALS UNAVAILABLE ON THIS DEVICE'); }
}
function openStage(fromEl) {
  if (stageOpen) return;
  const st = $('#stage'); stageOpen = true;
  if (fromEl) { const r = fromEl.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight; st.style.setProperty('--from-t', `${r.top}px`); st.style.setProperty('--from-l', `${r.left}px`); st.style.setProperty('--from-r', `${W - r.right}px`); st.style.setProperty('--from-b', `${H - r.bottom}px`); }
  st.hidden = false; st.classList.remove('closing'); st.classList.add('opening');
  setTimeout(() => st.classList.remove('opening'), 500);
  screen('stage'); sizeCanvas(); loadWorld(); showHud(); wake();
  history.pushState({ stage: 1 }, '');
}
function closeStage(fromPop) {
  if (!stageOpen) return;
  const st = $('#stage'); stageOpen = false;
  const m = $('.mini-cover').getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  screen('vault');
  const r = $('.mini-cover').getBoundingClientRect();
  st.style.setProperty('--from-t', `${(r.top || H - 70)}px`); st.style.setProperty('--from-l', `${r.left}px`); st.style.setProperty('--from-r', `${W - r.right}px`); st.style.setProperty('--from-b', `${H - r.bottom}px`);
  st.classList.remove('opening'); st.classList.add('closing');
  setTimeout(() => { if (!stageOpen) { st.hidden = true; st.classList.remove('closing'); if (viz) viz.stop(); } }, 340);
  wake();
  if (!fromPop && history.state && history.state.stage) history.back();
}
window.addEventListener('popstate', () => { if (!$('#sheet').hidden) return closeSheet(); closeStage(true); });

function showHud() { $('#stage').classList.remove('hud-off'); clearTimeout(hudTimer); if (player.playing && $('#sheet').hidden) hudTimer = setTimeout(() => { if (player.playing && !scrubbing) $('#stage').classList.add('hud-off'); }, 4200); }
$('#viz').addEventListener('click', () => { const st = $('#stage'); if (st.classList.contains('hud-off')) showHud(); else { st.classList.add('hud-off'); clearTimeout(hudTimer); } });
$('.hud').addEventListener('pointerdown', showHud, true);
$('#collapse').addEventListener('click', () => closeStage());
$('#mini-open').addEventListener('click', (e) => openStage($('.mini-cover')));
$('#mini-play').addEventListener('click', () => player.toggle());
$('#btn-play').addEventListener('click', () => { player.toggle(); showHud(); });
$('#btn-next').addEventListener('click', () => player.next());
$('#btn-prev').addEventListener('click', () => player.prev());
$('#btn-dl').addEventListener('click', (e) => player.track && download(player.track, e.currentTarget));
$('#btn-loop').addEventListener('click', () => { settings.loop = !settings.loop; saveSettings(); syncUI(); syncSheet(); toast(settings.loop ? 'LOOPING THIS SONG' : 'LOOP OFF', 1400); });

// scrubbing: the visualizer follows the song time, so dragging re-stages the scene live
{
  const el = $('#scrub'); let last = 0;
  const at = (e) => { const r = $('.scrub-rail').getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (player.duration || 0); };
  el.addEventListener('pointerdown', (e) => { if (!player.track || player.loading) return; scrubbing = true; el.classList.add('drag'); el.setPointerCapture(e.pointerId); scrubT = at(e); syncTime(); showHud(); });
  el.addEventListener('pointermove', (e) => { if (!scrubbing) return; scrubT = at(e); syncTime(); const n = performance.now(); if (n - last > 90) { last = n; player.seek(scrubT); } });
  const end = (e) => { if (!scrubbing) return; scrubbing = false; el.classList.remove('drag'); player.seek(scrubT); showHud(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') player.seek(player.time() + 5); else if (e.key === 'ArrowLeft') player.seek(player.time() - 5); else return; e.preventDefault(); e.stopPropagation(); });
}
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey || app.dataset.screen === 'gate') return;
  if (e.key === ' ') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); player.toggle(); }
  else if (e.key === 'ArrowRight') player.seek(player.time() + 5);
  else if (e.key === 'ArrowLeft') player.seek(player.time() - 5);
  else if (e.key === 'n' || e.key === 'N') player.next();
  else if (e.key === 'p' || e.key === 'P') player.prev();
  else if (e.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); else closeStage(); }
  else if (e.key === 'f' || e.key === 'F') { if (stageOpen) $('#viz').click(); }
  else return;
  if (stageOpen) showHud();
});

// keep the screen awake while the visualizer is showing a playing song
async function wake() {
  const want = stageOpen && player.playing && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!want && wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (viz) { if (document.hidden) viz.stop(); else if (stageOpen) viz.start(); }
  wake();
});

// ---------- settings sheet ----------
function syncSheet() { document.querySelectorAll('#sheet .row[data-set]').forEach((r) => r.setAttribute('aria-checked', String(!!settings[r.dataset.set]))); }
function openSheet() { syncSheet(); $('#sheet').hidden = false; showHud(); }
function closeSheet() { $('#sheet').hidden = true; showHud(); }
$('#open-settings').addEventListener('click', openSheet); $('#stage-settings').addEventListener('click', openSheet);
$('#sheet-close').addEventListener('click', closeSheet); $('.sheet-back').addEventListener('click', closeSheet);
document.querySelectorAll('#sheet .row[data-set]').forEach((r) => r.addEventListener('click', () => {
  const k = r.dataset.set; settings[k] = !settings[k]; saveSettings(); syncSheet(); syncUI();
  if (k === 'lowPower' && viz) { viz.tier = settings.lowPower ? 3 : 0; viz.slow = 0; viz.resize(); }
}));
$('#lock-vault').addEventListener('click', () => { player.pause(); vault.lock(); location.reload(); });

// ---------- service worker (offline shell + media cache) ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${BASE}sw.js?v=${__BUILD__}`).catch(() => {}));
}

window.__player = player; window.__vault = vault;
boot();
