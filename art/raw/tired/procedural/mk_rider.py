"""rider: 16-frame loop built from the approved rider_00 frame.
Layers: wheel under-layer (static tyre, rotating rim glints + hub glow) / sprung body (1px bob) / scarf ribbon."""
import sys, math
import numpy as np
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plib import *

N = 16
src = load(S + '/orig/rider_00.png')
H, W = src.shape
yy, xx = np.mgrid[0:H, 0:W]

WHEELS = [dict(cx=21.25, cy=47.5, R=12.9, rim=(7.0, 8.7), glow=(4.1, 6.5)),    # rear
          dict(cx=75.5, cy=48.0, R=11.7, rim=(7.0, 8.4), glow=(3.0, 5.9))]    # front

# --- which pixels inside each wheel disc belong to the bike (occluders), by row spans [x0, x1] inclusive
occ = np.zeros((H, W), bool)
rear_start = {40: 29, 41: 27, 42: 27, 43: 24, 44: 22, 45: 19, 46: 18, 47: 18, 48: 18, 49: 18, 50: 19}
for y, x0 in rear_start.items():
    occ[y, x0:40] = True
# front: fairing edge on the left, fender on top, fork leg down to the axle
front_spans = {37: [(60, 81)], 38: [(60, 81)], 39: [(60, 81)], 40: [(60, 79)], 41: [(60, 69), (72, 80)],
               42: [(60, 68), (72, 77)], 43: [(60, 67), (73, 77)], 44: [(60, 66), (74, 77)], 45: [(60, 66), (75, 77)],
               46: [(60, 64), (76, 77)]}
for y in range(47, 60):
    front_spans[y] = [(60, 64)]
for y, spans in front_spans.items():
    for a, b in spans:
        occ[y, a:b + 1] = True

disc = np.zeros((H, W), bool)
rad = np.zeros((H, W)); ang = np.zeros((H, W)); wid = np.full((H, W), -1)
for i, w in enumerate(WHEELS):
    r = np.hypot(xx - w['cx'], yy - w['cy'])
    m = r <= w['R']
    disc |= m; rad[m] = r[m]; ang[m] = np.arctan2(yy - w['cy'], xx - w['cx'])[m]; wid[m] = i
occ[51:, 33:40] = True
occ &= disc
wheel_vis = disc & ~occ & (src != T)

# --- under-layer: complete wheel discs (hidden parts filled from the visible pixel at the same radius, nearest angle)
under = np.full((H, W), T, np.int16)
under[wheel_vis] = src[wheel_vis]
for i, w in enumerate(WHEELS):
    vis = np.argwhere(wheel_vis & (wid == i))
    vr = rad[vis[:, 0], vis[:, 1]]; va = ang[vis[:, 0], vis[:, 1]]
    for (y, x) in np.argwhere(disc & (wid == i) & ~wheel_vis & (src != T)):
        r = rad[y, x]; a = ang[y, x]
        da = np.abs(np.angle(np.exp(1j * (va - a))))
        cost = np.abs(vr - r) * 3.0 + da * r * 0.25
        cost[np.abs(vr - r) > 0.75] += 100
        j = int(np.argmin(cost))
        if cost[j] < 100:
            under[y, x] = src[vis[j, 0], vis[j, 1]]
        elif r < w['R'] - 0.8:
            under[y, x] = 1

body = src.copy()
body[wheel_vis] = T

RIMC = {4, 8, 9, 2, 3, 7}
GLOWC = {10, 11, 12, 13, 3, 7}


