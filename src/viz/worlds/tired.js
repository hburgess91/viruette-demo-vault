// I'M NOT TIRED YET — a night drive along an empty coast road. Everything glides: strips of
// city scroll at different speeds, the sea carries their reflection, lamps pass on the bar
// line, and the sky slowly changes its mind about what colour it is.
import { clamp, lerp, smooth, hash, tri, TAU, glowTex, glow, mirrorStrip, reflectStrip, gradientTex, hueShift, frameIn, particles, mixRgb } from '../kit.js';

const PX_PER_BEAT = 22; // road speed: one lamp post per bar

class Tired {
  constructor(ctx) {
    this.c = ctx; const g = ctx.g, P = ctx.pal;
    this.K = { night: P[0], deep: P[1], indigo: P[2], blue: P[3], violet: P[5], lilac: P[6], lav: P[7], pale: P[8], white: P[9], teal: P[11], turq: P[12], mint: P[13], rose: P[14], pink: P[15], blush: P[16] };
    const K = this.K;
    this.glowT = glowTex(g, 64, 1.5);
    this.skyA = gradientTex(g, [[0, K.night], [0.35, K.indigo], [0.7, K.violet], [0.9, K.lilac], [1, K.rose]]);
    this.skyB = gradientTex(g, [[0, K.deep], [0.3, K.blue], [0.6, K.lilac], [0.85, K.pink], [1, K.blush]]);
    const r = ctx.rand;
    this.stars = Array.from({ length: 90 }, () => ({ x: r() * 216, y: r() ** 1.6, tw: r(), big: r() < 0.12 }));
    this.moonX = r() < 0.5 ? 50 + r() * 14 : 152 + r() * 14; this.planetX = 30 + r() * 50; this.planetFirst = r() < 0.5;
    this.drifters = Array.from({ length: 2 }, (_, i) => ({ y: 0.18 + r() * 0.3, phase: r() * 400, speed: 5 + r() * 5, section: 1 + Math.floor(r() * 6) + i * 2 }));
    this.rare = r() < 0.2 || /rare/.test(location.search);     // a second, enormous moon rises late in the song
    const mains = ctx.features.sections.filter((s) => s.kind !== 'outro');
    // the quietest stretch after the first third becomes the still "vista" shot
    const later = mains.filter((s) => s.t0 > ctx.features.dur * 0.3);
    this.breather = later.length ? later.reduce((a, b) => (b.level < a.level ? b : a)) : null;
    this.z = Object.assign({ moon: { x: 283, y: 100, r: 60 }, planet: [120, 30, 120, 90], sea: [200, 340, 184, 120], signs: [], road: [0, 480, 384, 208] }, (ctx.zones || {}).vista);
    const arr = (r) => (Array.isArray(r) ? r : [r.x, r.y, r.w, r.h]);       // zones may arrive as {x,y,w,h}
    for (const k of ['planet', 'sea', 'road']) this.z[k] = arr(this.z[k]); this.z.signs = this.z.signs.map(arr);
    this.whale = r() < 0.3 || /rare|whale/.test(location.search);   // something enormous swims over the city in the last big section
    this.lastBig = mains.filter((s) => s.level > 0.85).pop() || mains[mains.length - 1];
    this.shot = 'vista';
  }

  shotAt(f) {
    const forced = this.c.shotOverride(f, ['drive', 'vista']); if (forced) return forced;
    const s = f.section;
    if (s.kind === 'outro') return 'vista';
    if (s.i === 0 && f.barI < 2) return 'vista';                // establishing shot
    if (s === this.breather) return 'vista';
    return 'drive';
  }
  update(f) {
    const next = this.shotAt(f);
    if (next !== this.shot) { if (f.playing && this.prevT != null && Math.abs(f.t - this.prevT) < 0.3) this.c.cut(6, 0.9); this.shot = next; }
    this.prevT = f.t;
  }
  onSeek() { this.prevT = null; }

