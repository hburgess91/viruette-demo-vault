// The visualizer engine: owns the canvas, the low-resolution scene target, the post chain
// (warp -> palette quantise -> CRT) and the life cycle of the current song world.
import { GL, loadImage } from './gl.js';
import { palette, mulberry32, atlasKit, clamp } from './kit.js';
import wretched from './worlds/wretched.js';
import tired from './worlds/tired.js';
import hibernator from './worlds/hibernator.js';
import swam from './worlds/swam.js';
import suffocate from './worlds/suffocate.js';

export const LOGICAL_W = 216;
const MAX_PAL = 24;
const BASE = import.meta.env.BASE_URL;

// The worlds are bundled with the engine rather than fetched one by one: a page that is open
// while a new version is published must never need a code file that no longer exists.
const WORLDS = { wretched, tired, hibernator, swam, suffocate };
export const THEMES = Object.keys(WORLDS);

// ---- pass 1: scene warp, transitions, lighting, palette quantise (logical resolution) ----
const FS_GRADE = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_scene, u_hold;
uniform vec2 u_res; uniform float u_time;
uniform vec2 u_offset; uniform float u_zoom, u_roll;
uniform vec4 u_wobble;   // ampX px, wavelength px, phase, ampY px
uniform vec4 u_haze;     // amp px, y0, y1 (0..1 from top), phase
uniform vec3 u_glitch;   // amount, seed, block height px
uniform float u_chroma, u_mirror, u_fade, u_dither, u_invert;
uniform vec4 u_flash, u_tint;
uniform vec3 u_cut;      // type, progress (1 = new shot only), seed
uniform vec3 u_pal[${MAX_PAL}]; uniform vec3 u_palOut[${MAX_PAL}]; uniform int u_palN;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bayer4(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); int b = (i.x ^ i.y) ;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y * 4 + i.x]) + 0.5) / 16.0; }
vec2 warp(vec2 p){
  vec2 c = u_res * 0.5; p -= c;
  float cr = cos(u_roll), sr = sin(u_roll); p = mat2(cr, -sr, sr, cr) * p / u_zoom; p += c + u_offset;
  if (u_mirror > 0.5) { p.x = c.x - abs(p.x - c.x); if (u_mirror > 1.5) p.y = c.y - abs(p.y - c.y) * 0.999; }
  float yn = p.y / u_res.y;
  p.x += u_wobble.x * sin(p.y / max(1.0, u_wobble.y) * 6.2832 + u_wobble.z);
  p.y += u_wobble.w * sin(p.x / max(1.0, u_wobble.y * 1.7) * 6.2832 + u_wobble.z * 0.8);
  float hz = smoothstep(u_haze.y, mix(u_haze.y, u_haze.z, 0.35), yn) * (1.0 - smoothstep(mix(u_haze.y, u_haze.z, 0.65), u_haze.z, yn));
  p.x += u_haze.x * hz * sin(p.y * 0.9 + u_haze.w * 3.0 + sin(p.y * 0.23 + u_haze.w) * 2.0);
  if (u_glitch.x > 0.0) { float row = floor(p.y / max(1.0, u_glitch.z)); float r = h21(vec2(row, u_glitch.y));
    if (r < u_glitch.x) p.x += (h21(vec2(row, u_glitch.y + 7.0)) - 0.5) * 60.0 * u_glitch.x; }
  return p;
}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 tap(sampler2D s, vec2 p){ vec2 q = floor(p) + 0.5; return texture(s, vec2(q.x, u_res.y - q.y) / u_res).rgb; }
void main(){
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;       // logical pixel, y down
  vec2 cell = floor(px);
  vec2 p = warp(px);
  vec3 col;
  if (u_chroma > 0.01) { col = vec3(tap(u_scene, p - vec2(u_chroma, 0.0)).r, tap(u_scene, p).g, tap(u_scene, p + vec2(u_chroma, 0.0)).b); }
  else col = tap(u_scene, p);
  // shot transition against the held frame
  if (u_cut.y < 1.0 && u_cut.x > 0.5) {
    float k = u_cut.y, m = 0.0; int ty = int(u_cut.x + 0.5);
    if (ty == 1) { float bands = 12.0; float f = fract(px.y / u_res.y * bands); m = step(f, k); }               // venetian
    else if (ty == 2) { m = step(h21(floor(px / 3.0) + u_cut.z), k); }                                           // block dissolve
    else if (ty == 3) { float colN = floor(px.x / 18.0); float d = h21(vec2(colN, u_cut.z)) * 0.5; m = step(1.0 - clamp((k - d) / 0.5, 0.0, 1.0), px.y / u_res.y); } // falling columns
    else if (ty == 4) { vec2 d = abs(px - u_res * 0.5) / u_res; m = step(d.x + d.y, k * 1.05); }                 // diamond iris
    else if (ty == 5) { m = step(px.x / u_res.x + (bayer4(cell) - 0.5) * 0.18, k * 1.2 - 0.1); }                 // dithered wipe
    else if (ty == 6) { m = step(bayer4(cell), k); }                                                             // ordered dissolve
    else if (ty == 7) { m = step(vn(px / 30.0 + u_cut.z) * 0.7 + vn(px / 8.0 - u_cut.z) * 0.2 + bayer4(cell) * 0.1, k * 1.15 - 0.05); } // smoke: the new shot seeps through in soft patches
    else m = step(0.5, k);
    col = mix(tap(u_hold, px), col, m);
  }
  col = mix(col, col * u_tint.rgb, u_tint.a);
  col += u_flash.rgb * u_flash.a;
  if (u_invert > 0.0) col = mix(col, 1.0 - col, u_invert);
  col *= (1.0 - u_fade);
  // ordered dither + nearest palette colour, then remap through the live palette
  col += (bayer4(cell) - 0.5) * u_dither;
  float best = 1e9; int bi = 0;
  for (int i = 0; i < ${MAX_PAL}; i++) { if (i >= u_palN) break; vec3 d = (col - u_pal[i]) * vec3(0.55, 0.77, 0.33); float dd = dot(d, d); if (dd < best) { best = dd; bi = i; } }
  o = vec4(u_palOut[bi], 1.0);
}`;

// ---- pass 2: upscale to the screen with a CRT / analogue-video treatment ----
const FS_CRT = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_src; uniform vec2 u_res, u_out; uniform float u_time, u_amt, u_hum, u_fringe;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 crisp(vec2 uv){
  vec2 px = uv * u_res, sc = u_out / u_res;
  vec2 i = floor(px), f = px - i;
  f = clamp((f - 0.5) * sc + 0.5, 0.0, 1.0);
  return texture(u_src, (i + f) / u_res).rgb;
}
void main(){
  vec2 uv = v_uv; vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  uv = 0.5 + c * (1.0 + 0.035 * u_amt * r2);                       // slight barrel
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { o = vec4(0.012, 0.01, 0.016, 1.0); return; }
  vec3 col;
  float fr = u_fringe / u_res.x;
  if (fr > 0.0) col = vec3(crisp(uv + vec2(fr, 0.0)).r, crisp(uv).g, crisp(uv - vec2(fr, 0.0)).b); else col = crisp(uv);
  float line = uv.y * u_res.y;
  float scan = 0.5 + 0.5 * cos(line * 6.2832);
  col *= mix(1.0, 0.74 + 0.26 * scan, u_amt * step(2.5, u_out.y / u_res.y));
  float mask = mod(floor(gl_FragCoord.x), 3.0);                     // aperture grille
  col *= mix(vec3(1.0), vec3(mask == 0.0 ? 1.06 : 0.97, mask == 1.0 ? 1.06 : 0.97, mask == 2.0 ? 1.06 : 0.97), u_amt * 0.6);
  float hum = sin((uv.y * 1.3 + u_time * 0.11) * 6.2832);           // slow rolling brightness bar
  col *= 1.0 + 0.035 * u_hum * hum;
  col += (h21(gl_FragCoord.xy + fract(u_time) * 91.7) - 0.5) * 0.035 * u_amt;
  col *= mix(1.0, 1.0 - smoothstep(0.18, 0.62, r2), 0.55 * u_amt);  // vignette
  o = vec4(max(col, 0.0) * 1.05, 1.0);
}`;

