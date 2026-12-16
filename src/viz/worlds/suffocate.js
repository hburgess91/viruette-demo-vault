// I SUFFOCATE — an industrial labyrinth seen from inside. An endless corridor is ray-cast in
// a shader from four tile textures; it narrows, twists and breathes more as the song goes on.
// Two chambers interrupt it: a wall of surveillance monitors showing other corridors, and a
// shaft with a failing fan. Someone is always standing a little too far away to see.
import { clamp, lerp, smooth, hash, step, tri, TAU, glowTex, coneTex, glow, beam, frameIn, mixRgb, particles } from '../kit.js';

const FS_CORRIDOR = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_wall, u_wall2, u_floor, u_ceil;
uniform vec2 u_res, u_half;            // u_half: corridor half width / half height
uniform float u_z, u_twist, u_bend, u_light, u_flick, u_seed, u_green, u_roll;
uniform vec3 u_fog, u_tube, u_toxic;
float h11(float n){ return fract(sin(n * 127.1 + u_seed) * 43758.5453); }
void main(){
  vec2 p = (vec2(v_uv.x, 1.0 - v_uv.y) - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float cr = cos(u_roll), sr = sin(u_roll); p = mat2(cr, -sr, sr, cr) * p;
  // first hit without distortion, then bend and twist the ray by that depth and hit again
  float t0 = min(u_half.x / max(abs(p.x), 1e-4), u_half.y / max(abs(p.y), 1e-4));
  float a = u_twist * t0; float ca = cos(a), sa = sin(a);
  vec2 q = mat2(ca, -sa, sa, ca) * p; q.x += u_bend * t0 * 0.02;
  float tx = u_half.x / max(abs(q.x), 1e-4), ty = u_half.y / max(abs(q.y), 1e-4);
  float t = min(tx, ty); vec3 hit = vec3(q * t, t);
  float z = hit.z * 0.5 + u_z; vec3 col; float tile;
  if (tx < ty) {                                         // side wall
    vec2 uv = vec2(z, hit.y / u_half.y * 0.5 + 0.5); tile = floor(z);
    col = (mod(tile, 5.0) < 1.0 ? texture(u_wall2, uv) : texture(u_wall, uv)).rgb;
  } else if (q.y > 0.0) { col = texture(u_floor, vec2(hit.x * 1.0, z)).rgb; tile = floor(z); }
  else { col = texture(u_ceil, vec2(hit.x * 0.5 + 0.5, z)).rgb; tile = floor(z); }
  // fluorescent tubes every third ceiling tile; some are dead, some stutter
  float nearest = floor(z / 3.0 + 0.5) * 3.0, lit = step(0.25, h11(nearest)) * mix(1.0, step(0.5, h11(nearest + u_flick)), step(0.72, h11(nearest * 3.7)));
  float dl = abs(z - nearest);
  float lamp = lit * u_light / (1.0 + dl * dl * 0.9);
  float fog = exp(-t * 0.1);
  vec3 lightCol = mix(u_tube, u_toxic, u_green);
  col = col * (0.16 + lamp * 1.15) * lightCol * 1.15;
  if (tx >= ty && q.y < 0.0 && dl < 0.5 && lit > 0.5) col += u_tube * u_light * 0.25 * (1.0 - abs(hit.x) / u_half.x);   // the tube itself
  col = mix(u_fog, col, fog);
  o = vec4(col, 1.0);
}`;

const ORDER = ['corridor', 'corridor|monitors', 'corridor|fanroom', 'fanroom|corridor', 'monitors', 'corridor'];

class Suffocate {
  constructor(ctx) {
    this.c = ctx; const g = ctx.g, P = ctx.pal;
    this.K = { ink: P[0], soot: P[1], wine2: P[2], wine: P[3], burg: P[4], blood: P[5], red: P[6], steel3: P[7], steel2: P[8], steel: P[9], ash: P[10], cold: P[11], white: P[12], moss: P[13], green2: P[14], green: P[15], toxic: P[16] };
    this.prog = g.program('suf-corridor', FS_CORRIDOR);
    this.glowT = glowTex(g, 64, 1.5); this.coneT = coneTex(g, 64, 128);
    this.feed = [0, 1, 2].map(() => g.target(72, 54));            // little corridor renders for the monitor wall
    const F = ctx.features, r = ctx.rand, z = ctx.zones || {};
    this.z = { fanroom: Object.assign({ fan: { x: 192, y: 190, r: 95 }, door: { x: 127, y: 423, w: 130, h: 189 }, floor_y: 618 }, z.fanroom), monitors: Object.assign({ screens: [], floor_y: 600 }, z.monitors) };
    this.mains = F.sections.filter((s) => s.kind !== 'outro');
    const first = F.impacts[0]; this.wakeT = first && first.t < 12 ? first.t : 0;       // lights come up at the first real downbeat
    this.watcherScreen = Math.floor(r() * 12); this.fanDir = r() < 0.5 ? 1 : -1;
    this.rare = r() < 0.2 || /rare/.test(location.search);       // a hand on the glass in the last seconds
    this.figures = Array.from({ length: 4 }, (_, i) => ({ x: 60 + r() * 264, kind: ['figure_a', 'figure_b', 'figure_c'][i % 3], ph: r() * 9 }));
    this.shot = 'corridor';
  }

  shotAt(f) {
    const forced = this.c.shotOverride(f, ['corridor', 'monitors', 'fanroom']); if (forced) return forced;
    const s = f.section;
    if (s.kind === 'outro' || f.t < this.wakeT + 1) return 'corridor';
    const idx = this.mains.indexOf(s), bars = f.barI - s.bar0;
    if (s.chorus) return ['corridor', 'fanroom', 'corridor', 'monitors'][Math.floor(bars / 2) % 4];      // the chorus cannot stay in one room
    let plan = ORDER[Math.max(0, idx) % ORDER.length];
    // long sections break into phrases: 6 bars of one place, 2 of another, sooner as the song goes on
    if (idx === 0) plan = 'corridor';
    if (!plan.includes('|')) { if (plan === 'corridor' && s.bars > 12 && bars > 7) { const k = Math.floor((bars - 8) / 4); return k % 3 === 0 ? 'monitors' : k % 3 === 2 ? 'fanroom' : 'corridor'; } return plan; }
    const [a, b] = plan.split('|'), len = f.progress > 0.6 ? 2 : 4;
    return Math.floor(bars / len) % 2 ? b : a;
  }
  update(f) {
    const next = this.shotAt(f);
    if (next !== this.shot) { if (f.playing && this.prevT != null && Math.abs(f.t - this.prevT) < 0.3) this.c.cut(hash(f.barI, 3) < 0.5 ? 7 : 5, 0.2); this.shot = next; }
    this.prevT = f.t;
  }
  onSeek() { this.prevT = null; }

  // disorientation grows with the song; D drives almost everything
  params(f) {
    const F = this.c.features, D = smooth(0.12, 0.88, f.progress), slowBass = F.avg('bass', f.t, 0.3);
    const ch = f.chorus;
    // two-bar lungs; in the chorus they hyperventilate, a gasp on every beat laid over the slow breath
    const breath = clamp(Math.sin(f.bar * Math.PI * 0.5) * 0.5 + 0.5 + ch * (f.pulse - 0.4) * 0.6, -0.2, 1.2);
    const squeeze = 1 - D * 0.3;
    return {
      D, breath, ch, z: f.beat * (0.55 + D * 0.35) + f.chorusBeats * 0.65,
      half: [(0.62 * squeeze) * (1 + (breath - 0.5) * (0.1 + D * 0.3 + ch * 0.12) + slowBass * 0.06), 0.5 * (1 - (breath - 0.5) * (0.06 + D * 0.2 + ch * 0.08))],
      twist: Math.sin(f.bar * 0.37) * (D * D * 0.16 + ch * 0.07), bend: Math.sin(f.bar * 0.23 + 1) * (0.3 + D * 2.4),
      roll: Math.sin(f.bar * 0.19) * D * 0.25 + (f.snare > 0.6 ? (f.snareN % 2 ? 1 : -1) * 0.03 * D : 0),
      green: Math.max(smooth(0.45, 0.9, f.progress) * (0.5 + 0.5 * Math.sin(f.bar * 0.5)), ch * (f.barI % 2 ? 0.95 : 0.15)),     // chorus: every other bar the tubes go toxic
    };
  }
  // where a point (x, y in corridor units, depth d) lands on screen — the inverse of the shader's ray warp
  project(p, x, y, d) {
    const { W, H } = this.c, qx = x / d - p.bend * d * 0.02, qy = y / d, a = p.twist * d;
    let px = Math.cos(a) * qx - Math.sin(a) * qy, py = Math.sin(a) * qx + Math.cos(a) * qy;
    const r = p.roll, rx = Math.cos(r) * px - Math.sin(r) * py, ry = Math.sin(r) * px + Math.cos(r) * py;
    return [W / 2 + rx * H, H / 2 + ry * H];
  }
  corridor(target, f, p, zOff, light) {
    const c = this.c, T = c.assets.tex, K = this.K;
    c.g.pass(this.prog, target, {
      u_wall: T.wall, u_wall2: T.wall2, u_floor: T.floor, u_ceil: T.ceil, u_res: [target.w, target.h], u_half: p.half,
      u_z: p.z + zOff, u_twist: p.twist, u_bend: p.bend, u_roll: p.roll, u_light: light, u_flick: c.settings.reduceFlash ? 0 : Math.floor(f.hatN / 2), u_seed: (c.seed % 97) * 0.13,
      u_green: p.green, u_fog: mixRgb(K.soot, K.wine2, 0.5 + 0.5 * p.breath), u_tube: K.white, u_toxic: K.toxic,
    });
  }

  draw(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, post = c.post, sp = c.sp, F = c.features, p = this.params(f);
    const t = f.t, D = p.D, outro = f.section.kind === 'outro';
    // power: off before the first downbeat, starved whenever the low end drops out of the mix
    const waking = this.wakeT ? smooth(this.wakeT - 0.15, this.wakeT + 0.4, t) : 1;
    const starve = f.progress > 0.3 && F.avg('bass', t, 0.25) < 0.4 * (f.section.bass || 0.5) ? 0.3 : 1;
    let light = (0.55 + f.loud * 0.5 + f.kick * 0.25) * waking * starve;
    if (!waking || waking < 1) light = Math.max(light, (f.kick > 0.5 || f.snare > 0.5) ? 0.5 : 0.02);   // count-in: each hit strikes the tube
    if (outro) light *= 1 - smooth(0, 4, f.sectionAge) * 0.85;
    if (c.settings.reduceFlash) light = (0.25 + 0.45 * waking) * (outro ? 1 - smooth(0, 4, f.sectionAge) * 0.85 : 1);   // steady light, no strikes or brown-outs

    if (this.shot === 'corridor') {
      this.corridor(c.scene(), f, p, 0, light);
      // the watcher: holds its distance, a step closer each time the song turns a corner
      const dist = Math.max(1.6, 7.5 - f.sectionI * 1.1 - (outro ? smooth(0, 6, f.sectionAge) * 3.5 : 0));
      const scale = (1.24 * p.half[1] * H) / dist / 96, [fx, fy] = this.project(p, 0.12 * p.half[0], p.half[1], dist);
      const seen = waking >= 1 && (f.sectionI > 0 || outro) && hash(f.barI, 9, c.seed) < 0.55 + D * 0.4;
      const dim = clamp(light * Math.exp(-dist * 0.1) * 1.4, 0, 1);
      if (seen && sp.has('figure_a')) {
        const name = hash(Math.floor(f.barI / 2), 2) < 0.5 ? 'figure_c' : hash(f.barI, 2) < 0.5 ? 'figure_a' : 'figure_b', o = { s: scale, snap: false, tint: [dim, dim, dim] };
        if (name === 'figure_b' && sp.has('strider') && f.sectionI >= 2) {
          // later on it does not hold its distance: it walks at you for two bars, then is back where it started
          const near = Math.max(1.3, dist - (((f.bar % 2) + 2) % 2) * 0.5 * (1.2 + D * 2.2)), [sx, sy] = this.project(p, 0.12 * p.half[0], p.half[1], near), nd = clamp(light * Math.exp(-near * 0.1) * 1.4, 0, 1);
          sp.loop('strider', f.beat / 2, sx, sy, { s: (1.24 * p.half[1] * H) / near / 96, snap: false, tint: [nd, nd, nd] });
        }
        else if (name === 'figure_c' && sp.has('figure_c')) sp.loop('figure_c', f.beat / 2, fx, fy, o);
        else if (name === 'figure_a' && sp.has('breather')) sp.morph('breather', f.beat / 4, fx, fy, o);
        else sp.draw(name, fx, fy, o);
      }
      // chorus: it is not alone any more. Others come down the corridor behind it, in step, and never arrive
      if (p.ch > 0.3 && sp.has('strider') && waking >= 1) for (let k = 0; k < 3; k++) {
        const d = 2.2 + k * 1.5 - ((((f.bar + k * 0.5) % 2) + 2) % 2) * 0.45, side = (k % 2 ? -1 : 1) * (0.28 + k * 0.1);
        const [sx, sy] = this.project(p, side * p.half[0], p.half[1], d), nd = clamp(light * Math.exp(-d * 0.1) * 1.3, 0, 1) * p.ch;
        sp.loop('strider', f.beat / 2 + k * 0.33, sx, sy, { s: (1.24 * p.half[1] * H) / d / 96, snap: false, tint: [nd, nd, nd], flipX: k % 2 === 1 });
      }
      // pipes along the floor vent steam as they go by; a tube shorts out on the snare
      if (sp.has('steam')) for (let k = 0; k < 2; k++) {
        const d = 4.2 - ((p.z * 2 + k * 2.3 + 0.9) % 4.2); if (d < 0.45) continue;
        const side = k ? -1 : 1, [x, y] = this.project(p, side * p.half[0] * 0.8, p.half[1] * 0.98, d);
        sp.morph('steam', t * 1.1 + k * 0.5, x, y, { s: Math.min(3, 1.5 / d), snap: false, a: clamp(0.7 - d * 0.1) * (0.4 + light * 0.6) });
      }
      if (sp.has('spark') && f.snareAge < 0.32 && f.snare > 0.25 && waking >= 1 && hash(f.snareN, 6, c.seed) < 0.3 + D * 0.4) {
        const d = 1.2 + hash(f.snareN, 7) * 2.6, side = hash(f.snareN, 8) < 0.5 ? -1 : 1, [x, y] = this.project(p, side * p.half[0] * 0.7, -p.half[1] * 0.96, d);
        sp.once('spark', f.snareAge / 0.32, x, y, { ay: 0.2, s: Math.min(4, 2.6 / d), snap: false });
      }
      // an exit sign that is always the same distance away
      if (sp.has('exit_sign')) { const [ex, ey] = this.project(p, 0, -p.half[1] * 0.62, 5.2); sp.draw('exit_sign', ex, ey, { ay: 0.5, s: 1, a: f.hatN % 5 === 0 ? 0.3 : 1 }); glow(g, this.glowT, ex, ey, 16, K.green, 0.3 * light + (outro ? 0.25 : 0)); }
      // cameras pass on the walls, each turning to keep you in frame
      for (let k = 0; k < 2; k++) {
        const d = 3.4 - ((f.beat * (0.55 + D * 0.35) * 2 + k * 1.7) % 3.4); if (d < 0.5 || !sp.has('camera')) continue;
        const side = k ? 1 : -1, [x, y] = this.project(p, side * p.half[0] * 0.9, -p.half[1] * 0.72, d);
        // the head pans as it passes, so the lens stays on you
        sp.once('camera', 1 - (d - 0.5) / 2.9, x, y, { ay: 0.5, s: Math.min(2.5, 1.3 / d), snap: false, flipX: side > 0, tint: [dim + 0.3, dim + 0.3, dim + 0.3] });
        if (f.beatI % 2) g.rect(Math.round(x), Math.round(y), 2, 2, K.red, 1);
      }
      // rare: at the very end something presses against the screen
      if (this.rare && outro && sp.has('hand')) { const a = smooth(f.dur - 5, f.dur - 2.5, t); sp.draw('hand', W / 2 + 20, H * 0.72, { s: 2, a, tint: K.cold }); }
    } else if (this.shot === 'monitors') this.monitors(f, p, light);
    else this.fanroom(f, p, light);

    // ---- grade: colder and greener, then wrong ----
    const P = c.pal;
    post.palOut = P.map((col, i) => (i >= 7 && i <= 12 ? mixRgb(col, P[Math.min(16, 13 + Math.floor((i - 7) * 0.7))], p.green * 0.6) : col));
    post.zoom = 1 + f.kick * (0.02 + p.ch * 0.015) + p.breath * (D * 0.05 + p.ch * 0.03);
    // chorus: the whole place flushes red with the pulse (a slow swell, not a strobe; off entirely with reduced flashing)
    if (p.ch > 0.02 && !c.settings.reduceFlash) post.tint = [1, 0.42, 0.45, p.ch * f.pulse * 0.4];
    post.roll = this.shot === 'corridor' ? 0 : p.roll * 0.3;
    post.chroma = D * 1.2 + f.snare * D * 1.6;
    post.glitch = [D > 0.3 && f.snare > 0.55 ? 0.1 + D * 0.3 : (hash(Math.floor(t * 8), 5) < D * 0.12 ? 0.25 : 0), Math.floor(t * 12), 4 + Math.floor(hash(f.snareN, 2) * 10)];
    post.mirror = f.progress > 0.62 && f.section.level > 0.9 && !outro && Math.floor(f.barI / 2) % 2 === 1 ? 1 : 0;   // the corridor folds onto itself
    post.wobble = [D * 1.6 * p.breath, 46, t * 2.2, 0];
    post.dither = 0.08; post.hum = 1.6; post.fringe = 0.4 + D * 0.5;
    post.fade = Math.max(outro ? smooth(f.dur - 3.5, f.dur - 0.3, t) : 0, 0);
  }

  monitors(f, p, light) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, z = this.z.monitors, t = c.assets.tex.monitors, sp = c.sp;
    // render three other corridors into small targets, then cut back to the scene
    this.feed.forEach((fd, i) => this.corridor(fd, f, { ...p, bend: p.bend * (i - 1) * 1.5, twist: p.twist * (i + 1) }, 40 * (i + 1) + Math.floor(f.barI / 2) * 7, 0.9));
    g.bind(c.scene());
    const push = smooth(0, 1, f.sectionP);
    const [cx, cy] = frameIn(t.w, t.h, W, H, 192 + Math.sin(f.bar * 0.3) * 30, lerp(300, 240, push));
    g.sprite(t, cx, cy, W, H, 0, 0, W, H);
    const X = (x) => x - cx, Y = (y) => y - cy;
    z.screens.forEach(({ x, y, w, h }, i) => {
      const chan = Math.floor(hash(i, Math.floor(f.beat / 2), c.seed) * 5), dead = hash(i, 4, c.seed % 11) < 0.15;
      if (dead) return;
      if (i === this.watcherScreen % Math.max(1, z.screens.length) && sp.has('gasmask')) { g.rect(X(x), Y(y), w, h, K.moss, 1); sp.draw('gasmask', X(x + w / 2), Y(y + h), { s: Math.min(w, h) / 64, snap: false, tint: K.green }); }
      else if (chan < 3) { const fd = this.feed[chan]; g.sprite(fd, 0, 0, fd.w, fd.h, X(x), Y(y), w, h, { tint: mixRgb([1, 1, 1], K.green, 0.45), flipY: true }); }
      else if (chan === 3) { for (let k = 0; k < 14; k++) g.rect(X(x + hash(k, i, f.hatN) * (w - 3)), Y(y + hash(k, i + 9, f.hatN) * (h - 1)), 3, 1, K.ash, 0.8); }                    // snow
      else { const bar = (f.beat * 6 + i * 3) % h; g.rect(X(x), Y(y), w, h, K.steel3, 1); g.rect(X(x), Y(y + bar), w, 2, K.cold, 0.8); }                                              // rolling bar
      // scanline tear + screen glow
      if (hash(i, f.snareN) < 0.25 && f.snare > 0.3) g.rect(X(x), Y(y + hash(i, f.snareN, 2) * (h - 3)), w, 3, K.white, 0.7);
      glow(g, this.glowT, X(x + w / 2), Y(y + h / 2), Math.max(w, h) * 0.9, K.green, 0.07 + f.kick * 0.06);
    });
    g.rect(0, 0, W, H, K.ink, 0.35 - light * 0.2);
    if (sp.has('figure_b') && f.sectionP > 0.4) sp.draw('figure_b', X(40 + f.sectionP * 30), Y(z.floor_y), { tint: K.ink, solid: 0.9 });
  }

  fanroom(f, p, light) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, z = this.z.fanroom, t = c.assets.tex.fanroom, sp = c.sp;
    const [cx, cy] = frameIn(t.w, t.h, W, H, z.fan.x + Math.sin(f.bar * 0.4) * 24, lerp(z.fan.y + 110, z.floor_y - 190, tri(f.bar / 8)));
    const X = (x) => x - cx, Y = (y) => y - cy;
    // light pours through the fan from behind: draw it first, the room on top would hide it,
    // so the room goes down first and the shafts are added over it
    g.sprite(t, cx, cy, W, H, 0, 0, W, H);
    // a failing motor: runs, stalls on the snare, then lurches the other way
    const stall = f.snare > 0.5 ? 0.2 : 1, ang = this.fanDir * (f.beat * 0.9 * (0.6 + f.loud) + Math.sin(f.bar * 3.1) * p.D * 1.2) * stall + Math.floor(f.snareN / 4) * 0.7;
    const blades = 6, fx = X(z.fan.x), fy = Y(z.fan.y);
    glow(g, this.glowT, fx, fy, z.fan.r * 1.5, p.green > 0.4 ? K.green : K.cold, 0.25 * light + f.kick * 0.1);
    for (let i = 0; i < 3; i++) beam(g, this.coneT, fx, fy, ang + (i * TAU) / 3 + Math.PI * 0.1, 420, 130, p.green > 0.4 ? K.green : K.cold, 0.1 * light);
    if (sp.has('fan_blades')) { const fr = sp.frame('fan_blades'), sc = (z.fan.r * 2) / fr.w; g.sprite(c.assets.atlas.tex, fr.x, fr.y, fr.w, fr.h, fx - z.fan.r, fy - z.fan.r, fr.w * sc, fr.h * sc, { rot: ang, tint: [0.75, 0.75, 0.78] }); }
    // red beacon sweeping the walls
    const sweep = f.beat * 0.5 * TAU; beam(g, this.coneT, X(z.door.x + z.door.w / 2), Y(z.door.y - 10), sweep, 300, 90, K.red, 0.22);
    if (sp.has('beacon')) sp.loop('beacon', f.beat / 2, X(z.door.x + z.door.w / 2), Y(z.door.y - 4), {});
    // more of them every time we come back
    const n = Math.min(this.figures.length, 1 + Math.floor(f.progress * 4));
    for (let i = 0; i < n; i++) { const fg = this.figures[i]; if (!sp.has(fg.kind)) continue; const o = { tint: K.ink, solid: 0.8, flipX: i % 2 === 1 }; if (fg.kind === 'figure_c') sp.loop('figure_c', f.beat / 2 + Math.floor(fg.ph) / 4, X(fg.x), Y(z.floor_y), o); else if (fg.kind === 'figure_a' && sp.has('breather')) sp.morph('breather', f.beat / 4 + fg.ph, X(fg.x), Y(z.floor_y), o); else sp.draw(fg.kind, X(fg.x), Y(z.floor_y), o); }
    // leaking pipework either side of the door, and the fan motor arcing when it stalls
    if (sp.has('steam')) for (let i = 0; i < 2; i++) sp.morph('steam', f.t * 1.0 + i * 0.5, X(z.door.x + (i ? z.door.w + 34 : -34)), Y(z.floor_y - 4), { s: 2, a: 0.3 + f.bass * 0.3 });
    if (sp.has('spark') && f.snareAge < 0.3 && f.snare > 0.3) sp.once('spark', f.snareAge / 0.3, fx + Math.cos(f.snareN * 2.4) * z.fan.r * 0.2, fy + Math.sin(f.snareN * 2.4) * z.fan.r * 0.2, { ay: 0.5, s: 3 });
    // dust dragged toward the fan
    particles(30, 51, f.t, 2.4, (i, age, r1, r2) => { const a = r1 * TAU, rad = (1 - age) * 240; g.rect(Math.round(fx + Math.cos(a) * rad), Math.round(fy + Math.sin(a) * rad * 1.2), 1, 1, K.ash, age * 0.7); });
    g.rect(0, 0, W, H, K.ink, 0.5 - light * 0.3);
  }

  dispose() { const g = this.c.g; g.freeTexture(this.glowT); g.freeTexture(this.coneT); this.feed.forEach((t) => g.freeTarget(t)); }
}

export default { id: 'suffocate', palette: 'suffocate', zones: true, images: { wall: 'tex_wall.png', wall2: 'tex_wall2.png', floor: 'tex_floor.png', ceil: 'tex_ceil.png', fanroom: 'bg_fanroom.png', monitors: 'bg_monitors.png' }, repeat: ['wall', 'wall2', 'floor', 'ceil'], create: (ctx) => new Suffocate(ctx) };
