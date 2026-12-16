// Shared helpers for the song worlds.
import palettes from '../../art/palettes.json';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const tri = (x) => 1 - Math.abs(((x % 1) + 1) % 1 * 2 - 1); // 0..1..0
export const TAU = Math.PI * 2;
/** Quantise a value to n steps: the "held on twos" look for mechanical motion. */
export const step = (x, n) => Math.floor(x * n) / n;
/** Beat-locked ease: snaps most of the way on the beat, then glides — motion with weight that still lands in time. */
export const glide = (ph, sharp = 3) => 1 - (1 - clamp(ph)) ** sharp;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Stateless hash -> 0..1, for per-bar / per-object variation that survives seeking. */
export function hash(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];

export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const palette = (name) => palettes[name].colors.map(hex);
export const paletteHex = (name) => palettes[name].colors;
export const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mixPal = (a, b, t) => a.map((c, i) => mixRgb(c, b[i] || c, t));
export const scaleRgb = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Sprite helpers bound to an atlas { tex, frames, anims }. */
export function atlasKit(g, atlas) {
  const F = atlas.frames, A = atlas.anims;
  const frame = (name) => F[name];
  /** Draw frame `name` with its (ax, ay) anchor (0..1) at x,y. `s` = scale. */
  const draw = (name, x, y, o = {}) => {
    const f = F[name]; if (!f) return;
    const s = o.s || 1, ax = o.ax != null ? o.ax : 0.5, ay = o.ay != null ? o.ay : 1;
    const w = f.w * s * (o.sx || 1), h = f.h * s * (o.sy || 1);
    const dx = x - w * ax, dy = y - h * ay;
    g.sprite(atlas.tex, f.x, f.y, f.w, f.h, o.snap === false ? dx : Math.round(dx), o.snap === false ? dy : Math.round(dy), w, h, o);
  };
  /** Draw animation frame by (possibly fractional / negative) index. */
  const anim = (name, i, x, y, o) => { const list = A[name]; if (!list) return draw(name, x, y, o); const n = list.length; draw(list[((Math.floor(i) % n) + n) % n], x, y, o); };
  const count = (name) => (A[name] ? A[name].length : 1);
  /** Draw a looping animation by phase (1 = one whole loop), whatever its frame count: tempo-locked loops stay locked when frames are added. */
  const loop = (name, phase, x, y, o) => anim(name, (phase - Math.floor(phase)) * count(name), x, y, o);
  /** Draw a play-once animation by progress 0..1 (holds the last frame). */
  const once = (name, p, x, y, o) => anim(name, Math.max(0, Math.min(count(name) - 1, Math.floor(p * count(name)))), x, y, o);
  /** Like loop(), but dissolves each frame into the next: slow loops (breathing, swaying, drifting) read as continuous motion.
   *  The body stays solid throughout — only the pixels that differ fade in, then the old ones fade out. */
  const morph = (name, phase, x, y, o = {}) => {
    const n = count(name); if (n < 2) return draw(A[name] ? A[name][0] : name, x, y, o);
    const p = (phase - Math.floor(phase)) * n, i = Math.floor(p), fr = p - i, a = o.a == null ? 1 : o.a;
    const a0 = 1 - smooth(0.5, 1, fr), a1 = smooth(0, 0.5, fr);
    if (a0 > 0.01) anim(name, i, x, y, a0 > 0.99 ? o : { ...o, a: a * a0 });
    if (a1 > 0.01) anim(name, i + 1, x, y, a1 > 0.99 ? o : { ...o, a: a * a1 });
  };
  return { frame, draw, anim, loop, once, morph, count, has: (n) => !!(F[n] || A[n]) };
}

/** Draw a 384-wide strip mirror-tiled horizontally so it scrolls forever without a seam. */
export function mirrorStrip(g, tex, scrollX, y, viewW, o) {
  const w = tex.w, period = w * 2;
  let x0 = -(((scrollX % period) + period) % period);
  for (let x = x0, i = 0; x < viewW; x += w, i++) {
    if (x + w <= 0) continue;
    const flipped = (Math.round((x - x0) / w) % 2) === 1;
    g.sprite(tex, 0, 0, w, tex.h, Math.round(x), Math.round(y), w, tex.h, flipped ? { ...o, flipX: true } : o);
  }
}

/** Camera that frames a window of size (W,H) inside a w×h painting, clamped to its edges. */
export function frameIn(w, h, W, H, cx, cy) {
  return [Math.round(clamp(cx - W / 2, 0, Math.max(0, w - W))), Math.round(clamp(cy - H / 2, 0, Math.max(0, h - H)))];
}