const DEFAULT_POST = () => ({
  offset: [0, 0], zoom: 1, roll: 0, wobble: [0, 40, 0, 0], haze: [0, 0, 0, 0], glitch: [0, 0, 6],
  chroma: 0, mirror: 0, fade: 0, dither: 0.06, invert: 0, tint: [1, 1, 1, 0], palOut: null, fringe: 0.35, hum: 1,
});

export class Visualizer {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings;
    this.g = new GL(canvas);
    this.g.program('grade', FS_GRADE); this.g.program('crt', FS_CRT);
    this.world = null; this.worldId = null; this.loading = null; this.features = null;
    this.running = false; this.time = 0; this.lastNow = 0; this.lastT = -1;
    this.tier = 0; this.slow = 0; this.frameSkip = false; this.fps = 60;
    this.flashEnv = 0; this.flashCol = [1, 1, 1]; this.lastFlash = -9;
    this.cutState = null; this.getTime = () => 0; this.isPlaying = () => false;
    this._raf = this._raf.bind(this);
    this.resize();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }

  resize() {
    const r = this.canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    const cap = [3, 2, 1.5, 1.25][this.tier] || 1.25;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const bw = Math.max(2, Math.round(r.width * dpr)), bh = Math.max(2, Math.round(r.height * dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
    const H = Math.round(clamp(LOGICAL_W * r.height / r.width, 288, 480));
    if (!this.scene || this.H !== H) {
      const g = this.g;
      for (const t of [this.scene, this.graded, this.hold]) g.freeTarget(t);
      this.W = LOGICAL_W; this.H = H;
      this.scene = g.target(this.W, H); this.hold = g.target(this.W, H); this.graded = g.target(this.W, H, { linear: true });
      if (this.world && this.world.resize) this.world.resize(this.W, H);
      if (this.ctx) { this.ctx.W = this.W; this.ctx.H = H; }
    }
  }

  /** Load (or switch to) a world. Resolves when it is ready to draw. */
  async setWorld(id, features, seed) {
    this.features = features;
    if (this.worldId === id && this.world) { this.reseed(seed); return; }
    const ticket = (this.loading = {});
    this.disposeWorld();
    const mod = WORLDS[id] || WORLDS.wretched;
    const base = `${BASE}art/${mod.id}/`;
    const g = this.g, assets = { tex: {}, atlas: null, zones: {} };
    const jobs = Object.entries(mod.images || {}).map(async ([name, file]) => {
      const im = await loadImage(base + file);
      assets.tex[name] = g.texture(im, { repeat: (mod.repeat || []).includes(name) });
    });
    if (mod.atlas !== false) jobs.push((async () => {
      const [im, meta] = await Promise.all([loadImage(base + 'atlas.png'), fetch(base + 'atlas.json').then((r) => r.json())]);
      assets.atlas = { tex: g.texture(im), frames: meta.frames, anims: meta.anims };
    })());
    if (mod.zones) jobs.push(fetch(base + 'zones.json').then((r) => r.json()).then((z) => { assets.zones = z; }).catch(() => {}));
    await Promise.all(jobs);
    if (this.loading !== ticket) { for (const t of Object.values(assets.tex)) g.freeTexture(t); if (assets.atlas) g.freeTexture(assets.atlas.tex); return; }
    const pal = palette(mod.palette);
    this.ctx = {
      g, W: this.W, H: this.H, assets, pal, zones: assets.zones, settings: this.settings, features,
      sp: assets.atlas ? atlasKit(g, assets.atlas) : null, seed: seed >>> 0, rand: mulberry32(seed), time: 0, post: DEFAULT_POST(),
      flash: (amt, col) => this.flash(amt, col), cut: (type, dur) => this.cut(type, dur), scene: () => this.scene,
      // an authored { type: 'shot', name } holds for its `dur`, or until the section it sits in ends
      shotOverride: (f, valid) => { const e = features.lastEvent('shot', f.t); return e && valid.includes(e.name) && (e.dur ? e.age < e.dur : e.t >= f.section.t0) ? e.name : null; },
    };
    this.pal = pal; this.worldMod = mod; this.worldId = id; this.assets = assets;
    this.world = mod.create(this.ctx);
    this.lastT = -1;
  }
  reseed(seed) {
    if (!this.world) return;
    this.ctx.seed = seed >>> 0; this.ctx.rand = mulberry32(seed); this.ctx.features = this.features;
    if (this.world.dispose) this.world.dispose();
    this.world = this.worldMod.create(this.ctx); this.lastT = -1;
  }
  disposeWorld() {
    if (this.world && this.world.dispose) this.world.dispose();
    if (this.assets) { for (const t of Object.values(this.assets.tex)) this.g.freeTexture(t); if (this.assets.atlas) this.g.freeTexture(this.assets.atlas.tex); }
    this.world = null; this.worldId = null; this.assets = null; this.cutState = null; this.flashEnv = 0;
  }

  /** Request a full-screen flash. Rate- and level-limited so nothing strobes hazardously. */
  flash(amt, col) {
    const reduced = this.settings.reduceFlash, minGap = reduced ? 1.2 : 0.38;
    if (this.time - this.lastFlash < minGap) return false;
    this.lastFlash = this.time; this.flashEnv = Math.min(reduced ? 0.1 : 0.6, amt); this.flashCol = col || [1, 1, 1];
    return true;
  }
  /** Start a transition from the frame that is on screen now to whatever is drawn next. */
  cut(type = 1, dur = 0.3) {
    const gl = this.g.gl; this.g.flush();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.scene.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hold.fbo);
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.settings.reduceMotion) { type = 6; dur = Math.max(dur, 0.5); }
    this.cutState = { type, dur, t0: this.time, seed: Math.random() * 100 };
  }

  start() { if (!this.running) { this.running = true; this.lastNow = performance.now(); requestAnimationFrame(this._raf); } }
  stop() { this.running = false; }

  _raf(now) {
    if (!this.running) return;
    requestAnimationFrame(this._raf);
    const dt = Math.min(0.1, (now - this.lastNow) / 1000); this.lastNow = now;
    if (this.tier >= 3) { this.frameSkip = !this.frameSkip; if (this.frameSkip) { this.carry = (this.carry || 0) + dt; return; } }
    const step = dt + (this.carry || 0); this.carry = 0;
    // adaptive quality: sustained slow frames lower the resolution, then halve the frame rate
    this.fps += ((1 / Math.max(0.001, step)) - this.fps) * 0.05;
    if (step > (this.tier >= 3 ? 0.05 : 0.024)) this.slow += step; else this.slow = Math.max(0, this.slow - step * 0.5);
    if (this.slow > 2.5 && this.tier < 3 && this.settings.quality === 'auto') { this.tier++; this.slow = 0; this.resize(); }
    this.frame(step);
  }

  frame(dt) {
    if (this.lost || !this.world || !this.features) return;
    const g = this.g, ctx = this.ctx; g.drawCalls = 0;
    this.time += dt; ctx.time = this.time; ctx.dt = dt; ctx.W = this.W; ctx.H = this.H;
    const t = this.getTime(), f = this.features.at(t);
    f.playing = this.isPlaying();
    const seeked = this.lastT >= 0 && (t < this.lastT - 0.05 || t > this.lastT + 0.6);
    if (seeked) { this.cutState = null; this.flashEnv = 0; if (this.world.onSeek) this.world.onSeek(f); }
    this.lastT = t;
    ctx.post = DEFAULT_POST();
    this.arcCut(f, t, seeked);
    this.world.update(f, dt);
    g.bind(this.scene, [0, 0, 0]);
    this.world.draw(f, dt);
    this.arc(f, t, seeked);
    g.flush();
    this.authored(f, t, seeked);
    this.present(dt);
  }

  /**
   * The song's arc, laid over every world the same way: in the two bars before a drop the frame
   * closes in and creeps forward; on the downbeat it snaps open with a cut, a punch of the lens
   * and one flash (the flash limiter still applies).
   */
  arc(f, t, seeked) {
    const g = this.g, p = this.ctx.post, calm = this.settings.reduceMotion;
    if (f.build > 0.01) {
      // the frame closes in from top and bottom: a soft shadow in bands the dither breaks up, never a hard bar
      const k = f.build * f.build, h = Math.round(k * this.H * 0.16), bands = 8;
      for (let i = 0; i < bands && h > 0; i++) { const y = Math.round((h * i) / bands), bh = Math.ceil(h / bands), a = 0.85 * (1 - i / bands) ** 1.5 * k; g.rect(0, y, this.W, bh, [0, 0, 0], a); g.rect(0, this.H - y - bh, this.W, bh, [0, 0, 0], a); }
      if (!calm) p.zoom *= 1 + k * 0.035;
    }
    if (f.drop > 0.01 && !calm) { p.zoom *= 1 + f.drop * 0.07; p.chroma += f.drop * 2.2; }
  }
  /** Called before the world draws, while the previous frame is still in the scene buffer to cut away from. */
  arcCut(f, t, seeked) {
    if (!seeked && f.playing && this.prevArcT != null && t > this.prevArcT && t - this.prevArcT < 0.5) {
      for (const d of this.features.drops) if (d.t > this.prevArcT && d.t <= t) { this.cut(d.chorus ? 7 : 6, 0.36); this.flash(0.25 + d.s * 0.3, [1, 1, 1]); }
    }
    this.prevArcT = t;
  }

  /**
   * Hand-timed events from the track's metadata, laid over whatever the world is doing.
   * One-shots: flash {amount,color}, cut {style,dur}. Held for `dur` seconds: blackout, invert,
   * glitch {amount}, zoom {amount}, shake {amount}, tint {color,amount}, mirror. Worlds also read
   * `shot` {name} to force a location (see shotOverride).
   */
  authored(f, t, seeked) {
    const F = this.features; if (!F.events.length) return;
    const p = this.ctx.post, hex = (h, d) => (/^#?[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map((i) => parseInt(h.replace('#', '').padStart(6, '0').slice(i - 1, i + 1), 16) / 255) : d);
    if (!seeked && this.prevEventT != null && t > this.prevEventT) for (const e of F.eventsBetween(this.prevEventT, t)) {
      if (e.type === 'flash') this.flash(e.amount ?? 0.4, hex(e.color, [1, 1, 1]));
      else if (e.type === 'cut') this.cut(e.style || 2, e.dur || 0.3);
    }
    this.prevEventT = t;
    for (const e of F.events) {
      if (e.t > t) break; const dur = e.dur || 0.5, k = (t - e.t) / dur; if (k >= 1) continue;
      const env = 1 - k, amt = e.amount ?? 1;
      if (e.type === 'blackout') p.fade = Math.max(p.fade, k < 0.85 ? 1 : (1 - k) / 0.15);
      else if (e.type === 'invert') p.invert = 1;
      else if (e.type === 'glitch') p.glitch = [Math.max(p.glitch[0], 0.5 * amt), Math.floor(t * 14), 6];
      else if (e.type === 'zoom') p.zoom += 0.12 * amt * env * env;
      else if (e.type === 'shake') p.offset = [p.offset[0] + Math.sin(t * 91) * 3 * amt * env, p.offset[1] + Math.cos(t * 77) * 3 * amt * env];
      else if (e.type === 'tint') { const c = hex(e.color, [1, 0.3, 0.2]); p.tint = [c[0], c[1], c[2], 0.5 * amt * env]; }
      else if (e.type === 'mirror') p.mirror = 1;
    }
  }

  present(dt) {
    const g = this.g, p = this.ctx.post, s = this.settings, calm = s.reduceMotion ? 0.25 : 1;
    this.flashEnv *= Math.exp(-dt * 9);
    let cut = [0, 1, 0];
    if (this.cutState) { const k = (this.time - this.cutState.t0) / this.cutState.dur; if (k >= 1) this.cutState = null; else cut = [this.cutState.type, k, this.cutState.seed]; }
    const pal = this.pal, out = p.palOut || pal, n = Math.min(MAX_PAL, pal.length);
    const a = (this._palA ||= new Float32Array(MAX_PAL * 3)), b = (this._palB ||= new Float32Array(MAX_PAL * 3));
    for (let i = 0; i < n; i++) { a.set(pal[i], i * 3); b.set(out[i] || pal[i], i * 3); }
    g.pass(g.programs.get('grade'), this.graded, {
      u_scene: this.scene, u_hold: this.hold, u_res: [this.W, this.H], u_time: this.time,
      u_offset: [p.offset[0] * calm, p.offset[1] * calm], u_zoom: 1 + (p.zoom - 1) * calm, u_roll: p.roll * calm,
      u_wobble: [p.wobble[0] * calm, p.wobble[1], p.wobble[2], p.wobble[3] * calm], u_haze: [p.haze[0] * calm, p.haze[1], p.haze[2], p.haze[3]],
      u_glitch: [s.reduceFlash ? Math.min(p.glitch[0], 0.08) : p.glitch[0] * calm, p.glitch[1], p.glitch[2]],
      u_chroma: p.chroma * calm, u_mirror: s.reduceMotion ? 0 : p.mirror, u_fade: p.fade, u_dither: p.dither, u_invert: s.reduceFlash ? 0 : p.invert,
      u_flash: [...this.flashCol, this.flashEnv], u_tint: p.tint, u_cut: cut,
      'u_pal': a, 'u_palOut': b, u_palN: n,
    });
    const gl = g.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    g.pass(g.programs.get('crt'), null, {
      u_src: this.graded, u_res: [this.W, this.H], u_out: [this.canvas.width, this.canvas.height], u_time: this.time,
      u_amt: this.tier >= 2 ? 0.6 : 1, u_hum: s.reduceMotion ? 0 : p.hum, u_fringe: this.tier >= 2 ? 0 : p.fringe,
    });
  }

  /** Render one frame at a given song time (used for stills and tests). */
  renderAt(t) { const prev = this.getTime; this.getTime = () => t; this.frame(1 / 60); this.getTime = prev; }

  dispose() { this.stop(); this.disposeWorld(); this.g.dispose(); }
}
