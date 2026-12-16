// Runtime view of a song's precomputed analysis. `at(t)` is a pure function of song time, so
// the visualizer is always correct after a seek and never depends on what was played before.
import { unpackAnalysis } from '../analysis/analyze.js';

const lastLE = (arr, stride, ms) => { // index of last entry with time <= ms in a [ms, s, ms, s…] list
  let lo = 0, hi = arr.length / stride - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m * stride] <= ms) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
};

export class Features {
  constructor(buf, track = {}) {
    const { meta, frames } = unpackAnalysis(buf);
    this.meta = meta; this.frames = frames;
    this.stride = meta.melBands + meta.cols.length; this.mel0 = 0; this.col0 = meta.melBands;
    this.col = Object.fromEntries(meta.cols.map((c, i) => [c, i]));
    this.dur = meta.duration; this.bpm = meta.bpm; this.beatDur = 60 / meta.bpm;
    this.grid = meta.grid; this.beats = meta.beats; this.down = meta.downbeat || 0;
    this.sections = (track.sections && track.sections.length ? track.sections : meta.sections).map((s, i) => ({ ...s, i }));
    this.events = (track.events || []).slice().sort((a, b) => a.t - b.t);
    this.impacts = meta.impacts || [];
    this.f = {
      t: 0, dur: this.dur, progress: 0, bpm: this.bpm, beatDur: this.beatDur,
      bass: 0, lowmid: 0, mid: 0, treble: 0, rms: 0, loud: 0, flux: 0, fluxLow: 0, fluxMid: 0, fluxHigh: 0,
      mel: new Float32Array(meta.melBands),
      kick: 0, snare: 0, hat: 0, kickN: 0, snareN: 0, hatN: 0, kickAge: 9, snareAge: 9, hatAge: 9,
      beat: 0, beatI: 0, beatPhase: 0, beatInBar: 0, bar: 0, barI: 0, barPhase: 0, pulse: 0,
      section: this.sections[0], sectionI: 0, sectionP: 0, sectionAge: 0, sectionLeft: 0, sectionCount: this.sections.length,
      impact: 0, impactAge: 99, silent: false, playing: false, live: null,
    };
  }

  /** Mean of one column over [t-win, t]. */
  avg(name, t, win) {
    const c = this.col0 + this.col[name], fps = this.meta.fps, n = this.meta.nFrames;
    const b = Math.max(0, Math.min(n - 1, Math.floor(t * fps))), a = Math.max(0, b - Math.max(1, Math.round(win * fps)));
    let s = 0; for (let i = a; i <= b; i++) s += this.frames[i * this.stride + c];
    return s / ((b - a + 1) * 255);
  }

  beatPos(t) {
    if (this.grid) return (t - this.grid.offset) / this.grid.period;
    const b = this.beats, ms = t * 1000; if (!b || b.length < 2) return t / this.beatDur;
    let i = lastLE(b, 1, ms);
    if (i < 0) return (ms - b[0]) / (b[1] - b[0]);
    if (i >= b.length - 1) return i + (ms - b[i]) / (b[i] - b[i - 1]);
    return i + (ms - b[i]) / (b[i + 1] - b[i]);
  }
  /** Song time of a (fractional) beat position. */
  beatTime(pos) {
    if (this.grid) return this.grid.offset + pos * this.grid.period;
    const b = this.beats; if (!b || b.length < 2) return pos * this.beatDur;
    const i = Math.max(0, Math.min(b.length - 2, Math.floor(pos)));
    return (b[i] + (pos - i) * (b[i + 1] - b[i])) / 1000;
  }

  at(t) {
    const f = this.f, m = this.meta, fr = this.frames, st = this.stride;
    t = Math.max(0, Math.min(this.dur, t)); f.t = t; f.progress = this.dur ? t / this.dur : 0;
    const x = t * m.fps, i0 = Math.max(0, Math.min(m.nFrames - 1, Math.floor(x))), i1 = Math.min(m.nFrames - 1, i0 + 1), k = Math.min(1, x - i0);
    const a = i0 * st, b = i1 * st;
    for (let j = 0; j < m.melBands; j++) f.mel[j] = (fr[a + j] * (1 - k) + fr[b + j] * k) / 255;
    for (const name in this.col) { const c = this.col0 + this.col[name]; f[name] = (fr[a + c] * (1 - k) + fr[b + c] * k) / 255; }
    f.silent = f.rms < 0.04;
    // discrete onsets -> decaying envelopes
    const ms = t * 1000, on = m.onsets;
    for (const [key, list, decay] of [['kick', on.low, 7], ['snare', on.mid, 8], ['hat', on.high, 14]]) {
      const i = lastLE(list, 2, ms + 12);
      if (i < 0) { f[key] = 0; f[key + 'N'] = 0; f[key + 'Age'] = 9; continue; }
      const age = Math.max(0, (ms - list[i * 2]) / 1000);
      f[key] = Math.min(1, list[i * 2 + 1] / 200) * Math.exp(-age * decay); f[key + 'N'] = i + 1; f[key + 'Age'] = age;
    }
    // beat grid
    const bp = this.beatPos(t); f.beat = bp;
    f.beatI = Math.floor(bp); f.beatPhase = bp - f.beatI; f.pulse = Math.exp(-f.beatPhase * 4.5);
    const barPos = (bp - this.down) / 4; f.bar = barPos; f.barI = Math.floor(barPos); f.barPhase = barPos - f.barI;
    f.beatInBar = ((f.beatI - this.down) % 4 + 4) % 4;
    // section
    const S = this.sections; let si = 0;
    for (let i = 0; i < S.length; i++) if (t >= S[i].t0) si = i;
    const s = S[si]; f.section = s; f.sectionI = si; f.sectionAge = t - s.t0; f.sectionLeft = s.t1 - t;
    f.sectionP = Math.min(1, Math.max(0, (t - s.t0) / Math.max(0.001, s.t1 - s.t0)));
    // impacts
    f.impact = 0; f.impactAge = 99;
    for (const im of this.impacts) { if (im.t <= t) { f.impactAge = t - im.t; f.impact = im.s * Math.exp(-f.impactAge * 1.6); } else break; }
    return f;
  }

  /** Authored events whose time lies in (t0, t1]. */
  eventsBetween(t0, t1) { return this.events.filter((e) => e.t > t0 && e.t <= t1); }
  /** Most recent authored event of a type at time t, with its age. */
  lastEvent(type, t) { let r = null; for (const e of this.events) { if (e.t > t) break; if (!type || e.type === type) r = e; } return r ? { ...r, age: t - r.t } : null; }
}
