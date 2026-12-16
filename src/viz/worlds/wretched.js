// WRETCHED F — a nocturnal Cold War city in three locations: the street outside the club,
// the dance floor, and the machine hall underneath. Motion is angular and mechanical, but it
// flows: every loop is locked to the beat grid and eased between its accents.
import { clamp, lerp, smooth, hash, step, tri, glide, TAU, glowTex, coneTex, glow, beam, frameIn, particles, mixPal } from '../kit.js';

const BG = { w: 384, h: 688 };
// order of locations across the song's main sections (intro and outro are always the street)
const ORDER = ['street', 'machine', 'street/club', 'club', 'machine', 'club/street', 'club'];
const CUTS = { street: 3, club: 1, machine: 5 };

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
    const kinds = ['dancer_a', 'dancer_b', 'dancer_c', 'dancer_d', 'dancer_e'].filter((k) => ctx.sp.has(k));
    const n = 6 + Math.floor(r() * 3);
    // each dancer loops over two beats (or four, for the slow ones), offset by whole beats so everyone lands on the grid
    this.dancers = Array.from({ length: n }, (_, i) => ({ kind: kinds[Math.floor(r() * kinds.length)] || 'dancer_a', x: 30 + (i + r() * 0.7) * (324 / n), dy: Math.floor(r() * 26) - 8, off: Math.floor(r() * 4), flip: r() < 0.5, half: r() < 0.3 }))
      .sort((a, b) => a.dy - b.dy);
    // two or three big silhouettes right in front of the lens
    this.front = Array.from({ length: 2 + Math.floor(r() * 2) }, (_, i) => ({ kind: kinds[Math.floor(r() * kinds.length)] || 'dancer_a', x: 20 + i * 120 + r() * 70, off: Math.floor(r() * 4), flip: r() < 0.5 }));
    this.gears = Array.from({ length: 4 }, (_, i) => ({ kind: r() < 0.5 ? 'gear_a' : 'gear_b', x: 40 + r() * 300, y: 120 + r() * 380, dir: i % 2 ? 1 : -1 }));
    this.rare = r() < 0.22 || /rare/.test(location.search);       // the giant behind the skyline
    this.cam = { x: 84, y: 200 }; this.shot = 'street'; this.prevShot = null;
    const f0 = ctx.features; const first = f0.impacts[0];
    this.countInEnd = first && first.t < 14 && f0.sections[0].kind === 'intro' ? first.t : 0;
    this.mainSections = f0.sections.filter((s) => s.kind !== 'intro' && s.kind !== 'outro');
  }

  shotAt(f) {
    const forced = this.c.shotOverride(f, ['street', 'club', 'machine']); if (forced) return forced;
    const s = f.section;
    if (s.kind === 'intro' || s.kind === 'outro') return 'street';
    const idx = this.mainSections.indexOf(s);
    if (idx === this.mainSections.length - 1 && this.mainSections.length > 2) return 'club';
    const plan = ORDER[(idx + (this.c.seed % 2 && this.mainSections.length > 7 ? 1 : 0)) % ORDER.length];
    if (!plan.includes('/')) return plan;
    const [a, b] = plan.split('/'); const phrase = Math.floor((f.barI - s.bar0) / 2);
    return phrase % 2 ? b : a;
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
    const { W, H } = this.c, phrase = Math.floor(f.barI / 2);
    const p = points[Math.floor(hash(this.c.seed, phrase, f.sectionI) * points.length)];
    const creep = (((f.bar % 2) + 2) % 2) * 4;                    // beats into the phrase: a slow, even dolly
    const dir = hash(this.c.seed, phrase, 3) < 0.5 ? -1 : 1;
    const [x, y] = frameIn(BG.w, BG.h, W, H, p[0] + dir * creep * 2.5, p[1] - (p[2] || 0) * creep * 1.4);
    this.cam.x = x; this.cam.y = y;
    return this.cam;
  }
  bg(name) { const t = this.c.assets.tex[name]; this.c.g.sprite(t, this.cam.x, this.cam.y, this.c.W, this.c.H, 0, 0, this.c.W, this.c.H); }
  /** Redraw a rectangle of the backdrop scaled about its base: buildings and speakers that thump. */
  thump(name, r, sx, sy) {
    const t = this.c.assets.tex[name], [x, y, w, h] = r, dw = w * sx, dh = h * sy;
    this.c.g.sprite(t, x, y, w, h, Math.round(x - this.cam.x - (dw - w) / 2), Math.round(y - this.cam.y - (dh - h)), dw, dh);
  }

  draw(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, post = c.post;
    const hi = f.section.level > 0.72, energy = f.loud;
    const countIn = f.t < this.countInEnd;
    const kick8 = f.kick, snare8 = f.snare;
    post.dither = 0.07;
    post.zoom = 1 + kick8 * 0.022 * (hi ? 1.3 : 1);
    post.offset = [0, snare8 > 0.5 ? (f.snareN % 2 ? 1 : -1) : 0];
    post.chroma = hi ? f.snare * 1.2 : 0;
    if (this.shot === 'street') this.street(f, countIn); else if (this.shot === 'club') this.club(f); else this.machine(f);

    // climax: the palette tips over into sodium yellow and back on the bar line
    const last = f.section === this.mainSections[this.mainSections.length - 1];
    if (last && f.sectionAge > 0.2) {
      const P = c.pal, k = (f.barI % 2 ? 0.55 : 0.2) * smooth(0, 2, f.sectionAge);
      post.palOut = P.map((col, i) => (i >= 3 && i <= 9 ? [lerp(col[0], P[Math.min(11, i + 2)][0], k), lerp(col[1], P[Math.min(11, i + 2)][1], k), lerp(col[2], P[Math.min(11, i + 2)][2], k)] : col));
      post.glitch = [f.snare > 0.6 ? 0.12 : 0, f.snareN, 5];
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
    // the tower block breathes with the bass drum
    if (!countIn) this.thump('street', z.tower, 1 + bass * 0.02, 1 + bass * 0.035);

    // lit windows march across the tower: a slow cellular pattern clocked by the beat
    if (!countIn) {
      const [tx, ty, tw, th] = z.tower, cols = Math.floor(tw / 11), rows = Math.floor(th / 13);
      const tick = f.beatI, lit = 0.1 + f.loud * 0.28;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const born = hash(i, j, Math.floor((tick + i * 3 + j) / 8) + c.seed % 97);
        if (born > lit) continue;
        const col = hash(i, j, 5) < 0.2 ? K.pale : K.amber;
        g.rect(X(tx + 5 + i * 11), Y(ty + 6 + j * 13), 4, 5, col, 0.85);
        if ((i + j + tick) % 4 === 0) g.rect(X(tx + 5 + i * 11), Y(ty + 6 + j * 13), 4, 5, K.bone, f.kick * 0.9);
      }
    }
    // rare: a giant dancer behind the skyline, only in the loudest stretch
    if (this.rare && f.section.level > 0.9 && f.progress > 0.4 && c.sp.has('dancer_a')) {
      c.sp.anim('dancer_a', Math.floor(f.beat), X(300), Y(330), { s: 5, tint: K.ink, solid: 1, a: 0.85 });
    }
    // searchlights sweeping from behind the roofs, stepping on the beat
    const sweepN = countIn ? 0 : f.section.level > 0.6 ? 3 : 1;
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
      const [nx, ny, nw, nh] = z.neon, segs = 5, sw = nw / segs;
      const alive = countIn ? (f.hatN % 3 === 0 ? 1 : 0.15) : 1;
      for (let i = 0; i < segs; i++) {
        const dead = hash(i, f.hatN, c.seed % 13) < (countIn ? 0.5 : 0.16);
        if (dead) g.rect(X(nx + i * sw), Y(ny), Math.ceil(sw), nh, K.ink, 0.82);
        else g.rect(X(nx + i * sw), Y(ny), Math.ceil(sw), nh, K.rust, (0.1 + f.snare * 0.4) * alive, 1);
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
      const lane = z.wet[1] + 34, span = BG.w + 80, pos = ((f.beat * 9 + c.seed % 300) % span) - 40;
      c.sp.loop('walker', f.beat / 2, X(pos), Y(lane), { tint: [0.5, 0.45, 0.45] });
      if (f.section.level > 0.5) c.sp.loop('walker', f.beat / 2 + 0.5, X(span - 40 - ((f.beat * 9 + c.seed % 170 + 150) % span)), Y(lane + 22), { flipX: true, tint: [0.34, 0.3, 0.32] });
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

  // ---------- the dance floor ----------
  club(f) {
    const c = this.c, g = c.g, { W, H } = c, K = this.col, z = this.z.club, cam = this.cam;
    const reach = Math.max(0, H / 2 - 70);                       // keep the dancers' feet in frame whatever the screen height
    this.camera(f, [[192, z.floor_y - reach, 0], [130, z.floor_y - reach - 14, 0.5], [254, z.floor_y - reach - 6, 0], [192, z.floor_y - reach - 30, 1]]);
    const X = (x) => x - cam.x, Y = (y) => y - cam.y;
    this.bg('club');
    const kick = f.kick, hi = f.section.level > 0.72;
    for (const r of z.speakers) this.thump('club', r, 1 + kick * 0.07, 1 + kick * 0.05);
    // house lights low; the rig does the work
    g.rect(0, 0, W, H, K.ink, 0.5 - f.loud * 0.12 - kick * 0.14);
    // spot beams: each bar picks a new stepped pose, colours rotate by phrase
    const cols = [K.crimson, K.orange, K.sick, K.rust];
    z.rig.forEach(([rx, ry], i) => {
      const pose = hash(i, f.barI, c.seed % 31), swing = (smooth(0, 1, tri(f.beat / 4 + pose)) - 0.5) * 1.3 * (i % 2 ? 1 : -1);
      const lit = (f.beatI + i) % 2 === 0 || hi;
      beam(g, this.coneT, X(rx), Y(ry), swing, 420, 110, cols[(i + Math.floor(f.barI / 2)) % cols.length], lit ? 0.2 + kick * 0.25 : 0.04);
      glow(g, this.glowT, X(rx), Y(ry), 8, K.pale, lit ? 0.9 : 0.2);
    });
    // mirror ball: scattered points crawling over everything, density follows the top end
    const [mx, my] = z.mirrorball;
    if (c.sp.has('mirrorball')) c.sp.loop('mirrorball', f.beat / 2, X(mx), Y(my + 16), {});
    const nDots = Math.round(18 + f.treble * 50);
    for (let i = 0; i < nDots; i++) {
      const a = hash(i, 1) * TAU + f.beat * 0.09 * (i % 2 ? 1 : -1), rad = 30 + hash(i, 2) * 230, sq = 0.55 + hash(i, 3) * 0.4;
      const x = mx + Math.cos(a) * rad, y = my + 40 + Math.sin(a) * rad * sq + rad * 0.5;
      g.rect(X(x), Y(y), 2, 2, hash(i, f.beatI) < 0.3 ? K.bone : K.pale, 0.35 + f.hat * 0.6, 1);
    }
    // dancers: whole loops locked to the beat, each on their own count
    const fy = z.floor_y;
    for (const d of this.dancers) {
      c.sp.loop(d.kind, (f.beat + d.off) / (d.half ? 4 : 2), X(d.x), Y(fy + d.dy + 3 + (kick > 0.5 ? -1 : 0)), { flipX: d.flip, tint: [0.42, 0.36, 0.4] });
    }
    // floor haze lit from behind the crowd
    glow(g, this.glowT, X(192), Y(fy - 30), 150, hi ? K.orange : K.crimson, 0.12 + f.bass * 0.16);
    if (c.sp.has('steam')) for (let i = 0; i < 4; i++) c.sp.morph('steam', f.t * 0.5 + i * 0.27, X(30 + i * 108), Y(fy + 16), { s: 2, a: 0.14 + f.bass * 0.1, tint: hi ? K.orange : K.rust });
    // the nearest bodies: black shapes that fill the bottom of the frame
    for (const d of this.front) c.sp.loop(d.kind, (f.beat + d.off) / 4, Math.round(d.x - cam.x * 1.5 + 40), H + 44 - Math.round(f.pulse * 3), { s: 2, flipX: d.flip, tint: K.ink, solid: 1 });
    if (hi && f.snare > 0.85 && f.snareAge < 0.04) c.flash(0.3, K.sick);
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
