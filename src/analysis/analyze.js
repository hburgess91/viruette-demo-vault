// Offline song analysis. Pure JS so the same code runs in Node (tools/vault.mjs)
// and in the browser (admin page). Input: mono Float32Array at 22050 Hz.
//
// Output: { meta, frames } where `frames` is a Uint8Array of per-frame features
// at 50 fps and `meta` holds tempo, beat grid, sections and discrete events.

export const SR = 22050;
export const FPS = 50;
const STFT_FPS = 150; // analysis resolution for onsets / beats
const HOP = SR / STFT_FPS; // 147
const NFFT = 1024;
const NMEL = 32;
export const MEL_OUT = 16;
// column layout of the per-frame byte matrix
export const COLS = ['bass', 'lowmid', 'mid', 'treble', 'rms', 'loud', 'flux', 'fluxLow', 'fluxMid', 'fluxHigh'];
export const FRAME_BYTES = MEL_OUT + COLS.length;
export const ANALYSIS_VERSION = 3;

// ---------- small numeric helpers ----------
function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const hz2mel = (f) => 2595 * Math.log10(1 + f / 700);
const mel2hz = (m) => 700 * (10 ** (m / 2595) - 1);
function percentile(arr, p) {
  const a = Float32Array.from(arr).sort();
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))];
}
function smooth(arr, radius) {
  // gaussian-ish smoothing by three box passes
  let a = Float32Array.from(arr);
  const n = a.length;
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float32Array(n); let acc = 0, cnt = 0;
    for (let i = 0; i < Math.min(radius, n); i++) { acc += a[i]; cnt++; }
    for (let i = 0; i < n; i++) {
      if (i + radius < n) { acc += a[i + radius]; cnt++; }
      if (i - radius - 1 >= 0) { acc -= a[i - radius - 1]; cnt--; }
      out[i] = acc / cnt;
    }
    a = out;
  }
  return a;
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mean = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; };
function std(a) { const m = mean(a); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2; return Math.sqrt(s / Math.max(1, a.length)); }

function melFilterbank() {
  const nb = NFFT / 2 + 1, fmin = 30, fmax = SR / 2;
  const pts = [];
  for (let i = 0; i < NMEL + 2; i++) pts.push(mel2hz(hz2mel(fmin) + (hz2mel(fmax) - hz2mel(fmin)) * i / (NMEL + 1)));
  const binHz = SR / NFFT;
  const filters = [];
  for (let m = 0; m < NMEL; m++) {
    let lo = pts[m], c = pts[m + 1], hi = pts[m + 2];
    // make sure every filter spans at least ~1.5 bins
    if (hi - lo < 3 * binHz) { lo = c - 1.5 * binHz; hi = c + 1.5 * binHz; }
    const w = []; let sum = 0;
    for (let b = 1; b < nb; b++) {
      const f = b * binHz;
      const v = f <= lo || f >= hi ? 0 : f <= c ? (f - lo) / (c - lo) : (hi - f) / (hi - c);
      if (v > 0) { w.push([b, v]); sum += v; }
    }
    if (!w.length) { const b = Math.max(1, Math.round(c / binHz)); w.push([b, 1]); sum = 1; }
    filters.push(w.map(([b, v]) => [b, v / sum]));
  }
  return { filters, centers: pts.slice(1, -1) };
}

function pickPeaks(env, { fps, minGap = 0.07, k = 1.4, floor = 0.04, win = 0.35 }) {
  // adaptive-threshold peak picking; returns [{t, s}]
  const n = env.length, w = Math.round(win * fps), gap = Math.max(1, Math.round(minGap * fps));
  const out = []; let last = -1e9;
  // prefix sums for local mean
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + env[i];
  for (let i = 2; i < n - 2; i++) {
    const v = env[i];
    if (v < floor || v < env[i - 1] || v < env[i + 1] || v < env[i - 2] || v < env[i + 2]) continue;
    const a = Math.max(0, i - w), b = Math.min(n, i + w);
    const local = (pre[b] - pre[a]) / (b - a);
    if (v < local * k + floor * 0.5) continue;
    if (i - last < gap) { if (out.length && v > out[out.length - 1].v) { out[out.length - 1] = { i, v }; last = i; } continue; }
    out.push({ i, v }); last = i;
  }
  return out;
}

