// I SWAM BACKWARDS — one very tall column of water. The song sinks slowly from a drowned
// suburb through a sunken cathedral to the abyss, rests on the bottom in its quietest
// passage, then rises all the way to the light. Everything that should fall rises, and the
// swimmer's stroke runs in reverse.
import { clamp, lerp, smooth, hash, tri, TAU, glowTex, coneTex, glow, beam, particles, mixRgb } from '../kit.js';

const BG_H = 688, BG_W = 384, COLUMN = BG_H * 3;
const DEBRIS = ['chair', 'clock', 'streetsign', 'birdcage', 'door', 'tv', 'bicycle', 'piano'];

class Swam {
  constructor(ctx) {
    this.c = ctx; const g = ctx.g, P = ctx.pal;
    this.K = { abyss: P[0], navy: P[1], deep: P[2], teal2: P[3], teal: P[4], sea: P[5], foam: P[6], mint: P[7], pale: P[8], blue2: P[9], blue: P[10], wash: P[11], mist: P[12], plum2: P[13], plum: P[14], mauve: P[15], lilac: P[16], lumen: P[17] };
    this.glowT = glowTex(g, 64, 1.5); this.coneT = coneTex(g, 64, 128);
    const F = ctx.features, r = ctx.rand, z = ctx.zones || {};
    this.glows = [z.shallows, z.cathedral, z.abyss].flatMap((zz, i) => ((zz && zz.glows) || []).map((p) => ({ x: p.x, y: p.y + i * BG_H, r: p.r || 10, ph: r() * 9 })));
    const mains = F.sections.filter((s) => s.kind !== 'outro');
    // the floor of the dive: the quietest stretch in the back half of the song
    const late = mains.filter((s) => s.t0 > F.dur * 0.45 && s.t1 < F.dur * 0.95);
    const bottom = late.length ? late.reduce((a, b) => (b.level < a.level ? b : a)) : null;
    this.tDown = bottom ? bottom.t0 : F.dur * 0.62; this.tUp = bottom ? bottom.t1 : F.dur * 0.7;
    const after = mains.filter((s) => s.t0 >= this.tUp);
    this.tSurface = after.length ? Math.min(F.dur - 8, after[0].t0 + (after[0].t1 - after[0].t0) * 0.85) : F.dur * 0.92;
    // seeded population of the column
    this.jellies = Array.from({ length: 14 }, (_, i) => ({ x: 20 + r() * 344, y: 200 + r() * (COLUMN - 300), kind: r() < 0.45 ? 'jelly_a' : 'jelly_b', ph: r() * 8, drift: 4 + r() * 9, odd: i % 2 }));
    this.debris = Array.from({ length: 11 }, (_, i) => ({ x: 20 + r() * 344, y: 250 + r() * (COLUMN - 500), kind: DEBRIS[Math.floor(r() * DEBRIS.length)], spin: (r() - 0.5) * 0.5, ph: r() * 9, rise: 2 + r() * 5 }));
    this.kelp = Array.from({ length: 7 }, () => ({ x: r() * BG_W, y: BG_H - 60 - r() * 40, ph: r() * 5 }));
    this.sleepers = Array.from({ length: 3 }, () => ({ x: 60 + r() * 260, y: BG_H + 120 + r() * 380, ph: r() * 9 }));
    this.anglers = Array.from({ length: 2 }, () => ({ x: 60 + r() * 260, y: BG_H * 2 + 150 + r() * 380, ph: r() * 9 }));
    this.levi = r() < 0.3 || /rare/.test(location.search);     // something very large passes in the deep
    this.leviSide = r() < 0.5 ? 1 : -1;
    this.panPh = r() * TAU;
    this.mantas = Array.from({ length: 2 }, (_, i) => ({ y: BG_H * (0.8 + i * 0.9) + r() * 300, ph: r() * 900, dir: r() < 0.5 ? 1 : -1, speed: 11 + r() * 6 }));
    this.vents = Array.from({ length: 4 }, () => ({ x: 30 + r() * 324, y: 300 + r() * (COLUMN - 700), ph: r() * 9 }));
  }
  update() {}

  /** Camera top edge in column pixels at time t. */
  depthAt(t, H) {
    const max = COLUMN - H, F = this.c.features;
    if (t <= this.tDown) return max * smooth(0, 1, t / this.tDown) ** 0.9;
    if (t <= this.tUp) return max;
    if (t <= this.tSurface) return max * (1 - smooth(0, 1, (t - this.tUp) / (this.tSurface - this.tUp)));
    return 0;
  }

