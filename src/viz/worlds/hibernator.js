// HIBERNATOR — a desert road trip in pseudo-3D. The road plane is drawn in a shader, the
// roadside is OutRun-style scaled billboards, and on the horizon a colossal skeleton sleeps
// through the verses, wakes in the breakdown and walks with you for the rest of the song.
import { clamp, smooth, hash, step, easeInOut, TAU, glowTex, glow, coneTex, beam, mirrorStrip, gradientTex, mixRgb } from '../kit.js';

const FS_ROAD = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_sand; uniform vec2 u_res;
uniform float u_horizon, u_k, u_dist, u_camx, u_curve;
uniform vec3 u_cSand2, u_cRoad, u_cRoad2, u_cLine, u_cEdge, u_cFog;
void main(){
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;
  float d = px.y - u_horizon;
  if (d < 0.5) discard;
  float z = u_k / d;                                   // depth of this scanline
  float wx = (px.x - u_res.x * 0.5) / d + u_camx + u_curve * z * z;   // world x in road units
  float wz = z + u_dist;
  float band = step(0.5, fract(wz * 0.25));            // alternating ground bands, the arcade way
  vec3 sand = texture(u_sand, vec2(wx, wz) * 0.45).rgb;
  sand = mix(sand, sand * 0.82, band * 0.6);
  vec3 col = sand;
  float ax = abs(wx), rw = 0.62;
  float rumble = step(0.5, fract(wz * 1.5));
  if (ax < rw + 0.07) col = mix(u_cEdge, u_cSand2, rumble);                              // rumble strip
  if (ax < rw) { col = mix(u_cRoad, u_cRoad2, band * 0.45); if (ax < 0.035 && fract(wz * 0.5) < 0.5) col = u_cLine; }
  float fog = smoothstep(2.0, 46.0, z);
  col = mix(col, u_cFog, fog * 0.92);
  o = vec4(col, 1.0);
}`;

// what can stand beside the road: [sprite, height in road units, min side offset]
const PROPS = [['cactus_a', 2.2, 1.1], ['cactus_b', 1.5, 1.0], ['rock_a', 1.0, 1.0], ['rock_b', 1.0, 1.2], ['skull_rex', 3.2, 2.2], ['spine', 2.6, 2.6], ['mammoth', 5.5, 3.4], ['pumpjack', 4.2, 2.6],
  ['gas_station', 4.5, 3.6], ['motel_sign', 4.4, 1.5], ['water_tower', 5.5, 2.4], ['billboard', 4.2, 2.4], ['wrecked_car', 1.7, 1.5], ['vulture', 2.0, 1.0], ['lizard', 2.2, 0.95], ['tumbleweed', 0.7, 0.9], ['dustdevil', 4.6, 2.8]];
// loops per beat for the roadside things that move
const LOOPS = { pumpjack: 0.5, vulture: 1, lizard: 0.5, dustdevil: 1 };
const COMMON = [0, 1, 2, 3, 15, 0, 1], ODD = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16];
const SEG = 3.2;        // road units between roadside slots
const SPEED = 2.2;      // road units per beat
const K_PERSP = 58;

class Hibernator {
  constructor(ctx) {
    this.c = ctx; const g = ctx.g, P = ctx.pal;
    this.K = { char: P[0], umber: P[1], brown: P[2], rust2: P[3], rust: P[4], clay: P[5], ochre: P[6], sand: P[7], bone: P[8], rose2: P[9], rose: P[10], blush: P[11], petrol: P[12], teal2: P[13], teal: P[14], sea: P[15], acid2: P[16], acid: P[17] };
    const K = this.K;
    this.prog = g.program('hib-road', FS_ROAD);
    this.glowT = glowTex(g, 64, 1.4); this.coneT = coneTex(g, 64, 128);
    this.skyDay = gradientTex(g, [[0, K.teal2], [0.35, K.teal], [0.62, K.rose], [0.85, K.blush], [1, K.sand]]);
    this.skyHot = gradientTex(g, [[0, K.rust2], [0.4, K.clay], [0.7, K.ochre], [1, K.bone]]);
    const F = ctx.features, r = ctx.rand;
    const mains = F.sections.filter((s) => s.kind !== 'intro' && s.kind !== 'outro');
    // the skeleton wakes during the quietest main section in the middle of the song
    const mid = mains.filter((s) => s.t0 > F.dur * 0.25 && s.t0 < F.dur * 0.8);
    this.wake = mid.length ? mid.reduce((a, b) => (b.level < a.level ? b : a)) : { t0: F.dur * 0.45, t1: F.dur * 0.55 };
    this.lastMain = mains[mains.length - 1] || F.sections[F.sections.length - 1];
    this.side = r() < 0.5 ? 1 : -1;                               // which side the titan is on
    this.rare = r() < 0.2 || /rare/.test(location.search);        // a second sun, with a skull in it
    const lum = (col) => 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2];
    this.nightPal = P.map((col, i) => (i >= 16 ? col : mixRgb([col[0] * 0.3, col[1] * 0.36, col[2] * 0.5], P[12 + Math.min(3, Math.floor(lum(col) * 4.2))], 0.55)));
    // distance travelled: the car crawls while the skeleton is getting up
    const b0 = F.beatPos(this.wake.t0), b1 = F.beatPos(this.wake.t1);
    this.distAt = (beat) => (beat < b0 ? beat : beat < b1 ? b0 + (beat - b0) * 0.25 : b0 + (b1 - b0) * 0.25 + (beat - b1)) * SPEED;
  }
  update() {}

  draw(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, post = c.post, sp = c.sp, T = c.assets.tex, F = c.features;
    const t = f.t, lvl = f.section.level, kick = f.kick, groove = F.avg('bass', t, 0.25);
    // ---- story state ----
    const waking = t >= this.wake.t0 && t < this.wake.t1, awake = t >= this.wake.t1;
    const night = smooth(this.wake.t0 - 0.2, this.wake.t0 + 2.5, t) * (1 - smooth(this.wake.t1 - 0.6, this.wake.t1 + 0.15, t));
    const ch = f.chorus * (1 - night), big = ch > 0.5;            // the choruses: foot down, sky on fire
    const finale = (f.section === this.lastMain || f.finale > 0) && awake ? Math.max(f.finale, smooth(0, 4, f.sectionAge)) : 0;
    const hot = clamp(Math.max(ch, smooth(0.8, 0.95, lvl) * 0.5) * (1 - night));
    // ---- elastic camera: the whole frame leans and bounces with the rhythm section ----
    const sway = Math.sin(f.bar * Math.PI) * (0.16 + lvl * 0.12 + ch * 0.1);
    const speedK = waking ? 0.25 : 1, dist = this.distAt(f.beat) + f.chorusBeats * 0.7 * SPEED;   // 70% faster through the choruses
    const bounce = kick * (3 + ch * 3) * speedK;
    const horizon = Math.round(H * 0.5 + bounce * 0.6 - finale * 8);
    const curve = Math.sin(f.bar * 0.21 + c.seed % 7) * 0.0026 * (0.4 + lvl);
    post.zoom = 1 + groove * 0.012 + kick * (0.02 + ch * 0.016) * speedK;
    post.roll = Math.sin(f.bar * Math.PI) * (0.012 + ch * 0.014) * lvl + (f.snare > 0.6 ? (f.snareN % 2 ? 0.012 : -0.012) : 0);
    post.haze = [1.2 + lvl * 2.2 + hot * 1.5, (horizon - 46) / H, (horizon + 30) / H, t * 1.9];
    post.dither = 0.09;
    if (night > 0.01) post.palOut = c.pal.map((col, i) => mixRgb(col, this.nightPal[i], night));
    else if (finale > 0 || ch > 0.02) { const k = Math.max(finale * (0.4 + 0.3 * f.pulse), ch * 0.3 * f.pulse); post.palOut = c.pal.map((col, i) => (i === 14 || i === 15 ? mixRgb(col, K.acid2, k) : col)); }

    // ---- sky and sun ----
    g.sprite(this.skyDay, 0, 0, 1, this.skyDay.h, 0, 0, W, horizon + 2);
    if (hot > 0.01) g.sprite(this.skyHot, 0, 0, 1, this.skyHot.h, 0, 0, W, horizon + 2, { a: hot * 0.85 });
    const sunR = 44 + groove * 8 + finale * 16, sunX = W / 2 - sway * 30 - this.side * 26, sunY = horizon - 40 - Math.sin(Math.min(1, f.progress * 1.2) * Math.PI) * 60;
    // choruses: the sun throws a wheel of rays that turns a notch on every beat
    if (ch > 0.02) {
      const turn = (Math.floor(f.beat) + 1 - (1 - Math.min(1, f.beatPhase * 3)) ** 3) * (TAU / 24), rays = 12;
      for (let i = 0; i < rays; i++) beam(g, this.coneT, sunX, sunY, turn + (i / rays) * TAU, 300, 46, i % 2 ? K.bone : K.rose, ch * (0.1 + f.pulse * 0.1 + finale * 0.06));
    }
    this.sun(sunX, sunY, sunR + ch * 6, f);
    if (this.rare && awake) { this.sun(W - sunX + 30, sunY + 30, 22, f); if (sp.has('skull_rex')) sp.draw('skull_rex', W - sunX + 30, sunY + 44, { s: 0.3, tint: K.umber, solid: 1, snap: false }); }
    // ---- far mesas, and the Hibernator itself ----
    mirrorStrip(g, T.mesa, dist * 1.6 + sway * 40 + 400, horizon - T.mesa.h + 8, W);
    // vultures turning on the thermal above the sun
    if (sp.has('vulture_soar')) for (let i = 0; i < 3; i++) {
      const a = t * (0.32 + i * 0.05) + i * 2.1, vx = sunX + Math.cos(a) * (38 + i * 16), vy = sunY - 26 - i * 9 + Math.sin(a) * (9 + i * 3);
      sp.loop('vulture_soar', f.beat / 2 + i * 0.3, vx, vy, { s: 0.5, ay: 0.5, snap: false, flipX: Math.sin(a) > 0, tint: K.umber, solid: 1 });
    }
    this.titan(f, horizon, waking, awake, sway, ch);
    // ---- the road ----
    g.pass(this.prog, c.scene(), {
      u_sand: T.sand, u_res: [W, H], u_horizon: horizon, u_k: K_PERSP, u_dist: dist, u_camx: sway, u_curve: curve,
      u_cSand2: K.bone, u_cRoad: K.umber, u_cRoad2: K.brown, u_cLine: mixRgb(K.sand, K.acid, ch * f.pulse), u_cEdge: mixRgb(K.rust, K.rose, ch), u_cFog: mixRgb(mixRgb(K.blush, K.sand, 0.5), K.ochre, ch * 0.5),
    });
    // ---- roadside, far to near ----
    const first = Math.floor(dist / SEG);
    for (let s = first + 13; s >= first; s--) {
      const z = s * SEG - dist; if (z < 0.34 || z > 40) continue;
      const d = K_PERSP / z, y = horizon + d, shade = clamp(1.25 - z / 36);
      const X = (wx) => W / 2 + (wx - sway - curve * z * z) * d;
      // ribcage arches over the road in the loud sections: you drive through the animal
      if ((big ? s % 3 === 0 : lvl > 0.8 && s % 6 === 0 && hash(c.seed, s, 1) < 0.5) && sp.has('ribs_arch')) {      // every third slot in a chorus: a tunnel of ribs
        const fr = sp.frame('ribs_arch'), sc = d * 4.6 / fr.h;
        sp.draw('ribs_arch', X(0), y + 2, { s: sc, sy: 1 + (awake ? kick * 0.05 : 0), snap: false, tint: [shade, shade, shade] });
        continue;
      }
      for (const sideK of [-1, 1]) {
        if (hash(c.seed, s, sideK + 5) < 0.3) continue;
        const odd = hash(c.seed, s, sideK + 9) < 0.3 + f.heat * 0.2 + ch * 0.25, list = odd ? ODD : COMMON;
        const [name, hu, minOff] = PROPS[list[Math.floor(hash(c.seed, s, sideK + 13) * list.length)]];
        const fr = sp.frame(name) || sp.frame(name + '_00'); if (!fr) continue;
        const wander = name === 'dustdevil' ? Math.sin(t * 0.9 + s) * 0.7 : 0;
        const wx = sideK * (minOff + hash(c.seed, s, sideK + 17) * 1.6 + wander), sc = d * hu / fr.h;
        // once the Hibernator is awake, every skeleton on the roadside twitches with the kick
        const bony = name === 'skull_rex' || name === 'spine' || name === 'mammoth';
        const o = { s: sc, snap: false, flipX: sideK > 0, tint: [shade, shade, shade], sy: bony && awake ? 1 + kick * 0.08 : 1 };
        if (LOOPS[name]) sp.loop(name, f.beat * LOOPS[name] + hash(s, 3), X(wx), y, o); else sp.draw(name, X(wx), y, o);
        if (name === 'motel_sign' && f.beatI % 2 === 0) glow(g, this.glowT, X(wx), y - d * hu * 0.75, d * 0.9, K.acid, 0.3);
      }
      // every so often a tumbleweed bowls across the road, bouncing
      if (s % 5 === 2 && sp.has('tumble') && hash(c.seed, s, 41) < 0.7) {
        const cross = (((f.beat * 0.16 + hash(s, 6)) % 1) + 1) % 1, wx = (cross - 0.5) * 9 * (s % 2 ? 1 : -1), fr = sp.frame('tumble_00') || sp.frame('tumbleweed');
        if (fr) sp.loop('tumble', (f.beat * 0.9 + hash(s, 7)) * (s % 2 ? 1 : -1), X(wx), y + 4 * d * 0.8 / fr.h - Math.abs(Math.sin(f.beat * Math.PI * 0.9 + s)) * d * 0.35, { s: d * 0.8 / fr.h, snap: false, tint: [shade, shade, shade] });
      }
    }
    // a jackalope keeps pace with the car when the band is at full tilt
    if (sp.has('jackalope') && (big || lvl > 0.9) && !waking) {
      const z = 2.6 + Math.sin(f.bar * 0.45) * 0.9, d = K_PERSP / z, fr = sp.frame('jackalope_00'), jside = c.seed % 2 ? 1 : -1;
      const enter = smooth(0, 2.5, f.sectionAge) * smooth(0, 1.5, f.sectionLeft);
      if (fr && enter > 0.01) sp.loop('jackalope', f.beat, W / 2 + (jside * (1.05 + (1 - enter) * 3) - sway - curve * z * z) * d, horizon + d - Math.abs(Math.sin(f.beat * TAU)) * 2, { s: d * 0.9 / fr.h, snap: false, flipX: jside < 0 });
    }
    // ---- the car ----
    if (sp.has('hood')) sp.draw('hood', W / 2 + sway * 22, H + 2 + bounce, { ay: 1 });
    glow(g, this.glowT, W / 2 + sway * 22, H - 30, 90, K.bone, 0.06 + hot * 0.08);
    // dust in the headwind
    for (let i = 0; i < 16; i++) { const a = (t * (0.6 + hash(i, 3)) + hash(i, 1)) % 1, x = W / 2 + (hash(i, 2) - 0.5) * W * (0.2 + a * 1.6), y = horizon + 6 + a * a * (H - horizon); g.rect(Math.round(x), Math.round(y), 1 + Math.round(a * 2), 1, K.bone, (1 - a) * 0.5 * speedK); }
    // the song stops dead; so does the picture
    if (f.t > f.dur - 0.12) post.fade = 1;
    if (f.t < 0.8) post.fade = Math.max(post.fade, 1 - f.t / 0.8);
    if (f.impact > 0.5 && f.impactAge < 0.05) c.flash(0.3, K.bone);
  }

  sun(x, y, r, f) {
    const g = this.c.g, K = this.K;
    glow(g, this.glowT, x, y, r * 2.1, K.sand, 0.2 + f.bass * 0.12);
    // a banded arcade sun: horizontal slats that slide down through the disc
    for (let j = -r; j < r; j++) {
      const w = Math.sqrt(r * r - j * j), yy = Math.round(y + j), v = (j + r) / (2 * r);
      if (v > 0.45 && ((Math.round(j) + Math.floor(f.beat * 6)) % 7 + 7) % 7 < 1 + v * 3) continue;
      g.rect(Math.round(x - w), yy, Math.round(w * 2), 1, v < 0.35 ? K.bone : v < 0.65 ? K.sand : v < 0.85 ? K.ochre : K.rose, 1);
    }
  }

  titan(f, horizon, waking, awake, sway, ch = 0) {
    const c = this.c, sp = c.sp, K = this.K, g = c.g, { W } = c; if (!sp.has('titan_sleep') && !sp.has('titan_walk')) return;
    const base = horizon + 36, side = this.side;
    // parallax: it sits far away and slides slowly as the road sways
    // standing, it is taller than it was long: it shuffles in towards the road as it gets up so its head stays in the picture
    const riseLen0 = Math.min((this.wake.t1 - this.wake.t0) * 0.6, f.beatDur * 8), stood = awake ? 1 : waking ? easeInOut(clamp((f.t - (this.wake.t1 - riseLen0)) / riseLen0)) : 0;
    const x = W / 2 + side * (46 - stood * 30 - sway * 26) + (awake ? Math.sin(f.bar * 0.35) * 8 : 0);
    const o = { flipX: side < 0 };
    if (!waking && !awake) {
      sp.draw('titan_sleep', x, base, { ...o, tint: [0.86, 0.82, 0.86] });
      // it stirs: one eye flickers green on the snare in the loud sections
      if (f.section.level > 0.85 && f.snare > 0.5) glow(g, this.glowT, x + side * 40, base - 56, 9, K.acid, f.snare);
      return;
    }
    if (waking) {
      // it stirs through the breakdown — a shudder on each kick — then heaves itself up over the last few bars
      const n = sp.count('titan_rise'), len = this.wake.t1 - this.wake.t0, riseLen = Math.min(len * 0.6, f.beatDur * 8);
      const up = easeInOut(clamp((f.t - (this.wake.t1 - riseLen)) / riseLen));
      // while it stirs, the first two frames trade places on the kick; then the whole rise plays through once
      const fr = up > 0 ? Math.min(n - 1, 1 + Math.floor(up * (n - 1))) : (f.kick > 0.45 ? 1 : 0);
      sp.anim('titan_rise', fr, x + (up <= 0 && f.kick > 0.5 ? (f.kickN % 2 ? 1 : -1) : 0), base, o);
      glow(g, this.glowT, x + side * 30, base - 80 - up * 70, 14 + f.kick * 8, K.acid, 0.5 + f.kick * 0.5);
      // sand pouring off its back
      for (let i = 0; i < 18; i++) { const a = (f.t * (0.9 + hash(i, 5) * 0.6) + hash(i, 6)) % 1, px = x + (hash(i, 7) - 0.5) * 150, py = base - 30 - up * 120 * hash(i, 8) + a * a * 70; g.rect(Math.round(px), Math.round(Math.min(base, py)), 1, 2, K.sand, (1 - a) * (0.25 + up * 0.5)); }
      return;
    }
    sp.loop('titan_walk', f.beat / 2, x, base + Math.round(f.pulse * 2), o);   // a full stride every two beats: a footfall on each beat
    const ex = x + side * 34, ey = base - 170;
    // choruses: its eye becomes a searchlight raking the desert in time
    if (ch > 0.02) beam(g, this.coneT, ex, ey, -side * (0.5 + Math.sin(f.beat * Math.PI / 2) * 0.55), 260, 50, K.acid, ch * (0.22 + f.kick * 0.2));
    glow(g, this.glowT, ex, ey, 12 + f.kick * 10 + ch * 6, K.acid, 0.55 + f.snare * 0.4);
    // dust kicked up at each footfall: a low cloud that rolls out from the feet and thins
    if (f.beatPhase < 0.5) { const k = f.beatPhase / 0.5; for (let i = 0; i < 14 + Math.round(ch * 14); i++) { const dx = (hash(i, f.beatI) - 0.5) * (60 + k * 120), dy = -hash(i, 3, f.beatI) * (4 + k * 16 * (1 + ch)); g.rect(Math.round(x + dx), Math.round(base - 2 + dy), 2, 1, i % 3 ? K.sand : K.bone, (1 - k) * 0.6); } }
  }

  dispose() { const g = this.c.g; for (const t of [this.glowT, this.coneT, this.skyDay, this.skyHot]) g.freeTexture(t); }
}

export default { id: 'hibernator', palette: 'hibernator', images: { mesa: 'strip_mesa.png', sand: 'tex_sand.png' }, repeat: ['sand'], create: (ctx) => new Hibernator(ctx) };