def wheels_at(t):
    out = under.copy()
    k = 3
    rot = 2 * math.pi * t / 8 / k          # 15 deg per frame -> pattern repeats every 8 frames
    for i, w in enumerate(WHEELS):
        m = (wid == i) & (under != T)
        for (y, x) in np.argwhere(m):
            r = rad[y, x]; c = int(under[y, x])
            u = ((ang[y, x] - rot) * k / (2 * math.pi)) % 1.0     # 0 = head of the glint, grows towards its tail
            if w['rim'][0] <= r <= w['rim'][1] and c in RIMC:
                out[y, x] = 9 if u < 0.16 else 8 if u < 0.42 else 4 if u < 0.72 else 3
            elif w['glow'][0] <= r <= w['glow'][1] and c in GLOWC:
                u2 = (u + 0.5) % 1.0
                out[y, x] = 13 if u2 < 0.14 else 12 if u2 < 0.30 else 11 if u2 < 0.55 else 10
    return out


# --- scarf: pink ribbon streaming from the back of the neck
def scarf(t, dy):
    lay = np.full((H, W), T, np.int16)
    x0, y0 = 50.0, 17.0 + dy
    L = 20
    ph = 2 * math.pi * t / 8
    ph2 = 2 * math.pi * t / 16
    prev = None
    for s in range(0, L + 1):
        a = 0.15 + 0.085 * s
        y = (y0 - 0.16 * s + a * math.sin(2 * math.pi * s / 17.0 - ph)
             + 0.03 * s * math.sin(2 * math.pi * s / 30.0 - ph2 + 1.0))
        x = int(round(x0 - s))
        th = 3 if s < 4 else 2 if s < 17 else 1
        ya = int(math.floor(y - (th - 1) / 2.0 + 0.5)); cols = list(range(ya, ya + th))
        if prev is not None:      # keep the ribbon connected on steep parts
            pa, pb = prev
            if cols[0] > pb: cols = list(range(pb, cols[-1] + 1))
            if cols[-1] < pa: cols = list(range(cols[0], pa + 1))
        for n, yv in enumerate(cols):
            if 0 <= yv < H and 0 <= x < W:
                c = 16 if n == 0 else 15
                if n == len(cols) - 1 and len(cols) >= 3: c = 14
                if s >= 17: c = 15
                if s == L: c = 14
                lay[yv, x] = c
        prev = (cols[0], cols[-1])
    return lay


def outline(lay, base):
    """dark 1px outline round new pixels where they border transparency (matches the sprite's outline)."""
    out = lay.copy()
    m = lay != T
    grow = np.zeros_like(m)
    grow[1:, :] |= m[:-1, :]; grow[:-1, :] |= m[1:, :]; grow[:, 1:] |= m[:, :-1]; grow[:, :-1] |= m[:, 1:]
    edge = grow & ~m & (base == T)
    out[edge] = 0
    return out


def frame(t):
    dy = -1 if 5 <= t <= 12 else 0                       # sprung mass rides 1px high for half the loop
    w = wheels_at(t)
    b = np.full((H, W), T, np.int16)
    if dy:
        b[:dy, :] = body[-dy:, :]
    else:
        b = body.copy()
    base = over(w, b)
    sc = scarf(t, dy)
    sc[b != T] = T                                        # scarf passes behind helmet / shoulders
    for (kx, ky, c) in ((50, 17, 16), (51, 17, 15), (50, 18, 15), (51, 18, 14)):   # knot on the collar
        sc[ky + dy, kx] = c
    sc = outline(sc, base)
    return over(base, sc)


frames = [frame(t) for t in range(N)]
if __name__ == '__main__':
    report('rider', frames)
    sheet(frames, S + '/rider_sheet.png', scale=4, cols=4)
    sheet([frames[i] for i in (0,3,6,9)], S + '/rider_zoom.png', scale=8, cols=2)
    sheet([under, body, src], S + '/rider_layers.png', scale=6, cols=2)
    gif(frames, S + '/rider.gif', scale=4, ms=70)
    # wheel contact row must be identical in every frame
    for f in frames:
        assert ((f[57:, :] != T) == (frames[0][57:, :] != T)).all(), 'wheel bottoms moved'
    if '--write' in sys.argv:
        write_anim('rider', frames); print('written')