  draw(f) {
    const c = this.c, post = c.post, P = c.pal, feat = c.features;
    const mid = feat.avg('mid', f.t, 1.5), chorus = f.chorus;
    this.chorus = chorus; this.midSlow = mid;
    // soft psychedelic colour drift: the whole palette leans toward pink in the big sections
    const drift = Math.sin(f.bar * 0.39) * 5 - chorus * 7 + (mid - 0.6) * 6;      // a few degrees only: turquoise and pink must stay themselves
    post.palOut = P.map((col, i) => (i < 2 ? col : hueShift(col, drift, 1 + chorus * 0.22)));
    post.dither = 0.085; post.hum = 0.6; post.fringe = 0.3 + chorus * 0.3;
    post.wobble = [0.5 + f.bass * 0.5, 90, f.t * 0.8, 0];
    if (this.shot === 'drive') this.drive(f); else this.vista(f);
    if (f.section.kind === 'outro') post.fade = smooth(f.dur - 5, f.dur - 0.3, f.t) * 0.96;
    if (f.t < 1.2) post.fade = Math.max(post.fade, 1 - f.t / 1.2);
  }

  sky(f, horizon) {
    const c = this.c, g = c.g, { W } = c, K = this.K, ch = this.chorus;
    g.sprite(this.skyA, 0, 0, 1, this.skyA.h, 0, 0, W, horizon + 6);
    if (ch > 0.01) g.sprite(this.skyB, 0, 0, 1, this.skyB.h, 0, 0, W, horizon + 6, { a: ch });
    // stars: twinkle on the hats, thin out near the horizon glow
    for (const s of this.stars) {
      const y = s.y * horizon * 0.85, tw = 0.35 + 0.65 * tri(f.t * (0.2 + s.tw * 0.5) + s.tw * 9) + f.hat * 0.5;
      const x = (((s.x - (f.beat + f.chorusBeats * 5) * 0.25 * (0.5 + s.tw)) % 216) + 216) % 216;
      g.rect(Math.round(x), Math.round(y), 1 + Math.round(ch * (2 + s.tw * 7)), 1, s.big ? K.white : K.pale, clamp(tw) * (1 - s.y * 0.6));   // in the choruses the sky streaks past
      if (s.big && f.hat > 0.5) { g.rect(Math.round(x) - 1, Math.round(y), 3, 1, K.pale, 0.5); g.rect(Math.round(x), Math.round(y) - 1, 1, 3, K.pale, 0.5); }
    }
    // aurora ribbons breathe with the synth pads in the big sections
    if (ch > 0.05) for (let b = 0; b < 3; b++) for (let x = 0; x < W; x += 4) {
      const y = horizon * (0.25 + b * 0.1) + Math.sin(x * 0.03 + f.t * 0.5 + b * 2) * 14 + Math.sin(x * 0.011 - f.t * 0.3) * 20;
      g.rect(x, Math.round(y), 4, 10 + this.midSlow * 26, b === 1 ? K.rose : K.turq, ch * (0.05 + 0.12 * f.mid), 1);
    }
  }
  heavens(f, horizon, cx) {
    const c = this.c, g = c.g, K = this.K, sp = c.sp;
    const my = horizon * 0.3 - Math.sin(f.progress * Math.PI) * 30;      // the moon arcs over the song
    glow(g, this.glowT, cx, my, 70 + f.bass * 14, K.lilac, 0.22 + f.bass * 0.14);
    sp.draw('moon', cx, my, { ay: 0.5 });
    if (this.rare && f.progress > 0.62) sp.draw('moon', 60, horizon + 60 - smooth(0.62, 0.9, f.progress) * 150, { ay: 0.5, s: 2, tint: K.blush });
    const px = cx > 108 ? 38 : 178, py = horizon * 0.13 + Math.sin(f.bar * 0.2) * 3;      // always across the sky from the moon
    sp.draw('planet', px, py, { ay: 0.5 });
    glow(g, this.glowT, px, py, 44, K.turq, 0.08 + this.chorus * 0.14 + f.snare * 0.06);
    // clouds slide one way, slowly
    for (let i = 0; i < 3; i++) { const x = ((i * 130 - f.beat * (1.2 + i * 0.5) + c.seed % 200) % 420 + 420) % 420 - 130; sp.draw(i % 2 ? 'cloud_a' : 'cloud_b', x, horizon * (0.42 + i * 0.13), { ax: 0, ay: 0.5, a: 0.8 }); }
    // comets answer the big hits
    if (f.impact > 0.25 || (this.chorus > 0.5 && f.beatInBar === 0 && f.barI % 2 === 0)) {
      const age = f.impact > 0.25 ? f.impactAge : f.beatPhase * f.beatDur, k = age / 1.1;
      if (k < 1) sp.draw('comet', 216 - k * 260, horizon * 0.1 + k * 70, { ax: 0, ay: 0.5, a: 1 - k });
    }
    // dream figures drifting across the sky
    for (const d of this.drifters) {
      if (f.sectionI !== d.section % Math.max(1, f.sectionCount)) continue;
      const x = ((f.t * d.speed + d.phase) % 340) - 100, y = horizon * d.y + Math.sin(f.t * 0.6 + d.phase) * 6;
      sp.morph('drifter', f.beat / 4 + d.phase, x, y, { ay: 0.5, a: 0.55 + f.mid * 0.3, tint: K.pale });
    }
    this.birds(f, horizon);
    // rare: a whale crosses the sky, slowly, right over the skyline
    if (this.whale && sp.has('whale') && f.section === this.lastBig) {
      const p = f.sectionP, x = 216 + 110 - p * (216 + 300), y = horizon * 0.25 + Math.sin(f.bar * 0.4) * 6;
      glow(g, this.glowT, x, y, 70, K.turq, 0.12 + f.bass * 0.1);
      sp.morph('whale', f.beat / 8, x, y, { ay: 0.5, a: 0.92 });
    }
  }