/** Section-driven shot list: returns the shot for the current section, with seeded variation. */
export function shotFor(plan, f, seed) {
  const s = f.section;
  const byIndex = plan.byIndex && plan.byIndex[s.i];
  const options = byIndex || plan[s.kind] || plan.default;
  if (typeof options === 'string') return options;
  return options[Math.floor(hash(seed, s.i, 7) * options.length)];
}

/** Build a texture from a 2D canvas drawing callback. */
export function canvasTex(g, w, h, drawFn, opts) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); drawFn(x, w, h);
  return g.texture(c, opts);
}
/** Soft radial falloff (white, alpha) — quantised by the palette pass into dithered light pools. */
export const glowTex = (g, size = 64, power = 1.6) => canvasTex(g, size, size, (x) => {
  const im = x.createImageData(size, size), r = size / 2;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const d = Math.hypot(i + 0.5 - r, j + 0.5 - r) / r, a = d >= 1 ? 0 : (1 - d) ** power;
    const o = (j * size + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.round(a * 255);
  }
  x.putImageData(im, 0, 0);
});
/** A light cone: apex at top centre, widening downwards, fading with distance. */
export const coneTex = (g, w = 64, h = 128) => canvasTex(g, w, h, (x) => {
  const im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const half = (j / h) * (w / 2) + 1, d = Math.abs(i + 0.5 - w / 2) / half;
    const a = d >= 1 ? 0 : (1 - d * d) * (1 - j / h) ** 0.8;
    const o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.round(a * 255);
  }
  x.putImageData(im, 0, 0);
});
/** Light pool helper. */
export function glow(g, tex, x, y, r, color, a) { if (a > 0.004) g.sprite(tex, 0, 0, tex.w, tex.h, x - r, y - r, r * 2, r * 2, { tint: color, a, add: 1 }); }
/** Beam from (x,y) pointing at `angle` (0 = straight down), length len, base width w. */
export function beam(g, tex, x, y, angle, len, w, color, a) {
  if (a > 0.004) g.sprite(tex, 0, 0, tex.w, tex.h, x - w / 2, y, w, len, { tint: color, a, add: 1, rot: angle, ox: 0.5, oy: 0 });
}
/** Tiny stateless particle field: n particles with per-index pseudo-random lifetimes. */
export function particles(n, seed, t, period, fn) {
  for (let i = 0; i < n; i++) {
    const off = hash(seed, i) * period, age = (((t + off) % period) + period) % period, cycle = Math.floor((t + off) / period);
    fn(i, age / period, hash(seed, i, cycle + 11), hash(seed, i, cycle + 23), hash(seed, i, cycle + 37));
  }
}

/** Rotate hue (degrees) and scale saturation of an rgb triple. */
export function hueShift(c, deg, sat = 1) {
  const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  // rotate around the grey axis (YIQ)
  const i = 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2], q = 0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2];
  const i2 = (i * cs - q * sn) * sat, q2 = (i * sn + q * cs) * sat;
  return [clamp(l + 0.956 * i2 + 0.621 * q2), clamp(l - 0.272 * i2 - 0.647 * q2), clamp(l + -1.106 * i2 + 1.703 * q2)];
}
/** Vertical gradient texture (1 × h) from colour stops [[pos 0..1, rgb], …]; the palette pass dithers it. */
export const gradientTex = (g, stops, h = 128) => canvasTex(g, 1, h, (x) => {
  const gr = x.createLinearGradient(0, 0, 0, h);
  for (const [p, c] of stops) gr.addColorStop(p, `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`);
  x.fillStyle = gr; x.fillRect(0, 0, 1, h);
}, { linear: true });
/** Draw a mirror-tiled strip as a wobbling water reflection: rows of the strip, upside down. */
export function reflectStrip(g, tex, scrollX, dstY, rows, squash, phase, amp, o) {
  const w = tex.w, period = w * 2, base = -(((scrollX % period) + period) % period);
  for (let r = 0; r < rows; r += 2) {
    const sy = tex.h - 2 - Math.floor(r * squash); if (sy < 0) break;
    const dx = Math.round(Math.sin(r * 0.33 + phase) * amp * (0.4 + r / rows));
    for (let x = base, i = 0; x < 216 + 8; x += w, i++) {
      if (x + w <= -8) continue;
      g.sprite(tex, 0, sy, w, 2, Math.round(x) + dx, dstY + r, w, 2, i % 2 ? { ...o, flipX: true } : o);
    }
  }
}
