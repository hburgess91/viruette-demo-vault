// Playback: one <audio> element fed with decrypted blobs, a queue with autoplay / loop,
// gapless-ish preloading of the next song, Media Session (lock-screen) controls and a
// smooth clock for the visualizer.
import { Features } from './viz/features.js';

// A few milliseconds of silence, used to bless the audio element inside the first tap (iOS).
const SILENCE = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ4AAACAgICAgICAgICAgICAgA==';
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export class Player extends EventTarget {
  constructor(vault, settings) {
    super();
    this.vault = vault; this.settings = settings;
    this.audio = new Audio(); this.audio.preload = 'auto'; this.audio.setAttribute('playsinline', ''); this.audio.crossOrigin = 'anonymous';
    this.index = -1; this.track = null; this.features = null; this.loading = false; this.primed = false; this.seed = 1; this.ticket = 0;
    this._syncAt = 0; this._syncT = 0; this.analyser = null; this.loadProgress = 0;
    const a = this.audio;
    a.addEventListener('play', () => { this._sync(); this._emit('state'); this._session(); });
    a.addEventListener('playing', () => { this._sync(); this._emit('state'); });
    a.addEventListener('pause', () => { this._sync(); this._emit('state'); this._session(); });
    a.addEventListener('waiting', () => this._sync());
    a.addEventListener('seeked', () => { this._sync(); this._position(); });
    a.addEventListener('timeupdate', () => { this._sync(); this._emit('time'); });
    a.addEventListener('durationchange', () => this._position());
    a.addEventListener('ended', () => this._ended());
    a.addEventListener('error', () => { if (a.src && !a.src.startsWith('data:') && this.track) this._emit('error', { message: 'This recording would not play.' }); });
    this._mediaSession();
  }
  _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get playing() { return !this.audio.paused && !this.audio.ended && !this.loading; }
  get duration() { return (this.track && this.track.duration) || this.audio.duration || 0; }

  /** Smooth song time: the element's clock only ticks a few times a second on some browsers. */
  time() {
    const a = this.audio;
    if (!this.track || this.loading) return 0;
    if (a.paused || a.seeking) return a.currentTime;
    const t = this._syncT + (performance.now() - this._syncAt) / 1000 * a.playbackRate;
    return Math.min(t, this.duration);
  }
  _sync() {
    const now = performance.now(), est = this._syncT + (now - this._syncAt) / 1000, real = this.audio.currentTime;
    // keep extrapolating unless we drifted: avoids visible stutter from coarse currentTime
    if (this.audio.paused || Math.abs(est - real) > 0.07 || real < this._syncT - 0.001) { this._syncT = real; this._syncAt = now; }
  }

  /** Must be called synchronously from a user gesture before the first playback. */
  prime() {
    if (this.primed) return; this.primed = true;
    const a = this.audio;
    if (!a.src) { a.src = SILENCE; a.play().then(() => { if (a.src === SILENCE) a.pause(); }).catch(() => {}); }
    this._liveAnalyser();
  }
  /** Optional real-time spectrum. Not on iOS: routing through Web Audio there stops
   *  background / lock-screen playback, so iPhones rely on the precomputed analysis alone. */
  _liveAnalyser() {
    if (isIOS || this.analyser || !this.settings.live) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
      const src = ctx.createMediaElementSource(this.audio); const an = ctx.createAnalyser();
      an.fftSize = 1024; an.smoothingTimeConstant = 0.6; src.connect(an); an.connect(ctx.destination);
      this.actx = ctx; this.analyser = an; this.liveBins = new Uint8Array(an.frequencyBinCount);
      const resume = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
      this.audio.addEventListener('play', resume); document.addEventListener('visibilitychange', resume); resume();
    } catch { this.analyser = null; }
  }
  /** Live spectrum (0..1 per bin, low → high) or null when unavailable. */
  live() { if (!this.analyser || this.audio.paused) return null; this.analyser.getByteFrequencyData(this.liveBins); return this.liveBins; }

  async play(index, { from = 0 } = {}) {
    const tracks = this.vault.tracks; if (index < 0 || index >= tracks.length) return;
    this.prime();
    const ticket = ++this.ticket, track = tracks[index], a = this.audio;
    a.pause();
    this.index = index; this.track = track; this.loading = true; this.loadProgress = 0; this.features = null;
    this._emit('track'); this._emit('state');
    try {
      const m = await this.vault.prepare(track, (p) => { if (ticket === this.ticket) { this.loadProgress = p; this._emit('progress'); } });
      if (ticket !== this.ticket) return;
      this._start(track, m, from);
      try { await a.play(); } catch (e) { if (e.name !== 'AbortError') this._emit('state'); }
    } catch (e) {
      if (ticket !== this.ticket) return;
      this.loading = false; this._emit('state'); this._emit('error', { message: e.message || 'Could not load this recording.' });
    }
  }
  _start(track, m, from = 0) {
    const a = this.audio;
    this.features = new Features(m.analysis, track);
    this.seed = (Math.random() * 0xffffffff) >>> 0;
    a.src = m.url; a.loop = false; if (from > 0) a.currentTime = from;
    this.loading = false; this._syncT = from; this._syncAt = performance.now();
    this._metadata(); this._emit('ready'); this._emit('state');
    try { localStorage.setItem('viruette.last', track.id); } catch {}
    // decrypt the next song now so it can start instantly, even with the screen locked
    const next = this._nextIndex();
    this.vault.retain([track, this.vault.tracks[next]]);
    if (next >= 0) this.vault.prepare(this.vault.tracks[next]).catch(() => {});
  }
  _nextIndex() { const n = this.vault.tracks.length; return this.index + 1 < n ? this.index + 1 : -1; }

  _ended() {
    if (this.settings.loop) { this.audio.currentTime = 0; this.seed = (Math.random() * 0xffffffff) >>> 0; this._emit('ready'); this.audio.play().catch(() => {}); return; }
    const next = this._nextIndex();
    if (!this.settings.autoplay || next < 0) { this._sync(); this._emit('state'); this._emit('ended'); return; }
    // Synchronous hand-over when the next song is already decrypted keeps iOS happy in the background.
    const t = this.vault.tracks[next], ready = this.vault.streams.get(t.stream.file);
    if (ready) { ++this.ticket; this.index = next; this.track = t; this._emit('track'); this._start(t, ready, 0); this.audio.play().catch(() => {}); }
    else this.play(next);
  }

  toggle() { if (!this.track) return this.play(Math.max(0, this.index)); if (this.loading) return; if (this.audio.paused) this.audio.play().catch(() => {}); else this.audio.pause(); }
  pause() { this.audio.pause(); }
  next() { const n = this._nextIndex(); if (n >= 0) this.play(n); }
  prev() { if (this.time() > 3 || this.index <= 0) this.seek(0); else this.play(this.index - 1); }
  seek(t) { if (!this.track || this.loading) return; const d = this.duration; t = Math.max(0, Math.min(d - 0.05, t)); this.audio.currentTime = t; this._syncT = t; this._syncAt = performance.now(); this._emit('time'); }

  // ---- Media Session: lock screen, control centre, headphones ----
  _mediaSession() {
    const ms = navigator.mediaSession; if (!ms) return;
    const set = (name, fn) => { try { ms.setActionHandler(name, fn); } catch {} };
    set('play', () => this.audio.play().catch(() => {})); set('pause', () => this.audio.pause());
    set('previoustrack', () => this.prev()); set('nexttrack', () => this.next());
    set('seekto', (e) => { if (e.seekTime != null) this.seek(e.seekTime); });
    set('seekbackward', (e) => this.seek(this.time() - (e.seekOffset || 10)));
    set('seekforward', (e) => this.seek(this.time() + (e.seekOffset || 10)));
  }
  _metadata() {
    const ms = navigator.mediaSession; if (!ms || !this.track || !window.MediaMetadata) return;
    const art = new URL(`${import.meta.env.BASE_URL}art/${this.track.theme}/cover_480.png`, location.href).href;
    ms.metadata = new MediaMetadata({ title: this.track.title, artist: 'VIRUETTE', album: `Proofs of Concept · ${this.track.version || 'demo'}`, artwork: [{ src: art, sizes: '480x480', type: 'image/png' }] });
    this._position();
  }
  _session() { const ms = navigator.mediaSession; if (ms) { try { ms.playbackState = this.audio.paused ? 'paused' : 'playing'; } catch {} } this._position(); }
  _position() {
    const ms = navigator.mediaSession; if (!ms || !ms.setPositionState || !this.track) return;
    const d = this.audio.duration; if (!isFinite(d) || d <= 0) return;
    try { ms.setPositionState({ duration: d, playbackRate: this.audio.playbackRate || 1, position: Math.min(d, Math.max(0, this.audio.currentTime)) }); } catch {}
  }
}