  draw(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, post = c.post, sp = c.sp, T = c.assets.tex, F = c.features;
    const t = f.t, lvl = f.section.level, slow = F.avg('rms', t, 0.4), midSlow = F.avg('mid', t, 1.2);
    const camY = Math.round(this.depthAt(t, H)), camX = Math.round((BG_W - W) / 2 + Math.sin(f.bar * 0.13 + this.panPh) * (BG_W - W) / 2 * 0.9);
    const depth = camY / (COLUMN - H);                           // 0 at the surface, 1 on the bottom
    const rising = t > this.tUp && t < this.tSurface, surfaced = t >= this.tSurface;
    const bloom = f.chorus;                                        // choruses: the water lights up
    const X = (x) => x - camX, Y = (y) => y - camY;

    // ---- water column ----
    for (let i = 0; i < 3; i++) { const y = i * BG_H - camY; if (y > H || y + BG_H < 0) continue; g.image([T.shallows, T.cathedral, T.abyss][i], -camX, y); }
    // ---- zone glows: windows and growths pulse with the low end ----
    for (const gl of this.glows) { const y = Y(gl.y); if (y < -40 || y > H + 40) continue; glow(g, this.glowT, X(gl.x), y, gl.r * (1.6 + f.bass * 0.9), depth > 0.6 ? K.mint : K.wash, 0.14 + 0.3 * tri(t * 0.15 + gl.ph) * (0.5 + bloom) + f.kick * 0.12); }
    // ---- kelp, sleepers, debris, anglers ----
    for (const k of this.kelp) sp.morph('kelp', t * 0.3 + k.ph, X(k.x), Y(k.y), {});
    for (const s of this.sleepers) sp.morph('sleeper', t * 0.16 + s.ph, X(s.x + Math.sin(t * 0.1 + s.ph) * 20), Y(s.y + Math.sin(t * 0.23 + s.ph) * 10), { ay: 0.5 });
    for (const d of this.debris) {
      // sunk things drift upward: gravity runs backwards here
      const y = ((d.y - t * d.rise - camY + 200) % (COLUMN * 0.6) + COLUMN * 0.6) % (COLUMN * 0.6) - 100;
      if (y < -90 || y > H + 90 || !sp.has(d.kind)) continue;
      sp.draw(d.kind, X(d.x + Math.sin(t * 0.2 + d.ph) * 14), y, { ay: 0.5, rot: Math.sin(t * d.spin + d.ph) * 0.5 + t * d.spin * 0.3, snap: false, tint: [0.8, 0.86, 0.9] });
    }
    for (const a of this.anglers) { const x = X(a.x + Math.sin(t * 0.17 + a.ph) * 50), y = Y(a.y + Math.sin(t * 0.3 + a.ph) * 14); if (y < -60 || y > H + 60) continue; const fl = Math.cos(t * 0.17 + a.ph) > 0; sp.morph('angler', t * 0.55 + a.ph, x, y, { ay: 0.5, flipX: fl }); glow(g, this.glowT, x + (fl ? 20 : -20), y - 12, 10 + f.hat * 14, K.lumen, 0.5 + f.hat * 0.5); }
    // rare: the leviathan crosses the abyss, eclipsing everything
    if (this.levi && depth > 0.72 && sp.has('leviathan')) { const p = (t - this.tDown + 12) / 34; if (p > 0 && p < 1) sp.draw('leviathan', this.leviSide > 0 ? -280 + p * 800 : W + 280 - p * 800, H * 0.42 + Math.sin(p * 6) * 20, { ay: 0.5, s: 1.5, flipX: this.leviSide < 0, snap: false }); }

    // manta rays cross the middle depths on long, slow wingbeats
    if (sp.has('manta')) for (const m of this.mantas) {
      const y = Y(m.y + Math.sin(t * 0.12 + m.ph) * 40); if (y < -70 || y > H + 70) continue;
      const span = BG_W + 320, k = ((t * m.speed + m.ph) % span + span) % span, x = m.dir < 0 ? BG_W + 160 - k : -160 + k;   // the art faces left
      sp.morph('manta', t * 0.4 + m.ph, X(x), y, { ay: 0.5, flipX: m.dir > 0, tint: [0.86, 0.9, 0.94] });
    }
    // bubble chains: here they sink
    if (sp.has('bubble_a')) for (const v of this.vents) particles(7, 61 + Math.floor(v.ph * 10), t, 5, (i, age, r1, r2) => {
      const y = Y(v.y + age * 230); if (y < -10 || y > H + 10) return;
      sp.draw(['bubble_a', 'bubble_b', 'bubble_c', 'bubble_d'][Math.floor(r2 * 3.99)], X(v.x + Math.sin(age * 11 + i + v.ph) * 5 + (r1 - 0.5) * 10), y, { ay: 0.5, a: 0.75 * (1 - age * age) });
    });
    // ---- jellyfish: pulse on the beat (half of them on the off-beat), glow with the song's level ----
    for (const j of this.jellies) {
      const y = ((j.y - t * j.drift * 0.4 - camY + 300) % (COLUMN + 200) + COLUMN + 200) % (COLUMN + 200) - 150;
      if (y < -80 || y > H + 80) continue;
      const x = X(j.x + Math.sin(t * 0.21 + j.ph) * 18), n = sp.count(j.kind);
      glow(g, this.glowT, x, y - 26, 24 + slow * 16 + bloom * 14, j.kind === 'jelly_a' ? K.foam : K.mauve, 0.18 + slow * 0.22 + bloom * 0.25 + f.kick * 0.1);
      sp.morph(j.kind, (f.beat + f.chorusBeats) / 2 + (j.odd ? 0.5 : 0), x, y, {});          // twice as fast in the choruses: one pulse a beat
    }
    // bloom: bioluminescent motes swarm in the loud passages
    if (bloom > 0.05) particles(Math.round(90 * bloom), 21, t, 3.5, (i, age, r1, r2, r3) => { const x = r1 * W + Math.sin(t * 0.7 + i) * 12, y = r2 * H + Math.cos(t * 0.5 + i * 2) * 10; glow(g, this.glowT, x, y, 3 + r3 * 4, r3 < 0.5 ? K.mint : K.lilac, tri(age) * bloom * (0.3 + f.treble * 0.5)); });

    // ---- the swimmer: stroke reversed, drifting backwards, pushed by each kick ----
    {
      const n = sp.count('swimmer'), x = W * 0.56 - Math.sin(f.bar * 0.22) * 34 - f.kick * 5, y = H * 0.52 + Math.sin(f.bar * 0.5) * 22;
      const visible = surfaced ? 1 - smooth(this.tSurface, this.tSurface + 10, t) * 0.0 : 1;
      sp.morph('swimmer', -f.beat / 4, x, y, { ay: 0.5 });
      // bubbles sink from the swimmer instead of rising
      particles(11, 31, t, 2.6, (i, age, r1, r2) => { const bx = Math.round(x + 30 + (r1 - 0.5) * 14 + Math.sin(age * 9 + i) * 3), by = Math.round(y - 6 + age * 90); if (sp.has('bubble_a')) sp.draw(['bubble_a', 'bubble_b', 'bubble_a', 'bubble_c'][i % 4], bx, by, { ay: 0.5, a: (1 - age) * 0.85 }); else g.rect(bx, by, 1 + (i % 2), 1 + (i % 2), K.pale, (1 - age) * 0.7); });
    }
    // choruses: every bar a ring of light leaves the swimmer and widens through the water (every half bar in the last one)
    const swX = W * 0.56 - Math.sin(f.bar * 0.22) * 34 - f.kick * 5, swY = H * 0.52 + Math.sin(f.bar * 0.5) * 22;
    if (bloom > 0.02) {
      const per = f.finale > 0.5 ? 0.5 : 1;
      for (let back = 0; back < 2; back++) {
        const k = (((f.bar / per) % 1) + 1) % 1 * 0.5 + back * 0.5, rad = 14 + k * 190, n = 34;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + back * 0.09 + Math.sin(t * 0.3 + i) * 0.03;
          glow(g, this.glowT, swX + Math.cos(a) * rad, swY + Math.sin(a) * rad * 0.8, 2.5 + (1 - k) * 3, i % 3 ? K.mint : K.lilac, bloom * (1 - k) ** 1.5 * 0.7);
        }
      }
    }
    // the moment a chorus lands, a sheet of light travels up through the whole frame
    if (f.drop > 0.02 && f.dropAge < 2.2) {
      const k = f.dropAge / 2.2, y = H * (1.1 - k * 1.3);
      g.sprite(this.glowT, 0, 0, this.glowT.w, this.glowT.h, -W * 0.4, y - 60, W * 1.8, 120, { tint: K.lumen, a: 0.5 * (1 - k) * Math.min(1, f.drop * 3 + 0.4), add: 1 });
    }
    // fish: a loose school swimming tail-first; in the choruses they wheel around the swimmer
    for (let i = 0; i < 18; i++) { const ph = hash(c.seed, i) * TAU, px = ((t * (9 + hash(i, 4) * 8) + hash(i, 2) * 400) % (W + 60)) - 30, py = H * (0.2 + hash(i, 3) * 0.6) + Math.sin(t * 0.8 + ph) * 12;
      const va = ph - (f.beat + f.chorusBeats) * 0.2, vr = 46 + hash(i, 5) * 54, vx = swX + Math.cos(va) * vr, vy = swY + Math.sin(va) * vr * 0.7, kk = bloom * bloom * (3 - 2 * bloom);
      sp.loop('fish', t * 2.6 + i * 0.37, px + (vx - px) * kk, py + (vy - py) * kk, { ay: 0.5, flipX: kk > 0.5 ? Math.sin(va) < 0 : true, tint: depth > 0.6 && kk < 0.5 ? K.teal : K.wash }); }