// ---------- main ----------
export function analyze(pcm, opts = {}) {
  const duration = pcm.length / SR;
  const nS = Math.max(1, Math.floor((pcm.length - NFFT) / HOP) + 1);
  const { filters, centers } = melFilterbank();
  const win = new Float32Array(NFFT);
  for (let i = 0; i < NFFT; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (NFFT - 1));
  const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
  const nb = NFFT / 2 + 1, binHz = SR / NFFT;
  const melDb = new Float32Array(nS * NMEL);
  const rms = new Float32Array(nS);
  const bandPow = [new Float32Array(nS), new Float32Array(nS), new Float32Array(nS), new Float32Array(nS)];
  const bandEdges = [[35, 150], [150, 500], [500, 2500], [2500, 11000]].map(([a, b]) => [Math.max(1, Math.round(a / binHz)), Math.min(nb - 1, Math.round(b / binHz))]);
  const chroma = new Float32Array(nS * 12);
  const chromaMap = new Int8Array(nb).fill(-1);
  for (let b = 1; b < nb; b++) { const f = b * binHz; if (f >= 60 && f <= 2100) chromaMap[b] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; }
  const pw = new Float32Array(nb);
  for (let s = 0; s < nS; s++) {
    const o = s * HOP; let e = 0;
    for (let i = 0; i < NFFT; i++) { const x = pcm[o + i] || 0; e += x * x; re[i] = x * win[i]; im[i] = 0; }
    rms[s] = Math.sqrt(e / NFFT);
    fftInPlace(re, im);
    for (let b = 0; b < nb; b++) pw[b] = re[b] * re[b] + im[b] * im[b];
    for (let m = 0; m < NMEL; m++) { let v = 0; const f = filters[m]; for (let j = 0; j < f.length; j++) v += pw[f[j][0]] * f[j][1]; melDb[s * NMEL + m] = 10 * Math.log10(v + 1e-9); }
    for (let k = 0; k < 4; k++) { let v = 0; const [a, b] = bandEdges[k]; for (let i = a; i <= b; i++) v += pw[i]; bandPow[k][s] = v / (b - a + 1); }
    for (let b = 1; b < nb; b++) if (chromaMap[b] >= 0) chroma[s * 12 + chromaMap[b]] += Math.sqrt(pw[b]);
  }
  // normalise mel to 0..1 over a 60 dB window under the loud percentile
  const ref = percentile(melDb, 0.995);
  const mel = new Float32Array(nS * NMEL);
  for (let i = 0; i < mel.length; i++) mel[i] = clamp01((melDb[i] - (ref - 60)) / 60);

  // spectral flux onset envelopes (total / low / mid / high)
  const splitLow = centers.findIndex((c) => c > 160), splitHigh = centers.findIndex((c) => c > 3000);
  const flux = new Float32Array(nS), fl = new Float32Array(nS), fm = new Float32Array(nS), fh = new Float32Array(nS);
  const LAG = 2;
  for (let s = LAG; s < nS; s++) {
    let a = 0, l = 0, m = 0, h = 0;
    for (let k = 0; k < NMEL; k++) {
      const d = mel[s * NMEL + k] - mel[(s - LAG) * NMEL + k];
      if (d > 0) { a += d; if (k < splitLow) l += d; else if (k < splitHigh) m += d; else h += d; }
    }
    flux[s] = a / NMEL; fl[s] = l / splitLow; fm[s] = m / (splitHigh - splitLow); fh[s] = h / (NMEL - splitHigh);
  }

  // ----- tempo -----
  const env = new Float32Array(nS);
  { const loc = smooth(flux, Math.round(0.4 * STFT_FPS)); for (let i = 0; i < nS; i++) env[i] = Math.max(0, flux[i] - loc[i]); const sd = std(env) || 1; for (let i = 0; i < nS; i++) env[i] /= sd; }
  let bpm = opts.bpm || estimateTempo(env);
  // ----- beats -----
  // Most demos are tracked to a click, so first look for a fixed grid: a comb search around
  // the estimate, accepted only if its phase holds steady across the song. Otherwise fall
  // back to a dynamic-programming beat tracker that follows a drifting tempo.
  const phasor = (period, a, b) => { let re = 0, im = 0; const w = 2 * Math.PI / (period * STFT_FPS); for (let i = a; i < b; i++) { re += env[i] * Math.cos(w * i); im -= env[i] * Math.sin(w * i); } return [re, im]; };
  let grid = null, beats = null;
  {
    let bestBpm = bpm, bestMag = -1;
    if (!opts.bpm) for (let c = bpm * 0.96; c <= bpm * 1.04; c += 0.01) { const [r, i] = phasor(60 / c, 0, nS); const m = r * r + i * i; if (m > bestMag) { bestMag = m; bestBpm = c; } }
    if (!opts.bpm) for (const snap of [Math.round(bestBpm), Math.round(bestBpm * 2) / 2]) { if (Math.abs(snap - bestBpm) < 0.09) { const [r, i] = phasor(60 / snap, 0, nS); if (r * r + i * i > bestMag * 0.9) { bestBpm = snap; break; } } }
    const period = 60 / bestBpm;
    // phase stability over 8 windows (skip near-silent ones)
    const phases = [], wN = 8; let tot = 0;
    for (let k = 0; k < wN; k++) { const [r, i] = phasor(period, Math.floor(nS * k / wN), Math.floor(nS * (k + 1) / wN)); const m = Math.hypot(r, i); tot += m; phases.push([Math.atan2(i, r), m]); }
    let cr = 0, ci = 0; for (const [ph, m] of phases) { cr += Math.cos(ph) * m; ci += Math.sin(ph) * m; }
    const coherence = Math.hypot(cr, ci) / (tot || 1);
    if (coherence > 0.86 || opts.bpm) {
      const ph = Math.atan2(ci, cr); // env peaks where w*i + ph = 0 (mod 2pi)
      let off = (-ph / (2 * Math.PI)) * period;
      off = ((off - LAG / STFT_FPS * 0.5) % period + period) % period;
      grid = { period, offset: off, coherence: +coherence.toFixed(3) }; bpm = bestBpm;
    }
    if (opts.debug) console.log('   tempo', { est: +bpm.toFixed(2), bestBpm: +bestBpm.toFixed(3), coherence: +coherence.toFixed(3) });
  }
  if (grid) { if (opts.beatOffset != null) grid.offset = opts.beatOffset; beats = []; for (let t = grid.offset; t < duration; t += grid.period) beats.push(t); }
  else { beats = trackBeats(env, bpm); if (beats.length > 2) bpm = 60 * (beats.length - 1) / (beats[beats.length - 1] - beats[0]); }

  // ----- per-beat features -----
  const nBeats = beats.length;
  const beatFrame = beats.map((t) => Math.min(nS - 1, Math.round(t * STFT_FPS)));
  const bMel = [], bChroma = [], bLow = new Float32Array(nBeats), bLoud = new Float32Array(nBeats);
  for (let i = 0; i < nBeats; i++) {
    const a = beatFrame[i], b = i + 1 < nBeats ? beatFrame[i + 1] : Math.min(nS, a + Math.round(60 / bpm * STFT_FPS));
    const mv = new Float32Array(NMEL), cv = new Float32Array(12); let r = 0;
    for (let s = a; s < b; s++) { for (let k = 0; k < NMEL; k++) mv[k] += mel[s * NMEL + k]; for (let k = 0; k < 12; k++) cv[k] += chroma[s * 12 + k]; r += rms[s]; }
    const len = Math.max(1, b - a);
    for (let k = 0; k < NMEL; k++) mv[k] /= len;
    let cn = 0; for (let k = 0; k < 12; k++) cn += cv[k] * cv[k]; cn = Math.sqrt(cn) || 1; for (let k = 0; k < 12; k++) cv[k] /= cn;
    bMel.push(mv); bChroma.push(cv); bLoud[i] = r / len;
    let lo = 0; for (let s = Math.max(0, a - 3); s <= Math.min(nS - 1, a + 6); s++) lo = Math.max(lo, fl[s]);
    bLow[i] = lo;
  }
  // ----- downbeat phase (assume 4/4): harmonic change + low-end accent -----
  let downPhase = 0;
  if (opts.downbeat != null) downPhase = opts.downbeat;
  else if (nBeats > 16) {
    const score = [0, 0, 0, 0], cnt = [0, 0, 0, 0];
    const lowSd = std(bLow) || 1;
    for (let i = 2; i < nBeats - 2; i++) {
      let dot = 0; for (let k = 0; k < 12; k++) dot += (bChroma[i - 1][k] + bChroma[i - 2][k]) * (bChroma[i][k] + bChroma[i + 1][k]);
      const change = 1 - dot / 4;
      score[i % 4] += change * 2.2 + (bLow[i] / lowSd) * 0.25; cnt[i % 4]++;
    }
    let best = -1; for (let p = 0; p < 4; p++) { const v = score[p] / Math.max(1, cnt[p]); if (v > best) { best = v; downPhase = p; } }
  }
  // ----- 50 fps frame matrix -----
  const nF = Math.ceil(duration * FPS);
  const frames = new Uint8Array(nF * FRAME_BYTES);
  const bandRef = bandPow.map((b) => 10 * Math.log10(percentile(b, 0.99) + 1e-12));
  const rmsDb = Float32Array.from(rms, (v) => 20 * Math.log10(v + 1e-6));
  const rmsRef = percentile(rmsDb, 0.99);
  // "loud" is a composite intensity curve: demos are usually limited flat, so level alone says
  // little. Blend level, spectral fullness, brightness and onset density, then stretch the
  // song's own 4th..97th percentile range to 0..1.
  const loudCurve = (() => {
    const R = Math.round(1.1 * STFT_FPS);
    const full = new Float32Array(nS), bright = new Float32Array(nS);
    for (let s = 0; s < nS; s++) { let a = 0, b = 0; for (let k = 0; k < NMEL; k++) { const v = mel[s * NMEL + k]; a += v; if (k >= NMEL * 0.55) b += v; } full[s] = a / NMEL; bright[s] = b / (NMEL * 0.45); }
    const parts = [[Float32Array.from(rmsDb, (v) => Math.max(v, rmsRef - 40)), 0.34], [full, 0.3], [bright, 0.2], [flux, 0.16]].map(([a, w]) => {
      const sm = smooth(a, R), lo = percentile(sm, 0.04), hi = percentile(sm, 0.97);
      return [Float32Array.from(sm, (v) => clamp01((v - lo) / ((hi - lo) || 1))), w];
    });
    const out = new Float32Array(nS);
    for (const [a, w] of parts) for (let s = 0; s < nS; s++) out[s] += a[s] * w;
    const silent = rmsRef - 34; // true silence always reads as zero
    for (let s = 0; s < nS; s++) out[s] *= clamp01((rmsDb[s] - silent) / 8 + 0.15);
    const sm = smooth(out, Math.round(0.35 * STFT_FPS)), lo = percentile(sm, 0.03), hi = percentile(sm, 0.985);
    return Float32Array.from(sm, (v) => clamp01((v - lo) / ((hi - lo) || 1)));
  })();
  const fluxRef = [flux, fl, fm, fh].map((f) => percentile(f, 0.995) || 1);
  const q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let f = 0; f < nF; f++) {
    const s0 = Math.min(nS - 1, f * 3), s1 = Math.min(nS, s0 + 3), o = f * FRAME_BYTES;
    for (let k = 0; k < MEL_OUT; k++) { let v = 0; for (let s = s0; s < s1; s++) v += mel[s * NMEL + 2 * k] + mel[s * NMEL + 2 * k + 1]; frames[o + k] = q(v / (2 * (s1 - s0))); }
    for (let b = 0; b < 4; b++) { let v = 0; for (let s = s0; s < s1; s++) v = Math.max(v, bandPow[b][s]); frames[o + MEL_OUT + b] = q((10 * Math.log10(v + 1e-12) - (bandRef[b] - 30)) / 30); }
    let r = -200, l = 0; const fx = [0, 0, 0, 0];
    for (let s = s0; s < s1; s++) { r = Math.max(r, rmsDb[s]); l += loudCurve[s]; fx[0] = Math.max(fx[0], flux[s]); fx[1] = Math.max(fx[1], fl[s]); fx[2] = Math.max(fx[2], fm[s]); fx[3] = Math.max(fx[3], fh[s]); }
    frames[o + MEL_OUT + 4] = q((r - (rmsRef - 42)) / 42);
    frames[o + MEL_OUT + 5] = q(l / (s1 - s0));
    for (let k = 0; k < 4; k++) frames[o + MEL_OUT + 6 + k] = q(fx[k] / fluxRef[k]);
  }
  // ----- discrete onsets per band -----
  const onsetList = (f, ref, o) => pickPeaks(Float32Array.from(f, (v) => v / ref), { fps: STFT_FPS, ...o })
    .flatMap((p) => [Math.max(0, Math.round((p.i - LAG * 0.5) / STFT_FPS * 1000)), Math.min(255, Math.round(p.v * 200))]);
  const onsets = {
    low: onsetList(fl, fluxRef[1], { minGap: 0.11, k: 1.7, floor: 0.16 }),
    mid: onsetList(fm, fluxRef[2], { minGap: 0.1, k: 1.6, floor: 0.16 }),
    high: onsetList(fh, fluxRef[3], { minGap: 0.06, k: 1.5, floor: 0.14 }),
  };

  // ----- sections from bar-level self-similarity novelty -----
  const bars = [];
  for (let i = downPhase; i + 3 < nBeats; i += 4) bars.push(i);
  const nBars = bars.length;
  const feat = bars.map((bi) => {
    const v = new Float32Array(NMEL + 12 + 1);
    for (let j = 0; j < 4; j++) { for (let k = 0; k < NMEL; k++) v[k] += bMel[bi + j][k] / 4; for (let k = 0; k < 12; k++) v[NMEL + k] += bChroma[bi + j][k] / 4 * 0.6; v[NMEL + 12] += bLoud[bi + j] / 4; }
    return v;
  });
  const barLoud = feat.map((v) => v[NMEL + 12]);
  const lmax = Math.max(...barLoud, 1e-6);
  const barLoudDb = barLoud.map((v) => clamp01((20 * Math.log10(v / lmax + 1e-4) + 30) / 30));
  for (let b = 0; b < nBars; b++) feat[b][NMEL + 12] = barLoudDb[b] * 2.5;
  // z-score dims
  const dim = NMEL + 13;
  for (let d = 0; d < dim; d++) { const col = feat.map((v) => v[d]); const m = mean(col), sd = std(col) || 1; for (let b = 0; b < nBars; b++) feat[b][d] = (feat[b][d] - m) / sd * (d < NMEL ? 1 : d < NMEL + 12 ? 0.7 : 2); }
  const sim = (a, b) => { let dot = 0, na = 0, nb2 = 0; for (let d = 0; d < dim; d++) { dot += a[d] * b[d]; na += a[d] * a[d]; nb2 += b[d] * b[d]; } return dot / (Math.sqrt(na * nb2) || 1); };
  const K = 4, novelty = new Float32Array(nBars);
  for (let b = 1; b < nBars; b++) {
    let v = 0;
    for (let i = -K; i < K; i++) for (let j = -K; j < K; j++) {
      const x = b + i, y = b + j; if (x < 0 || y < 0 || x >= nBars || y >= nBars) continue;
      const sgn = (i < 0) === (j < 0) ? 1 : -1; const g = Math.exp(-(i * i + j * j) / (2 * 2.2 * 2.2));
      v += sgn * g * sim(feat[x], feat[y]);
    }
    novelty[b] = Math.max(0, v);
  }
  const nMean = mean(novelty), nSd = std(novelty);
  let bounds = [0];
  const cand = [];
  for (let b = 2; b < nBars - 1; b++) if (novelty[b] >= novelty[b - 1] && novelty[b] > novelty[b + 1] && novelty[b] > nMean + 0.35 * nSd) cand.push(b);
  cand.sort((a, b) => novelty[b] - novelty[a]);
  const minBars = opts.minSectionBars || 4;
  for (const c of cand) if (bounds.every((x) => Math.abs(x - c) >= minBars) && nBars - c >= 2) bounds.push(c);
  bounds.sort((a, b) => a - b);
  const barTime = (b) => (b >= nBars ? duration : b <= 0 ? 0 : beats[bars[b]]);
  let sections = bounds.map((b, i) => {
    const e = i + 1 < bounds.length ? bounds[i + 1] : nBars;
    const f = new Float32Array(dim); for (let x = b; x < e; x++) for (let d = 0; d < dim; d++) f[d] += feat[x][d] / (e - b);
    const t0 = barTime(b), t1 = i + 1 < bounds.length ? barTime(e) : duration;
    const fa = Math.floor(t0 * FPS), fb = Math.min(nF, Math.floor(t1 * FPS));
    let loud = 0, treb = 0, bass = 0, fx = 0;
    for (let x = fa; x < fb; x++) { const o = x * FRAME_BYTES + MEL_OUT; loud += frames[o + 5]; treb += frames[o + 3]; bass += frames[o]; fx += frames[o + 6]; }
    const n = Math.max(1, fb - fa) * 255;
    return { t0: +t0.toFixed(3), t1: +t1.toFixed(3), bar0: b, bars: e - b, loud: +(loud / n).toFixed(3), bright: +(treb / n).toFixed(3), bass: +(bass / n).toFixed(3), busy: +(fx / n).toFixed(3), f };
  });
  // cluster into letters (repeat detection)
  const letters = []; const protos = [];
  for (const s of sections) {
    let best = -1, bestSim = 0.72;
    protos.forEach((p, i) => { const v = sim(p, s.f); if (v > bestSim) { bestSim = v; best = i; } });
    if (best < 0) { protos.push(s.f); best = protos.length - 1; }
    letters.push(String.fromCharCode(65 + Math.min(25, best)));
  }
  const louds = sections.map((s) => s.loud), lo = Math.min(...louds), hi = Math.max(...louds);
  sections = sections.map((s, i) => {
    const level = s.loud;
    let kind = level >= 0.7 ? 'high' : level <= 0.4 ? 'low' : 'mid';
    if (i === 0 && level < 0.62) kind = 'intro';
    if (i === sections.length - 1 && sections.length > 2 && level < 0.75) kind = 'outro';
    const { f, ...rest } = s;
    return { ...rest, level: +level.toFixed(3), letter: letters[i], kind };
  });

  // ----- impacts (sudden rises) and quiet passages -----
  const loudF = new Float32Array(nF); for (let f = 0; f < nF; f++) loudF[f] = frames[f * FRAME_BYTES + MEL_OUT + 5] / 255;
  let impacts = [];
  {
    const look = Math.round(1.4 * FPS), rise = new Float32Array(nF);
    const pre = new Float64Array(nF + 1); for (let f = 0; f < nF; f++) pre[f + 1] = pre[f] + loudF[f];
    for (let f = 0; f < nF; f++) { const a = Math.max(0, f - look), b = Math.min(nF, f + look); rise[f] = (pre[b] - pre[f]) / Math.max(1, b - f) - (pre[f] - pre[a]) / Math.max(1, f - a); }
    const gap = Math.round(3 * FPS);
    for (let f = 1; f < nF - 1; f++) {
      if (rise[f] < 0.16) continue;
      let isMax = true; for (let g = Math.max(0, f - gap); g <= Math.min(nF - 1, f + gap); g++) if (rise[g] > rise[f] || (rise[g] === rise[f] && g < f)) { isMax = false; break; }
      if (isMax) impacts.push({ t: +(f / FPS).toFixed(2), s: +Math.min(1, rise[f] * 1.8).toFixed(2) });
    }
  }
  const quiet = []; let qs = -1;
  for (let f = 0; f < nF; f++) {
    const isQ = loudF[f] < 0.18;
    if (isQ && qs < 0) qs = f;
    if ((!isQ || f === nF - 1) && qs >= 0) { if (f - qs > 1.2 * FPS) quiet.push([+(qs / FPS).toFixed(2), +(f / FPS).toFixed(2)]); qs = -1; }
  }
  let peakF = 0; { const sl = smooth(loudF, 2 * FPS); for (let f = 0; f < nF; f++) if (sl[f] > sl[peakF]) peakF = f; }

  const meta = {
    v: ANALYSIS_VERSION, duration: +duration.toFixed(3), fps: FPS, nFrames: nF, melBands: MEL_OUT, cols: COLS,
    bpm: +bpm.toFixed(3), grid: grid ? { period: +grid.period.toFixed(6), offset: +grid.offset.toFixed(4) } : null,
    beats: grid ? null : beats.map((t) => Math.round(t * 1000)), downbeat: downPhase,
    sections, onsets, impacts, quiet, peak: +(peakF / FPS).toFixed(2),
  };
  return { meta, frames };
}

