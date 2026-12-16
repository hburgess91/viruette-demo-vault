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
    this.arc();
    this.f = {
      t: 0, dur: this.dur, progress: 0, bpm: this.bpm, beatDur: this.beatDur,
      bass: 0, lowmid: 0, mid: 0, treble: 0, rms: 0, loud: 0, flux: 0, fluxLow: 0, fluxMid: 0, fluxHigh: 0,
      mel: new Float32Array(meta.melBands),
      kick: 0, snare: 0, hat: 0, kickN: 0, snareN: 0, hatN: 0, kickAge: 9, snareAge: 9, hatAge: 9,
      beat: 0, beatI: 0, beatPhase: 0, beatInBar: 0, bar: 0, barI: 0, barPhase: 0, pulse: 0, chorusBeats: 0,
      section: this.sections[0], sectionI: 0, sectionP: 0, sectionAge: 0, sectionLeft: 0, sectionCount: this.sections.length,
      impact: 0, impactAge: 99, silent: false, playing: false, live: null,
      heat: 0, chorus: 0, chorusI: 0, finale: 0, build: 0, drop: 0, dropAge: 99, energy: 0,
    };
  }

  /**
   * The song's arc. Demos are mastered flat, so loudness alone cannot tell a verse from a chorus:
   * each main section gets a `heat` (0..1) from how full AND how bright it is relative to the rest
   * of the song. The hottest sections are the choruses; a section that starts well above the one
   * before it is a `drop`. Worlds change gear on these. A track's own `sections` metadata may set
   * `chorus: true/false` by hand.
   */
  arc() {
    const S = this.sections, mains = S.filter((x) => x.kind !== 'intro' && x.kind !== 'outro');
    const norm = (k) => { const v = mains.map((x) => x[k] ?? x.level ?? 0.5), lo = Math.min(...v), hi = Math.max(...v); return (x) => (hi - lo < 0.02 ? 0.5 : (x - lo) / (hi - lo)); };
    const zl = norm('level'), zb = norm('bright');
    for (const x of S) x.heat = mains.includes(x) ? +(0.55 * zl(x.level ?? 0.5) + 0.45 * zb(x.bright ?? x.level ?? 0.5)).toFixed(3) : 0;
    const byHand = S.some((x) => typeof x.chorus === 'boolean');
    if (!byHand) {
      for (const x of S) x.chorus = mains.length > 1 && x.heat >= 0.8;
      // repeats of a chorus that came out a touch cooler still count — unless that would make most of the song a chorus
      const also = mains.filter((x) => !x.chorus && x.heat >= 0.74 && x.letter && S.some((y) => y.chorus && y.letter === x.letter));
      const len = (list) => list.reduce((a, x) => a + (x.t1 - x.t0), 0);
      if (len(also) + len(S.filter((x) => x.chorus)) <= 0.6 * len(mains)) for (const x of also) x.chorus = true;
      if (mains.length > 2 && !S.some((x) => x.chorus)) mains.reduce((a, b) => (b.heat > a.heat ? b : a)).chorus = true;
    }
    let n = 0; const ch = S.filter((x) => x.chorus);
    S.forEach((x, i) => {
      const prev = S[i - 1];
      x.lift = prev ? x.heat - prev.heat : 0; x.chorusI = x.chorus ? n++ : Math.max(0, n - 1); x.final = x.chorus && x === ch[ch.length - 1];
      // a drop: the band comes in, the song steps up, or a chorus lands
      x.dropIn = !!prev && x.kind !== 'outro' && (prev.kind === 'intro' || x.lift >= 0.2 || (x.chorus && !prev.chorus)) ? Math.min(1, 0.5 + Math.max(0, x.lift) * 0.6 + (x.chorus ? 0.2 : 0)) : 0;
    });
    this.drops = S.filter((x) => x.dropIn).map((x) => ({ t: x.t0, s: x.dropIn, chorus: x.chorus }));
    // a slow intensity curve (4 samples a second, about a bar of smoothing), stretched to the song's own range
    const m = this.meta, st = this.stride, c0 = this.col0, col = this.col, N = Math.max(2, Math.ceil(this.dur * 4) + 1), raw = new Float32Array(N), win = Math.round(m.fps * 1.2);
    for (let i = 0; i < N; i++) {
      const mid = Math.round((i / 4) * m.fps), a = Math.max(0, mid - win), b = Math.min(m.nFrames - 1, mid + win); let sum = 0;
      for (let k = a; k <= b; k++) { const o = k * st + c0; sum += 0.5 * this.frames[o + col.loud] + 0.3 * this.frames[o + col.treble] + 0.2 * this.frames[o + col.bass]; }
      raw[i] = sum / (Math.max(1, b - a + 1) * 255);
    }
    const sorted = Array.from(raw).sort((x, y) => x - y), lo = sorted[Math.floor(N * 0.1)], hi = sorted[Math.floor(N * 0.97)];
    this.energy = raw.map((v) => Math.max(0, Math.min(1, (v - lo) / Math.max(0.02, hi - lo))));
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
    // the arc: how hot this section is, whether a chorus is on, the run-up to the next drop and the hit of the last one
    const prev = S[si - 1], next = S[si + 1], ease = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const inK = ease(0, 0.35, f.sectionAge);
    f.heat = prev ? prev.heat + (s.heat - prev.heat) * inK : s.heat;
    f.chorus = s.chorus ? (prev && prev.chorus ? 1 : ease(0, 0.2, f.sectionAge)) : prev && prev.chorus ? 1 - ease(0, 1.4, f.sectionAge) : 0;
    f.finale = s.final ? f.chorus : 0; f.chorusI = s.chorusI || 0;
    const run = Math.min(8 * this.beatDur, (s.t1 - s.t0) * 0.5);                       // two bars of run-up
    f.build = next && next.dropIn && !s.chorus ? Math.max(0, 1 - f.sectionLeft / run) : 0;
    // beats spent inside choruses so far: worlds add it to their travel so everything moves faster there, and stays continuous
    f.chorusBeats = 0;
    for (const c of S) { if (c.t0 >= t) break; if (c.chorus) f.chorusBeats += (Math.min(t, c.t1) - c.t0) / this.beatDur; }
    f.drop = 0; f.dropAge = 99;
    for (const d of this.drops) { if (d.t <= t) { f.dropAge = t - d.t; f.drop = d.s * Math.exp(-f.dropAge * 2.4); } else break; }
    { const x = Math.min(this.energy.length - 1.001, Math.max(0, t * 4)), i = Math.floor(x); f.energy = this.energy[i] + (this.energy[i + 1] - this.energy[i]) * (x - i); }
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
