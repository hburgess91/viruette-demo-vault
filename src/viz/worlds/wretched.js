// WRETCHED F — a nocturnal Cold War city in three locations: the street outside the club,
// the dance floor, and the machine hall underneath. Motion is angular and mechanical, but it
// flows: every loop is locked to the beat grid and eased between its accents.
import { clamp, lerp, smooth, hash, step, tri, glide, TAU, glowTex, coneTex, glow, beam, frameIn, particles, mixPal } from '../kit.js';

const BG = { w: 384, h: 688 };
// order of locations across the song's main sections (intro and outro are always the street)
const ORDER = ['street', 'machine', 'street/club', 'club', 'machine', 'club/street', 'club'];
const CUTS = { street: 7, club: 7, machine: 6 };      // soft, irregular dissolves: nothing with a ruled edge
// patrons: [beats per cycle, first frame of the action, beats the action takes]. Before the action they idle on the opening frames.
const CYCLE = { patron_drink_a: [16, 6, 4], patron_drink_b: [16, 6, 4], patron_smoke_a: [16, 6, 4], patron_smoke_b: [8, 0, 8], patron_talk_a: [4, 0, 4], patron_talk_b: [8, 0, 8], patron_lean: [16, 0, 8] };

class Wretched {
  constructor(ctx) {
    this.c = ctx; const g = ctx.g, P = ctx.pal;
    this.glowT = glowTex(g, 64, 1.7); this.coneT = coneTex(g, 64, 128);
    this.col = { ink: P[0], wine: P[3], crimson: P[6], rust: P[7], orange: P[8], amber: P[9], sick: P[10], pale: P[11], bone: P[12], grey: P[15] };
    const z = ctx.zones || {};
    this.z = {
      street: Object.assign({ neon: [78, 448, 76, 50], lamps: [[240, 400], [300, 436], [360, 384]], tower: [100, 0, 132, 380], skyline_lights: [[335, 20]], wet: [60, 560, 300, 120] }, z.street),
      club: Object.assign({ floor_y: 560, floor: [0, 430, 384, 170], mirrorball: [192, 150], rig: [[80, 110], [150, 96], [234, 96], [304, 110]], speakers: [] }, z.club),
      machine: Object.assign({ furnace: [150, 480, 84, 70], gauges: [], piston_slots: [] }, z.machine),
    };
    const r = ctx.rand;
    // seeded cast and set dressing: differs on every listen
    // the bar crowd: pairs talking, loners drinking and smoking. Who stands where differs on every listen
    const has = (k) => ctx.sp.has(k), pickOf = (list) => { const ok = list.filter(has); return ok.length ? ok[Math.floor(r() * ok.length)] : null; };
    const SOLO = ['patron_drink_a', 'patron_drink_b', 'patron_smoke_a', 'patron_smoke_b', 'patron_lean'];
    this.meta = z.patrons || {};
    // the last frame of each smoker's drag (tip at the mouth): the breath out starts on the next one
    this.lastDrag = {}; this.drag = {};
    for (const [k, m] of Object.entries(this.meta)) if (m.ember && m.mouth) {
      const d = m.ember.map((e, i) => Math.hypot(e[0] - m.mouth[i][0], e[1] - m.mouth[i][1])), near = Math.min(...d) + 1.5;
      this.drag[k] = d.map((x) => x <= near && Math.max(...d) - Math.min(...d) > 2);
      this.drag[k].forEach((on, i) => { if (on) this.lastDrag[k] = i; });
    }
    const person = (kind, x, dy, flip) => kind && ({ kind, x, dy, flip, off: Math.floor(r() * 8) * 2, per: CYCLE[kind] ? CYCLE[kind][0] * (r() < 0.35 ? 2 : 1) : 8 });
    // a shuffled deck of what people are doing, dealt across the room so no two neighbours are the same
    const deck = ['pair', 'patron_smoke_a', 'patron_drink_a', 'pair', 'patron_smoke_b', 'patron_drink_b', 'patron_lean', 'pair', 'patron_drink_a', 'patron_smoke_a', 'patron_drink_b', 'patron_smoke_b', 'pair', 'patron_lean'];
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    let dealt = 0;
    const cast = (n, x0, x1, dyMin, dyMax) => {
      const out = [], slot = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.25 + r() * 0.5) * slot, dy = Math.round(dyMin + r() * (dyMax - dyMin)), act = deck[dealt++ % deck.length];
        if (act === 'pair' && has('patron_talk_a')) {           // a conversation: one talks, the other listens, drinks or smokes
          const other = pickOf(['patron_talk_b', 'patron_talk_b', 'patron_drink_a', 'patron_smoke_b', 'patron_drink_b']), swap = r() < 0.5;
          out.push(person(swap ? other : 'patron_talk_a', x - 11, dy, false), person(swap ? 'patron_talk_a' : other, x + 11, dy + (r() < 0.5 ? 1 : -1), true));
        } else out.push(person(has(act) ? act : pickOf(SOLO), x, dy, r() < 0.5));
      }
      return out.filter(Boolean).sort((p, q) => p.dy - q.dy);
    };
    this.crowd = cast(4 + Math.floor(r() * 2), 24, 360, -6, 22);
    this.backRow = cast(3 + Math.floor(r() * 2), 40, 344, -44, -30);              // by the bar, half lost in the smoke
    this.late = cast(3, 60, 330, -24, -12);                                      // the ones who only turn up for the chorus
    // two big shapes right in front of the lens, one each side
    this.front = [person(pickOf(['patron_smoke_b', 'patron_smoke_a', 'patron_lean']), 30 + r() * 40, 0, false), person(pickOf(['patron_drink_a', 'patron_talk_b', 'patron_drink_b']), 300 + r() * 50, 0, true)].filter(Boolean);
    this.gears = Array.from({ length: 4 }, (_, i) => ({ kind: r() < 0.5 ? 'gear_a' : 'gear_b', x: 40 + r() * 300, y: 120 + r() * 380, dir: i % 2 ? 1 : -1 }));
    this.rare = r() < 0.22 || /rare/.test(location.search);       // the giant behind the skyline
    this.cam = { x: 84, y: 200 }; this.shot = 'street'; this.prevShot = null;
    const f0 = ctx.features; const first = f0.impacts[0];
    this.countInEnd = first && first.t < 14 && f0.sections[0].kind === 'intro' ? first.t : 0;
    this.mainSections = f0.sections.filter((s) => s.kind !== 'intro' && s.kind !== 'outro');
    this.hasChorus = this.mainSections.some((s) => s.chorus);
  }

  shotAt(f) {
    const forced = this.c.shotOverride(f, ['street', 'club', 'machine']); if (forced) return forced;
    const s = f.section;
    if (s.kind === 'intro' || s.kind === 'outro') return 'street';
    if (s.chorus) return 'club';                                 // the choruses belong to the dance floor
    const idx = this.mainSections.indexOf(s);
    if (!this.hasChorus && idx === this.mainSections.length - 1 && this.mainSections.length > 2) return 'club';
    const plan = ORDER[(idx + (this.c.seed % 2 && this.mainSections.length > 7 ? 1 : 0)) % ORDER.length];
    // when the song has choruses the verses stay outside the club, so each chorus is a change of place
    const out = (x) => (this.hasChorus && x === 'club' ? (idx % 2 ? 'street' : 'machine') : x);
    if (!plan.includes('/')) return out(plan);
    const [a, b] = plan.split('/'); const phrase = Math.floor((f.barI - s.bar0) / 2);
    return out(phrase % 2 ? b : a);
  }

  update(f) {
    const next = this.shotAt(f);
    if (next !== this.shot) {
      if (f.playing && this.prevT != null && Math.abs(f.t - this.prevT) < 0.3) { this.c.cut(CUTS[next] || 1, 0.26); if (f.section.level > 0.6) this.c.flash(0.22, this.col.orange); }
      this.shot = next;
    }
    this.prevT = f.t;
  }
  onSeek() { this.prevT = null; }

  // camera: holds on a framing for a phrase, then cuts; in between it dollies slowly
  camera(f, points) {
    const { W, H } = this.c, fast = f.chorus > 0.5, phrase = fast ? f.barI : Math.floor(f.barI / 2);
    const p = points[Math.floor(hash(this.c.seed, phrase, f.sectionI) * points.length)];
    const creep = fast ? (((f.bar % 1) + 1) % 1) * 8 : (((f.bar % 2) + 2) % 2) * 4;   // a slow, even dolly; a faster shove in the choruses
    const dir = hash(this.c.seed, phrase, 3) < 0.5 ? -1 : 1;
    const [x, y] = frameIn(BG.w, BG.h, W, H, p[0] + dir * creep * 2.5, p[1] - (p[2] || 0) * creep * 1.4);
    this.cam.x = x; this.cam.y = y;
    return this.cam;
  }
  bg(name) { const t = this.c.assets.tex[name]; this.c.g.sprite(t, this.cam.x, this.cam.y, this.c.W, this.c.H, 0, 0, this.c.W, this.c.H); }
  /** One patron: the right frame for this moment, then the ember, the smoke off it and the breath out. */
  patron(p, f, x, y, o = {}) {
    const c = this.c, g = c.g, sp = c.sp, K = this.col, n = sp.count(p.kind), cy = CYCLE[p.kind] || [8, 0, 8], s = o.s || 1;
    const u = (((f.beat + p.off) % p.per) + p.per) % p.per, idle = p.per - cy[2];
    const fp = idle <= 0 ? ((u / p.per) * n) % n : u < idle ? (cy[1] ? (u / idle) * cy[1] : 0) : Math.min(n - 0.001, cy[1] + ((u - idle) / cy[2]) * (n - cy[1]));
    const fi = Math.floor(fp);
    sp.anim(p.kind, fi, x, y, { s, flipX: p.flip, tint: o.tint, solid: o.solid, a: o.a });
    const m = this.meta[p.kind]; if (!m || o.quiet) return;
    const at = (arr, i) => { const q = arr && arr[i]; return q ? [x + ((p.flip ? 63 - q[0] : q[0]) - 31.5) * s, y + (q[1] - 63.5) * s] : null; };
    const e = at(m.ember, fi), mo = at(m.mouth, fi), a = o.a == null ? 1 : o.a;
    if (e) {
      const drag = this.drag[p.kind] && this.drag[p.kind][fi] ? 1 : 0;      // the tip flares while they pull on it
      glow(g, this.glowT, e[0], e[1], (3 + drag * 3) * s + f.hat * 1.5, K.orange, a * (0.45 + drag * 0.45 + f.hat * 0.15));
      g.rect(Math.round(e[0] - s / 2), Math.round(e[1] - s / 2), s, s, drag ? K.bone : K.amber, a, 1);
      // a thread of smoke off the tip, leaning with the room's draught
      for (let k = 0; k < 7; k++) {
        const age = (((f.t * 0.3 + k / 7 + p.x * 0.013) % 1) + 1) % 1;
        g.rect(Math.round(e[0] + Math.sin(age * 5 + k * 1.7 + p.x) * (1 + age * 4) * s + age * 5 * s), Math.round(e[1] - 2 * s - age * 30 * s), s, s, K.grey, a * (1 - age) * 0.4);
      }
    }
    const gl = at(m.glass, fi); if (gl && f.hat > 0.4) glow(g, this.glowT, gl[0], gl[1], 2.5 * s, K.bone, a * f.hat * 0.5);      // glass catching the light
    // breathing it out: a cloud leaves the mouth once the hand comes down
    const last = this.lastDrag[p.kind];
    if (last != null && mo && sp.has('smoke')) {
      const since = (((fp - last - 1) % n) + n) % n;
      if (since < 4) { const k = since / 4, dir = p.flip ? -1 : 1; sp.once('smoke', k, mo[0] + dir * (5 + k * 10) * s, mo[1] + (6 - k * 10) * s, { s, a: a * 0.6 * (1 - k), flipX: p.flip }); }
    }
  }

  draw(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, post = c.post;
    const hi = f.chorus > 0.5, energy = f.loud;
    const countIn = f.t < this.countInEnd;
    const kick8 = f.kick, snare8 = f.snare;
    post.dither = 0.07;
    post.zoom = 1 + kick8 * (0.014 + f.chorus * 0.022);
    post.offset = [0, snare8 > 0.5 ? (f.snareN % 2 ? 1 : -1) : 0];
    post.chroma = hi ? f.snare * 1.2 : 0;
    if (this.shot === 'street') this.street(f, countIn); else if (this.shot === 'club') this.club(f); else this.machine(f);

    // choruses: the palette tips over into sodium yellow and back on the bar line — furthest in the last one
    if (f.chorus > 0.02) {
      const P = c.pal, k = (f.barI % 2 ? 0.5 : 0.18) * f.chorus * (0.55 + 0.45 * f.finale + (f.chorusI > 0 ? 0.15 : 0));
      post.palOut = P.map((col, i) => (i >= 3 && i <= 9 ? [lerp(col[0], P[Math.min(11, i + 2)][0], k), lerp(col[1], P[Math.min(11, i + 2)][1], k), lerp(col[2], P[Math.min(11, i + 2)][2], k)] : col));
    }
    // outro: only the hits are lit, then the city goes out
    if (f.section.kind === 'outro') {
      const hit = Math.max(f.kick, f.snare);
      g.rect(0, 0, W, H, K.ink, 0.9 * (1 - step(hit, 3)));
      post.fade = smooth(f.dur - 2.2, f.dur - 0.2, f.t);
    }
    if (f.t < 0.6) post.fade = Math.max(post.fade, 1 - f.t / 0.6);
  }

  // ---------- the street ----------
  street(f, countIn) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, z = this.z.street, cam = this.cam;
    const neonC = [z.neon[0] + z.neon[2] / 2, z.neon[1] + z.neon[3] / 2];
    this.camera(f, countIn ? [[neonC[0] + 60, neonC[1] - 20]] : [[neonC[0] + 40, neonC[1] - 40, 0], [z.tower[0] + z.tower[2] / 2, 250, 1.5], [230, 470, 0], [190, 150, 0.5]]);
    const X = (x) => x - cam.x, Y = (y) => y - cam.y;

    // sky furniture behind nothing (the backdrop is opaque), so beams and the giant go on top with care
    this.bg('street');
    const bass = f.bass * f.kick;

    // lit windows: the block's own panes come on and go off, each on its own slow clock; more of them as the song heats up
    if (!countIn && c.sp.has('tower_lit') && z.windows) {
      const fr = c.sp.frame('tower_lit'), [ox, oy] = z.windows_at, want = 0.16 + f.heat * 0.38 + f.loud * 0.12;
      z.windows.forEach(([wx, wy, ww, wh], i) => {
        const per = 12 + Math.floor(hash(i, 3) * 5) * 6, slot = Math.floor((f.beat + hash(i, 7) * per) / per);
        if (hash(i, slot, c.seed % 97) > want) return;
        const tv = hash(i, 11, c.seed % 5) < 0.2 ? 0.5 + 0.5 * hash(i, f.hatN) : 1;        // someone has the television on
        g.sprite(c.assets.atlas.tex, fr.x + wx, fr.y + wy, ww, wh, Math.round(X(ox + wx)), Math.round(Y(oy + wy)), ww, wh, { a: tv });
      });
    }
    // rare: someone enormous having a cigarette behind the skyline, only in the loudest stretch
    if (this.rare && f.heat > 0.6 && f.progress > 0.4 && c.sp.has('patron_smoke_b')) {
      this.patron({ kind: 'patron_smoke_b', x: 300, flip: true, off: 0, per: 16 }, f, X(300), Y(330), { s: 5, tint: K.ink, solid: 1, a: 0.9 });
    }
    // searchlights sweeping from behind the roofs, stepping on the beat
    const sweepN = countIn ? 0 : f.heat > 0.45 ? 3 : 1;
    for (let i = 0; i < sweepN; i++) {
      const base = [[40, 300], [340, 330], [200, 290]][i];
      const a = Math.PI + (smooth(0, 1, tri(f.bar / 2 + i * 0.37)) - 0.5) * 1.5 * (i % 2 ? 1 : -1);
      beam(g, this.coneT, X(base[0]), Y(base[1]), a, 330, 70, i === 1 ? K.orange : K.crimson, 0.16 + f.kick * 0.14);
    }
    for (const [lx, ly] of z.skyline_lights) if (f.beatInBar % 2 === 0 && f.beatPhase < 0.5) { glow(g, this.glowT, X(lx), Y(ly), 7, K.crimson, 0.9); g.rect(X(lx), Y(ly), 1, 1, K.bone, 1); }

    // darkness, then pools of light
    const amb = countIn ? 0.12 : 0.55 + f.loud * 0.35;
    g.rect(0, 0, W, H, K.ink, (1 - amb) * 0.72);
    // street lamps: during the count-in each click switches one on
    const lamps = z.lamps, on = countIn ? Math.min(lamps.length, Math.floor((f.hatN + f.snareN) / 2)) : lamps.length;
    lamps.forEach(([lx, ly], i) => {
      if (i >= on) return;
      const fl = hash(i, f.hatN) < 0.06 ? 0.3 : 1;
      glow(g, this.glowT, X(lx), Y(ly), 46 + f.snare * 10, K.orange, (0.34 + f.snare * 0.3) * fl);
      glow(g, this.glowT, X(lx), Y(ly), 10, K.pale, 0.9 * fl);
    });
    // the neon sign: tube segments drop out on the hats, the whole sign surges on the snare
    {
      const [nx, ny, nw, nh] = z.neon, segs = 5;
      const alive = countIn ? (f.hatN % 3 === 0 ? 1 : 0.15) : 1;
      // dead stretches of tube: the same sign drawn with the gas off, so only the glass itself goes dark
      if (c.sp.has('neon_off') && z.neon_off_at) {
        const fr = c.sp.frame('neon_off'), [ox, oy] = z.neon_off_at, sw = Math.ceil(fr.w / segs);
        for (let i = 0; i < segs; i++) {
          const dead = alive < 0.5 || hash(i, f.hatN, c.seed % 13) < (countIn ? 0.5 : 0.16); if (!dead) continue;
          const w = Math.min(sw, fr.w - i * sw);
          g.sprite(c.assets.atlas.tex, fr.x + i * sw, fr.y, w, fr.h, Math.round(X(ox + i * sw)), Math.round(Y(oy)), w, fr.h, {});
        }
      }
      glow(g, this.glowT, X(nx + nw / 2), Y(ny + nh / 2), 70, K.crimson, (0.3 + f.snare * 0.35 + f.treble * 0.1) * alive);
    }
    // wet road: broken reflections shiver with the top end
    {
      const [wx, wy, ww, wh] = z.wet;
      particles(26, 5, f.t, 1.4, (i, age, r1, r2, r3) => {
        const x = wx + r1 * ww, y = wy + r2 * wh, len = 4 + r3 * 14;
        g.rect(X(x), Y(y), len, 1, r3 < 0.3 ? K.pale : K.orange, (1 - age) * (0.25 + f.treble * 0.5) * (countIn ? 0.2 : 1), 1);
      });
    }
    // steam off the grates
    if (c.sp.has('steam')) for (let i = 0; i < 2; i++) c.sp.morph('steam', f.t * 0.9 + i * 0.4, X(z.wet[0] + 46 + i * 190), Y(z.wet[1] + 16 + i * 30), { a: (countIn ? 0.25 : 0.5) + f.bass * 0.2 });
    // figures crossing, one step per beat: one each way
    if (c.sp.has('walker') && !countIn) {
      const lane = z.wet[1] + 34, span = BG.w + 80, pos = ((f.beat * 20 + c.seed % 300) % span) - 40;   // 20 px a beat: the stride the walk cycle was drawn for
      c.sp.loop('walker', f.beat / 2, X(pos), Y(lane), { tint: [0.5, 0.45, 0.45] });
      if (f.heat > 0.4) c.sp.loop('walker', f.beat / 2 + 0.5, X(span - 40 - ((f.beat * 20 + c.seed % 170 + 150) % span)), Y(lane + 22), { flipX: true, tint: [0.34, 0.3, 0.32] });
    }
    // now and then a car goes through on the near lane, lights first
    if (c.sp.has('car') && !countIn) {
      const cyc = Math.floor(f.bar / 4), pp = ((f.bar / 4) % 1 + 1) % 1;
      if (hash(c.seed, cyc, 21) < 0.45 && pp < 0.5) {
        const dir = hash(cyc, 3, c.seed) < 0.5 ? 1 : -1, k = pp * 2, x = dir > 0 ? -70 + k * (BG.w + 140) : BG.w + 70 - k * (BG.w + 140), y = z.wet[1] + 84;
        beam(g, this.coneT, X(x + dir * 40), Y(y - 16), dir > 0 ? -1.45 : 1.45, 130, 60, K.sick, 0.22);
        c.sp.draw('car', X(x), Y(y), { flipX: dir < 0 });
        glow(g, this.glowT, X(x + dir * 44), Y(y - 15), 12, K.pale, 0.8); glow(g, this.glowT, X(x - dir * 44), Y(y - 17), 9, K.crimson, 0.7);
      }
    }
    // rain: thin, slanted, heavier when the top end is busy
    particles(countIn ? 14 : 34 + Math.round(f.treble * 40), 77, f.t, 0.55, (i, age, r1, r2) => {
      const x = r1 * (W + 60) - age * 34, y = age * (H + 20) - 10 + r2 * 30;
      g.rect(Math.round(x), Math.round(y), 1, 5, K.grey, 0.16 + r2 * 0.14);
    });
  }

  // ---------- the bar ----------
  club(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, z = this.z.club, cam = this.cam;
    const reach = Math.max(0, H / 2 - 70);                       // keep the floor and its people in frame whatever the screen height
    this.camera(f, [[192, z.floor_y - reach, 0], [130, z.floor_y - reach - 14, 0.5], [254, z.floor_y - reach - 6, 0], [192, z.floor_y - reach - 30, 1]]);
    const X = (x) => x - cam.x, Y = (y) => y - cam.y;
    this.bg('club');
    const kick = f.kick, big = f.chorus, hi = big > 0.5;
    // house lights low; the rig does the work
    g.rect(0, 0, W, H, K.ink, 0.56 - big * 0.14 - f.loud * 0.1 - kick * 0.14);
    // spot beams: each bar picks a new stepped pose, colours rotate by phrase
    const cols = [K.crimson, K.orange, K.sick, K.rust];
    z.rig.forEach(([rx, ry], i) => {
      const pose = hash(i, f.barI, c.seed % 31), swing = (smooth(0, 1, tri(f.beat / 4 + pose)) - 0.5) * 1.3 * (i % 2 ? 1 : -1);
      const lit = (f.beatI + i) % 2 === 0 || hi;
      beam(g, this.coneT, X(rx), Y(ry), swing, 420, 110, cols[(i + Math.floor(f.barI / 2)) % cols.length], lit ? 0.2 + kick * 0.25 : 0.04);
      glow(g, this.glowT, X(rx), Y(ry), hi ? 8 + f.pulse * 14 : 8, K.pale, lit ? 0.9 : 0.2);          // blinders in the chorus
    });
    // chorus: the rig warms the whole floor, pool by pool
    if (big > 0.02) {
      const step8 = Math.floor(f.beat);
      for (let i = 0; i < 6; i++) { const on = (i + step8) % 3 === 0; glow(g, this.glowT, X(34 + i * 63), Y(z.floor_y + 26), 46, on ? K.orange : K.crimson, big * (on ? 0.3 + kick * 0.25 : 0.08)); }
    }
    // mirror ball: soft flecks of light crawling over everything, density follows the top end
    const [mx, my] = z.mirrorball;
    if (c.sp.has('mirrorball')) c.sp.loop('mirrorball', f.beat / 4, X(mx), Y(my + 16), {});
    const nDots = Math.round(14 + f.treble * 30 + big * 40);
    for (let i = 0; i < nDots; i++) {
      const a = hash(i, 1) * TAU + f.beat * 0.045 * (i % 2 ? 1 : -1), rad = 30 + hash(i, 2) * 230, sq = 0.55 + hash(i, 3) * 0.4;
      const x = mx + Math.cos(a) * rad, y = my + 40 + Math.sin(a) * rad * sq + rad * 0.5;
      const tw = 0.5 + 0.5 * Math.sin(f.t * (2 + hash(i, 6) * 3) + i);
      glow(g, this.glowT, X(x), Y(y), 1.5 + hash(i, 4) * 2.5, hash(i, 5) < 0.3 ? K.bone : K.amber, (0.25 + f.hat * 0.5) * tw);
    }
    // the crowd: nobody dances. They drink, smoke and talk; the room moves around them
    const fy = z.floor_y;
    for (const d of this.backRow) this.patron(d, f, Math.round(X(d.x)), Math.round(Y(fy + d.dy)), { tint: [0.62, 0.55, 0.6] });
    glow(g, this.glowT, X(192), Y(fy - 44), 150, hi ? K.orange : K.crimson, 0.1 + f.bass * 0.12);      // haze between the bar and the floor
    if (big > 0.02) for (const d of this.late) this.patron(d, f, Math.round(X(d.x)), Math.round(Y(fy + d.dy)), { tint: [0.8, 0.74, 0.78], a: big });
    for (const d of this.crowd) this.patron(d, f, Math.round(X(d.x)), Math.round(Y(fy + d.dy + 3)), {});
    // smoke hanging at head height, lit from behind; thicker when the low end swells
    glow(g, this.glowT, X(192), Y(fy - 30), 150, hi ? K.orange : K.crimson, 0.1 + f.bass * 0.14);
    if (c.sp.has('steam')) for (let i = 0; i < 5; i++) c.sp.morph('steam', f.t * 0.3 + i * 0.27, X(10 + i * 88 + Math.sin(f.t * 0.2 + i) * 14), Y(fy - 34 + (i % 2) * 22), { s: 2, a: 0.12 + f.bass * 0.08 + big * 0.06, tint: hi ? K.orange : K.rust });
    // the nearest bodies: black shapes that frame the bottom of the picture
    for (const d of this.front) this.patron(d, f, Math.round(d.x - cam.x * 1.5 + 40), H + 34, { s: 2, tint: K.ink, solid: 1 });
    if (hi && f.beatInBar === 0 && f.beatPhase < 0.06 && f.barI % 2 === 0) c.flash(0.24, K.amber);      // the house lights swell every other bar
  }

  // ---------- the machine hall ----------
  machine(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, z = this.z.machine, cam = this.cam;
    this.camera(f, [[192, 420, 0], [120, 300, 1], [264, 340, 0.5], [192, 520, 0]]);
    const X = (x) => x - cam.x, Y = (y) => y - cam.y;
    this.bg('machine');
    const eighth = Math.floor(f.beat * 2), ph = (f.beat * 2) % 1;
    // gears turn one tooth per eighth note: a shove, then a glide
    for (const gr of this.gears) {
      if (!c.sp.has(gr.kind)) continue;
      const fr = c.sp.frame(gr.kind), teeth = 12, a = gr.dir * (eighth + glide(ph, 2.6)) * (TAU / teeth);
      g.sprite(c.assets.atlas.tex, fr.x, fr.y, fr.w, fr.h, X(gr.x) - fr.w / 2, Y(gr.y) - fr.h / 2, fr.w, fr.h, { rot: a, tint: [0.8, 0.78, 0.78] });
    }
    // pistons fire on the kick and ease back
    const slots = z.piston_slots.length ? z.piston_slots : [{ x: 96, top: 180, bottom: 380 }, { x: 288, top: 180, bottom: 380 }];
    slots.forEach((s, i) => {
      const drive = i % 2 ? f.snare : f.kick, travel = (s.bottom - s.top) * 0.6;
      const y = s.top + 20 + (1 - Math.min(1, drive * 1.4)) * travel, age = i % 2 ? f.snareAge : f.kickAge;
      if (c.sp.has('piston_rod')) for (let yy = y - 64; yy > s.top - 64; yy -= 64) c.sp.draw('piston_rod', X(s.x), Y(yy + 64), { ay: 1 });
      if (c.sp.has('piston_head')) c.sp.draw('piston_head', X(s.x), Y(y + 48), { ay: 1 });
      if (age < 0.55 && c.sp.has('smoke')) c.sp.once('smoke', age / 0.55, X(s.x + 20), Y(s.top + 20 + travel + 30 - age * 26), { a: 0.85 * (1 - age / 0.55) });
      if (c.sp.has('steam')) c.sp.morph('steam', f.t * 1.1 + i * 0.5, X(s.x - 30 + i * 60), Y(s.top + 8), { a: 0.35 + drive * 0.4 });
    });
    // gauges: needles ride the frequency bands
    const bands = [f.bass, f.lowmid, f.mid, f.treble, f.rms];
    z.gauges.forEach(([gx, gy], i) => {
      const v = bands[i % bands.length], a = -2.3 + v * 2.6;
      for (let k = 1; k <= 5; k++) g.rect(X(gx + Math.cos(a) * k), Y(gy + Math.sin(a) * k), 1, 1, K.pale, 1);
    });
    g.rect(0, 0, W, H, K.ink, 0.2 - f.loud * 0.12);
    // furnace: the only warm thing in the room
    const [fx, fy, fw, fh] = z.furnace;
    glow(g, this.glowT, X(fx + fw / 2), Y(fy + fh / 2), 80 + f.bass * 50, K.orange, 0.3 + f.bass * 0.4);
    glow(g, this.glowT, X(fx + fw / 2), Y(fy + fh / 2), 26, K.pale, 0.35 + f.kick * 0.5);
    particles(14, 9, f.t, 1.1, (i, age, r1, r2, r3) => {
      const x = fx + fw / 2 + (r1 - 0.5) * fw * (0.4 + age * 2.2), y = fy + fh * 0.4 - age * (60 + r2 * 90);
      g.rect(X(x), Y(y), 1, 1, r3 < 0.5 ? K.pale : K.orange, (1 - age) * (0.4 + f.snare), 1);
    });
    // when the bass drops out of the mix the hall loses power
    const starve = clamp((0.45 * (f.section.bass || 0.5) - c.features.avg('bass', f.t, 0.25)) * 5) * (f.section.level > 0.5 ? 1 : 0);
    if (starve > 0.05) g.rect(0, 0, W, H, K.ink, starve * 0.6);
  }

  dispose() { this.c.g.freeTexture(this.glowT); this.c.g.freeTexture(this.coneT); }
}

export default { id: 'wretched', palette: 'wretched', zones: true, images: { street: 'bg_street.png', club: 'bg_club.png', machine: 'bg_machine.png' }, create: (ctx) => new Wretched(ctx) };
