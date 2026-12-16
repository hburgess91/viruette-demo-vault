"""camera: 8-frame pan sweep (frame 0 = pointing left ... frame 7 = pointing right), 48x32.
The mount (wall plate, arm, ball joint, neck) is copied from the approved sprite and is pixel-identical on every frame;
the head is a small flat-shaded box model ray-cast at 6x, majority-quantised to the palette and outlined, yawing about
the neck axis.  A 1px green status LED sits on the lens face."""
from lib import *
import math
W, H, SS = 48, 32, 6
old = arr(load(SRC + "camera_02.png"))
# ---- fixed mount: everything from row 20 down in the old front frame, plus the wall plate rows 17..19 (x < 13)
mount = np.zeros_like(old); mount[20:] = old[20:]; mount[17:20, :13] = old[17:20, :13]
for y in range(12, 21): mount[y, 21:25] = (K0, S1, S2, K0)      # neck runs up into the head (the head is drawn over it)
PIVX, PIVY = 23.0, 14.2                 # screen position of the yaw axis / top of the neck
PITCH = math.radians(13)
YAWS = [math.radians(a) for a in np.linspace(-72, 72, 8)]
# head model, local coords: x right, y up, z forward (lens). pivot at origin (bottom of the body, 1/3 from the back)
BX, BY0, BY1, BZ0, BZ1 = 5.6, 0.0, 9.4, -7.0, 12.4          # body box
HOOD = (-6.3, 6.3, 9.4, 10.6, -7.6, 14.4)                   # sun shield
def box_hit(o, d, b):
    """ray o + t d vs axis-aligned box b=(x0,x1,y0,y1,z0,z1): returns (t, axis, sign) of entry or None"""
    tmin, tmax, ax, sg = -1e9, 1e9, -1, 0
    for i in range(3):
        lo, hi = b[2 * i], b[2 * i + 1]
        if abs(d[i]) < 1e-9:
            if o[i] < lo or o[i] > hi: return None
            continue
        t1, t2 = (lo - o[i]) / d[i], (hi - o[i]) / d[i]; s = -1
        if t1 > t2: t1, t2 = t2, t1; s = 1
        if t1 > tmin: tmin, ax, sg = t1, i, s
        tmax = min(tmax, t2)
        if tmin > tmax: return None
    return tmin, ax, sg
def face_tex(x, y):
    """front (lens) face: x in [-5.6,5.6], y in [0,9.6]"""
    if y > 8.3: return K1                                  # shadow under the hood
    if abs(x) > 4.7 or y < 0.9: return S3                  # bezel
    cx, cy = 0.0, 4.5; r = math.hypot(x - cx, y - cy)
    if r < 1.0: return K0
    if r < 2.5: return S0 if (x - cx) - (y - cy) < 1.2 else S4   # glass, with a glint lower right
    if r < 3.5: return K1
    return S2                                              # face plate
def shade(o, d):
    best = None
    for name, b in (("body", (-BX, BX, BY0, BY1, BZ0, BZ1)), ("hood", HOOD)):
        h = box_hit(o, d, b)
        if h and (best is None or h[0] < best[0][0]): best = (h, name)
    if not best: return None
    (t, ax, sg), name = best; p = [o[i] + t * d[i] for i in range(3)]
    if name == "hood":
        if ax == 1: return S4 if sg > 0 else K1
        if ax == 2: return S3
        return S3
    if ax == 1: return S4 if sg > 0 else S1               # top / underside
    if ax == 0: return S3 if p[1] > 1.2 else S2            # side, darker lower edge
    if sg > 0: return face_tex(p[0], p[1])                 # front
    return S2                                              # back
def render(yaw):
    cy, sy = math.cos(yaw), math.sin(yaw); cp, sp = math.cos(PITCH), math.sin(PITCH)
    def to_local(v):                                       # world -> local: undo yaw (about y), then undo pitch (about x)
        x, y, z = v; x, z = x * cy - z * sy, x * sy + z * cy
        y, z = y * cp + z * sp, -y * sp + z * cp
        return (x, y, z)
    out = np.zeros((H, W, 4), np.uint8); d = to_local((0, 0, -1))
    for py in range(H):
        for px in range(W):
            votes = {}; hit = 0
            for j in range(SS):
                for i in range(SS):
                    wx = px + (i + 0.5) / SS - PIVX; wy = PIVY - (py + (j + 0.5) / SS)
                    c = shade(to_local((wx, wy, 60.0)), d)
                    if c: hit += 1; votes[c] = votes.get(c, 0) + 1
            if hit * 2 >= SS * SS: out[py, px] = max(votes.items(), key=lambda kv: kv[1])[0]
    return out, to_local
def led_px(yaw):
    cy, sy = math.cos(yaw), math.sin(yaw); cp, sp = math.cos(PITCH), math.sin(PITCH)
    x, y, z = 3.9, 1.6, BZ1                                # lower corner of the lens face (local)
    y, z = y * cp - z * sp, y * sp + z * cp                # pitch down
    x, z = x * cy + z * sy, -x * sy + z * cy               # yaw
    return int(math.floor(PIVX + x)), int(math.floor(PIVY - y))
def outline(a):
    op = a[..., 3] > 0; n = np.zeros_like(op)
    n[1:] |= op[:-1]; n[:-1] |= op[1:]; n[:, 1:] |= op[:, :-1]; n[:, :-1] |= op[:, 1:]
    a = a.copy(); a[n & ~op] = K0; return a
frames = []; leds = []
for k, yaw in enumerate(YAWS):
    head, _ = render(yaw); head = outline(head)
    f = mount.copy(); m = head[..., 3] > 0; f[m] = head[m]
    f[17:, :13] = mount[17:, :13]; f[21:] = mount[21:]       # wall plate, arm and ball joint are never touched by the head
    lx, ly = led_px(yaw); f[ly, lx] = N3; leds.append((lx, ly))
    frames.append(img(f))
for i, f in enumerate(frames): f.save(SCR + "out/camera_%02d.png" % i); print(i, check(f), "LED", leds[i])
mm = mount[..., 3] > 0
plate = np.zeros_like(mm); plate[17:, :13] = mm[17:, :13]; plate[21:] = mm[21:]
print("plate/arm/ball px hidden per frame:", [int((plate & (arr(f) != mount).any(-1)).sum()) for f in frames])
print("mount px", int(mm.sum()), "mount px hidden by head per frame:", [int((mm & (arr(f) != mount).any(-1)).sum()) for f in frames])
print("changed px per step (no wrap, ping-pong):", mad(frames)[:-1])
sheet(frames, SCR + "sheet_camera.png", 8, 4); gif(frames + frames[-2:0:-1], SCR + "camera.gif", 6, 90)