    // ---- marine snow rises; two depths of it ----
    particles(60 + Math.round(f.treble * 50), 41, t, 7, (i, age, r1, r2, r3) => { const near = i % 3 === 0; const x = (r1 * W + Math.sin(age * 5 + i) * 6 - camX * (near ? 0.5 : 0.2) + 400) % W, y = H * (1.1 - age * 1.25) + (r2 - 0.5) * H; g.rect(Math.round(x), Math.round(((y % H) + H) % H), near ? 2 : 1, near ? 2 : 1, near ? K.mist : K.wash, (0.25 + r3 * 0.4) * (near ? 0.7 : 0.5)); });
    // ---- light from above: strong in the shallows, gone in the abyss, returning on the way up ----
    const light = Math.max(clamp(1 - depth * 1.5) * (0.6 + slow * 0.6), bloom * 0.75);      // in the choruses the light finds its way down, however deep
    if (light > 0.01) for (let i = 0; i < 5; i++) { const bx = W * (i + 0.5) / 5 + Math.sin(t * 0.13 + i * 1.7) * 40, a = Math.sin(t * 0.09 + i * 2.1) * 0.22 + 0.12; beam(g, this.coneT, bx, -30 - camY * 0.25, a, H * 1.25, 90 + midSlow * 60, bloom > 0.5 && i % 2 ? K.lilac : i % 2 ? K.mist : K.foam, light * (0.1 + 0.08 * tri(t * 0.11 + i * 0.37) + f.mid * 0.06 + bloom * f.pulse * 0.05)); }

