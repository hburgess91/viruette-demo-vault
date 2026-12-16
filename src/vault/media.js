// Client side of the vault: unlocks the encrypted track list and fetches + decrypts media.
// Decryption happens in the browser, so the files on the server are useless without the
// passphrase; the derived key (not the passphrase) is remembered on this device.
import * as vc from './crypto.js';

const BASE = import.meta.env.BASE_URL + 'media/';
const KEY_STORE = 'viruette.key.v1';

export class Vault {
  constructor() { this.index = null; this.key = null; this.body = null; this.streams = new Map(); this.pending = new Map(); }
  get tracks() { return this.body ? this.body.tracks : []; }

  async load() {
    const r = await fetch(BASE + 'vault.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('The vault is not online yet.');
    this.index = await r.json();
  }
  async _open(bytes) {
    const key = await vc.importKey(bytes);
    this.body = await vc.decryptJson(key, this.index.body); // throws on a wrong key
    this.key = key;
    this.body.tracks.sort((a, b) => a.order - b.order);
  }
  /** An open vault publishes its key with the track list: no passphrase is asked for. */
  get isOpen() { return !!(this.index && this.index.open); }
  async openPublic() { await this._open(vc.b64.from(this.index.open)); }
  /** Try the key remembered on this device. */
  async resume() {
    try { const s = localStorage.getItem(KEY_STORE); if (!s) return false; const { salt, k } = JSON.parse(s); if (salt !== this.index.kdf.salt) return false; await this._open(vc.b64.from(k)); return true; } catch { return false; }
  }
  async unlock(passphrase) {
    const bytes = await vc.deriveKeyBytes(passphrase, this.index.kdf.salt, this.index.kdf.iterations);
    try { await this._open(bytes); } catch { return false; }
    try { localStorage.setItem(KEY_STORE, JSON.stringify({ salt: this.index.kdf.salt, k: vc.b64.to(bytes) })); } catch {}
    return true;
  }
  lock() { try { localStorage.removeItem(KEY_STORE); } catch {} this.key = null; this.body = null; for (const s of this.streams.values()) URL.revokeObjectURL(s.url); this.streams.clear(); }

  async _fetch(file, onProgress) {
    const r = await fetch(BASE + file);
    if (!r.ok) throw new Error('Could not load media (' + r.status + ')');
    const total = +r.headers.get('content-length') || 0;
    if (!onProgress || !r.body || !total) return vc.decrypt(this.key, await r.arrayBuffer());
    const reader = r.body.getReader(), chunks = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress(Math.min(1, got / total)); }
    const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    return vc.decrypt(this.key, all);
  }

  /** Decrypted streaming copy + analysis for a track. Cached; concurrent calls share one fetch. */
  prepare(track, onProgress) {
    const id = track.stream.file;
    if (this.streams.has(id)) return Promise.resolve(this.streams.get(id));
    if (this.pending.has(id)) return this.pending.get(id);
    const p = (async () => {
      const [audio, analysis] = await Promise.all([this._fetch(track.stream.file, onProgress), this._fetch(track.analysis.file)]);
      const entry = { url: URL.createObjectURL(new Blob([audio], { type: track.stream.mime })), analysis, id };
      this.streams.set(id, entry); this.pending.delete(id);
      return entry;
    })().catch((e) => { this.pending.delete(id); throw e; });
    this.pending.set(id, p); return p;
  }
  /** Keep only the given tracks' audio in memory (phones have little to spare). */
  retain(tracks) {
    const keep = new Set(tracks.filter(Boolean).map((t) => t.stream.file));
    for (const [id, s] of this.streams) if (!keep.has(id)) { URL.revokeObjectURL(s.url); this.streams.delete(id); }
  }
  async original(track, onProgress) {
    const data = await this._fetch(track.download.file, onProgress);
    return new File([data], track.download.name, { type: track.download.mime });
  }
  mediaFiles() { return this.tracks.flatMap((t) => [t.stream.file, t.analysis.file, t.download.file]); }
}