  /** Choruses: a shell goes up over the skyline on every bar line (every half bar in the last chorus) and falls as embers. */
  fireworks(f, horizon) {
    const c = this.c, g = c.g, K = this.K, ch = this.chorus; if (ch < 0.05) return;
    const per = f.finale > 0.5 ? 2 : 4, cols = [K.pink, K.turq, K.white, K.rose, K.mint];
    for (let back = 0; back < 2; back++) {
      const n = Math.floor(f.beat / per) - back, age = (f.beat - n * per) * f.beatDur, life = 1.7; if (age > life || n < 0) continue;
      const cx = 24 + hash(n, c.seed, 3) * 168, cy = 34 + hash(n, 9) * 84, col = cols[Math.floor(hash(n, 5) * cols.length)];
      const R = (28 + hash(n, 7) * 22) * (1 - Math.exp(-age * 4.2)), fade = clamp(1 - age / life), rays = 26;
      if (age < 0.3) glow(g, this.glowT, cx, cy, 60, K.white, (1 - age / 0.3) * 0.5 * ch);
      glow(g, this.glowT, cx, cy, R * 2, col, fade * 0.34 * ch);
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + hash(n, i) * 0.3, rr = R * (0.6 + hash(i, n, 2) * 0.4), droop = age * age * 10;
        // each ember drags a short tail back towards the burst
        for (let q = 0; q < 4; q++) {
          const kq = 1 - q * 0.14, x = cx + Math.cos(a) * rr * kq, y = cy + Math.sin(a) * rr * kq * 0.92 + droop * kq;
          const big = q < 2 && age < 1.1 ? 2 : 1;
          g.rect(Math.round(x), Math.round(y), big, big, q === 0 && i % 3 === 0 ? K.white : col, clamp(fade * 1.7) * ch * (1 - q * 0.22) * (0.65 + 0.35 * tri(age * 7 + i * 0.37)));
        }
      }
    }
  }

  /** A few gulls cross on their own schedule, flapping in time. */
  birds(f, horizon, X = (x) => x, Y = (y) => y) {
    const c = this.c, sp = c.sp; if (!sp.has('gull')) return;
    const cyc = Math.floor(f.bar / 4), pp = ((f.bar / 4) % 1 + 1) % 1;
    if (hash(c.seed, cyc, 31) > 0.55) return;
    const dir = hash(cyc, 2, c.seed) < 0.5 ? 1 : -1, n = 3 + Math.floor(hash(cyc, 8) * 3), y0 = horizon * (0.22 + hash(cyc, 5) * 0.3);
    for (let i = 0; i < n; i++) {
      const lead = pp * (216 + 160) - 70 - i * 15, x = dir > 0 ? lead : 216 - lead;
      const y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 8 + Math.sin(f.beat * 0.7 + i * 1.3) * 3;
      sp.loop('gull', f.beat + i * 0.23, X(x), Y(y), { ay: 0.5, flipX: dir < 0, a: 0.9 });
    }
  }

  drive(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, T = c.assets.tex, sp = c.sp;
    const horizon = Math.round(H * 0.56), water0 = horizon + 18, road = H - 84;
    const ch = this.chorus, barD = f.bar + f.chorusBeats / 4;       // the road runs at double speed through the choruses
    const dist = barD * 4 * PX_PER_BEAT;
    this.sky(f, horizon); this.heavens(f, horizon, this.moonX);
    // city, far to near
    const cityY = water0 - T.city.h + 2, farY = cityY - 42;          // the far skyline shows through the gaps between rooftops
    mirrorStrip(g, T.far, dist * 0.12, farY, W, { tint: mixRgb([1, 1, 1], K.lav, 0.25) });
    this.fireworks(f, horizon);                                   // behind the near rooftops, over the far towers
    mirrorStrip(g, T.city, dist * 0.34, cityY, W);
    // window lights and signs breathe: a soft pulse laid over the city on the snare
    g.rect(0, cityY + 40, W, T.city.h - 40, K.pink, f.snare * (0.07 + ch * 0.08) + ch * (0.03 + f.pulse * 0.07), 1);
    // the sea: flat colour, then the city upside down, then glitter
    g.rect(0, water0, W, road - water0 + 20, K.deep, 1);
    const amp = 1 + this.midSlow * 3 + f.mid * 2.5, phase = f.t * 1.7;
    reflectStrip(g, T.far, dist * 0.12, water0, road - water0, 1.6, phase * 0.7, amp * 0.6, { a: 0.35, tint: K.lilac });
    reflectStrip(g, T.city, dist * 0.34, water0, road - water0, 2.2, phase, amp, { a: 0.6 });
    particles(40 + Math.round(f.treble * 40), 3, f.t, 1.2, (i, age, r1, r2, r3) => {
      const spread = 20 + r2 * 60, y = water0 + 4 + r2 * (road - water0 - 6), x = this.moonX + (r1 - 0.5) * spread * 2;
      g.rect(Math.round(x), Math.round(y), 2 + Math.floor(r3 * 5), 1, r3 < 0.4 ? K.white : K.lav, tri(age) * (0.3 + f.hat * 0.6), 1);
    });
    // road: rider behind the rail, lamps in front, everything locked to the bar
    g.rect(0, road + 30, W, H - road, K.night, 1);
    const bob = Math.round(Math.sin(f.beat * Math.PI) * 1.2);
    // lane markings slide under the wheels; the headlamp throws a pool ahead of the bike
    const rx = 78 + Math.sin(f.bar * 0.8) * 10;
    for (let x = -(((dist * 0.92) % 46) + 46) % 46; x < W; x += 46) g.rect(Math.round(x), road + 46, 16, 1, K.lav, 0.3);
    glow(g, this.glowT, rx + 58, road + 36, 30 + ch * 14, K.pale, 0.12 + f.kick * 0.06 + ch * 0.1);
    // choruses: the bike leaves a ribbon of neon hanging in the air behind it
    if (ch > 0.02) for (let i = 0; i < 18; i++) {
      const k = 1 - i / 18, x = Math.round(rx - 14 - i * 6), y = road + 9 + bob + Math.round(Math.sin(f.beat * Math.PI / 2 - i * 0.5) * (i * 0.3));
      g.rect(x, y, 6, 3, K.pink, ch * k); g.rect(x, y + 1, 6, 1, i < 6 ? K.white : K.blush, ch * k * k); g.rect(x, y + 4, 6, 1, K.turq, ch * k * 0.8);
    }
    if (ch > 0.02) glow(g, this.glowT, rx - 16, road + 10 + bob, 16, K.pink, ch * (0.3 + f.pulse * 0.2));
    sp.loop('rider', f.beat / 2, rx, road + 40 + bob, {});
    mirrorStrip(g, T.rail, dist * 1.0, H - T.rail.h, W);
    // one lamp per bar crosses the centre of the screen exactly on the downbeat
    const spacing = PX_PER_BEAT * 4 * 2.2, off = ((barD % 1) * spacing);
    for (let k = -1; k <= 1; k++) {
      const lx = Math.round(W / 2 - off + k * spacing);
      if (lx < -40 || lx > W + 40) continue;
      sp.draw('lamp', lx, H - 8, {});
      const near = 1 - clamp(Math.abs(lx - 78) / 90);
      glow(g, this.glowT, lx, H - 122, 34 + f.kick * 8, K.turq, 0.34 + f.kick * 0.2);
      glow(g, this.glowT, 78, road + 26, 46, K.mint, near * 0.3);
    }
    // palms and signs on a seeded rhythm between the lamps
    for (let k = -1; k <= 2; k++) {
      const idx = Math.floor(barD / 2) + k, hsh = hash(c.seed, idx, 4), x = Math.round(W / 2 + ((idx * 2 - barD) * spacing) * 0.7 + 60);
      if (x < -70 || x > W + 70) continue;
      if (hsh < 0.5) { if (sp.has('palmsway')) sp.loop('palmsway', f.beat / 4 + hsh * 7, x, H - 30, {}); else sp.draw('palm', x, H - 30, {}); }
      else { const n = ['sign_a', 'sign_b', 'sign_c'][Math.floor(hsh * 6) % 3]; const dead = hash(idx, f.hatN) < 0.12; sp.draw(n, x, H - 60, { tint: dead ? K.blue : [1, 1, 1] }); if (!dead) glow(g, this.glowT, x, H - 96, 30, K.pink, 0.16 + f.snare * 0.2); }
    }
    c.post.zoom = 1 + f.kick * (0.008 + ch * 0.014);
  }

  vista(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.K, z = this.z, t = c.assets.tex.vista;
    // one slow move down from the sky to the road across the shot
    const p = f.section.kind === 'outro' ? 1 - f.sectionP : (f.sectionI === 0 ? f.bar / 2 : f.sectionP);
    const [cx, cy] = frameIn(t.w, t.h, W, H, 200 + Math.sin(f.bar * 0.25) * 30, lerp(230, 470, smooth(0, 1, p)));
    g.sprite(t, cx, cy, W, H, 0, 0, W, H);
    const X = (x) => x - cx, Y = (y) => y - cy;
    glow(g, this.glowT, X(z.moon.x), Y(z.moon.y), z.moon.r * 1.5 + f.bass * 16, K.pale, 0.16 + f.bass * 0.16);
    const [sx, sy, sw, sh] = z.sea;
    particles(46, 8, f.t, 1.5, (i, age, r1, r2, r3) => { g.rect(Math.round(X(sx + r1 * sw)), Math.round(Y(sy + r2 * sh)), 2 + Math.floor(r3 * 6), 1, r3 < 0.35 ? K.white : K.blush, tri(age) * (0.25 + f.treble * 0.55), 1); });
    for (const [x, y, w, h] of z.signs) { const i = x + y; if (hash(i, f.hatN) < 0.1) g.rect(X(x), Y(y), w, h, K.deep, 0.7); else glow(g, this.glowT, X(x + w / 2), Y(y + h / 2), Math.max(w, h), i % 2 ? K.turq : K.pink, 0.12 + f.snare * 0.2); }
    for (const s of this.stars) if (s.big) g.rect(Math.round(X(s.x * 1.7)), Math.round(Y(s.y * 180)), 1, 1, K.white, clamp(tri(f.t * 0.4 + s.tw * 7) + f.hat));
    if (f.impact > 0.3 && f.impactAge < 1.1) c.sp.draw('comet', X(380 - f.impactAge * 240), Y(30 + f.impactAge * 60), { ax: 0, ay: 0.5, a: 1 - f.impactAge / 1.1 });
    this.birds(f, 300, (x) => X(x + 90), Y);
  }

  dispose() { const g = this.c.g; g.freeTexture(this.glowT); g.freeTexture(this.skyA); g.freeTexture(this.skyB); }
}

export default { id: 'tired', palette: 'tired', zones: true, images: { vista: 'bg_vista.png', far: 'strip_far.png', city: 'strip_city.png', rail: 'strip_rail.png' }, create: (ctx) => new Tired(ctx) };