function estimateTempo(env) {
  const n = env.length, minLag = Math.round(60 / 200 * STFT_FPS), maxLag = Math.round(60 / 55 * STFT_FPS);
  const ac = new Float32Array(maxLag + 2);
  const N = Math.min(n, STFT_FPS * 400);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) { let s = 0; for (let i = lag; i < N; i++) s += env[i] * env[i - lag]; ac[lag] = s / (N - lag); }
  let best = minLag, bestV = -1e9;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const b = 60 * STFT_FPS / lag;
    // include energy at the double and half period so true beat levels win
    let v = ac[lag] + 0.5 * (ac[Math.min(maxLag, lag * 2)] || 0) + 0.25 * (ac[Math.round(lag / 2)] || 0);
    const prior = Math.exp(-0.5 * (Math.log2(b / 118) / 0.85) ** 2);
    v *= prior;
    if (v > bestV) { bestV = v; best = lag; }
  }
  const y0 = ac[best - 1], y1 = ac[best], y2 = ac[best + 1];
  const d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
  return 60 * STFT_FPS / (best + (Math.abs(d) < 1 ? d : 0));
}

function trackBeats(env, bpm) {
  const n = env.length, period = 60 / bpm * STFT_FPS, tight = 100;
  const score = new Float32Array(n), back = new Int32Array(n).fill(-1);
  const lo = Math.round(period * 0.5), hi = Math.round(period * 2);
  for (let i = 0; i < n; i++) {
    let best = -1e9, bi = -1;
    for (let p = i - hi; p <= i - lo; p++) {
      if (p < 0) continue;
      const c = score[p] - tight * Math.log((i - p) / period) ** 2;
      if (c > best) { best = c; bi = p; }
    }
    score[i] = env[i] + (bi >= 0 ? best : 0); back[i] = bi;
  }
  // best ending beat in the tail
  let end = n - 1, bv = -1e9;
  for (let i = Math.max(0, n - Math.round(period * 1.5)); i < n; i++) if (score[i] > bv) { bv = score[i]; end = i; }
  const out = [];
  for (let i = end; i >= 0; i = back[i]) out.push(i / STFT_FPS);
  return out.reverse();
}

// ---------- container: [u32 jsonLen][json][frames] ----------
export function packAnalysis({ meta, frames }) {
  const json = new TextEncoder().encode(JSON.stringify(meta));
  const out = new Uint8Array(4 + json.length + frames.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4); out.set(frames, 4 + json.length);
  return out;
}
export function unpackAnalysis(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const len = new DataView(u8.buffer, u8.byteOffset, 4).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + len)));
  return { meta, frames: u8.subarray(4 + len) };
}