    // ---- grade ----
    const P = c.pal;
    // deeper = darker and more purple; choruses lean seafoam; the surface washes out to white
    const wash = surfaced ? smooth(this.tSurface, this.tSurface + 6, t) * (1 - smooth(f.dur - 14, f.dur - 2, t)) : rising ? smooth(0.55, 1, 1 - depth) * 0.25 : 0;
    post.palOut = P.map((col, i) => { let o = mixRgb(col, [col[0] * 0.72 + 0.03, col[1] * 0.66, col[2] * 0.86 + 0.03], depth * 0.7 * (1 - bloom * 0.6)); if (bloom > 0) o = mixRgb(o, [o[0] * 0.9, Math.min(1, o[1] * 1.12 + 0.02), o[2] * 1.02], bloom); return wash > 0 ? mixRgb(o, K.pale, wash * (0.35 + 0.65 * (i / P.length))) : o; });
    post.wobble = [1.2 + midSlow * 2.4 + f.bass * 0.8, 70, (rising ? -1 : 1) * t * 1.1, 0.6 + slow * 0.8];
    post.dither = 0.1; post.hum = 0.5; post.fringe = 0.3 + depth * 0.4 + bloom * 0.3;
    post.zoom = 1 + f.kick * 0.006 + bloom * (0.03 + 0.02 * Math.sin(f.bar * Math.PI / 2));     // the camera drifts in close for the choruses
    post.fade = Math.max(smooth(f.dur - 6, f.dur - 0.4, t), t < 2 ? 1 - t / 2 : 0);
  }

  dispose() { this.c.g.freeTexture(this.glowT); this.c.g.freeTexture(this.coneT); }
}

export default { id: 'swam', palette: 'swam', zones: true, images: { shallows: 'bg_shallows.png', cathedral: 'bg_cathedral.png', abyss: 'bg_abyss.png' }, create: (ctx) => new Swam(ctx) };
