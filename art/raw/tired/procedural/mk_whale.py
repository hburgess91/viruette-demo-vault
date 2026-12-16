"""whale: 16-frame slow swim loop, 160x80, facing left. Source still = art/raw/tired/whale_201.png (generate-image-v2).
Rim light regraded turquoise (head) -> white (back) -> pink (tail), a few star speckles added, then animated with
integer row/column shears only (tail stock + flukes undulate, head counter-nods, the two pectoral fins paddle)."""
import sys, math, random
import numpy as np
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plib import *

N = 16
raw = load(ROOT + '/art/raw/tired/whale_201.png')
H, W = raw.shape
src = np.full_like(raw, T); src[:-2] = raw[2:]          # centre the bounding box vertically (17..62)
yy, xx = np.mgrid[0:H, 0:W]

# --- rim regrade: tail third pink
edge = np.zeros((H, W), bool)
op = src != T
for d in (1, 2):
    e = np.zeros((H, W), bool); e[d:, :] = ~op[:-d, :]; edge |= e
rim = op & edge & (yy < 30)
for (y, x) in np.argwhere(op & (xx >= 96) & (yy <= 40)):
    c = int(src[y, x])
    if c in (9, 8) and (rim[y, x] or x >= 128):
        zone = (x - 96) / 12.0
        if zone >= 1 or ((x + y) % 2 == 0 and zone > 0.35) or ((x + 2 * y) % 4 == 0):
            src[y, x] = 16 if c == 9 else 15
    elif c in (11, 12, 13) and x >= 128:
        src[y, x] = 15
# --- stray teal / white outline bits on the underside read as specks against the sky: fold them into the outline
for (y, x) in np.argwhere(op & (yy >= 28) & (yy <= 43)):
    if int(src[y, x]) in (10, 11, 12, 13) and not (56 <= x <= 84 and y >= 40):
        src[y, x] = 1
for (y, x) in ((43, 53), (43, 54)):
    src[y, x] = 1
src[49, 57] = 4; src[57, 67] = 4            # lone bright pixels on the far fin
src[62, 81] = T; src[62, 83] = T            # two detached outline pixels under the fin tip
op = src != T
# --- extra star speckles on the back
rng = random.Random(7)
stars = [(44, 23, 9), (57, 25, 13), (71, 23, 9), (80, 26, 16), (88, 23, 9), (97, 25, 9), (104, 27, 13), (112, 26, 9),
         (37, 25, 9), (66, 28, 8), (93, 28, 8), (120, 27, 16)]
for x, y, c in stars:
    if src[y, x] != T and src[y - 1, x] != T and src[y - 2, x] != T:
        src[y, x] = c
for x, y in ((71, 23), (97, 25)):                       # two slightly bigger "stars"
    for ddx, ddy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if src[y + ddy, x + ddx] in (2, 3, 4): src[y + ddy, x + ddx] = 6

# --- layers: far fin / near fin / body
split = {44: 60, 45: 59, 46: 61, 47: 61, 48: 62, 49: 63, 50: 64, 51: 64}
fin_rows = yy >= 44
cut = np.array([split.get(y, 65) for y in range(H)])[:, None]
body_keep = (yy <= 43) | ((yy == 44) & (xx >= 73))
far = op & fin_rows & ~body_keep & (xx < cut)
near = op & fin_rows & ~body_keep & (xx >= cut)
L_far = np.where(far, src, T); L_near = np.where(near, src, T); L_body = np.where(far | near, T, src)

ys = np.arange(H, dtype=float); xs = np.arange(W, dtype=float)
fy = np.clip((ys - 44) / 18.0, 0, 1.2)
tx = np.clip((xs - 84) / 63.0, 0, 1.1)
hx = np.clip((66 - xs) / 54.0, 0, 1.1)


def shift_rows(a, d):
    out = np.full_like(a, T)
    for y in range(a.shape[0]):
        k = int(round(d[y]))
        if k == 0: out[y] = a[y]
        elif k > 0: out[y, k:] = a[y, :-k]
        else: out[y, :k] = a[y, -k:]
    return out


def shift_cols(a, d):
    return shift_rows(a.T, d).T


def frame(t):
    ph = 2 * math.pi * t / N
    und = 7.5 * tx ** 1.8 * np.sin(ph - 2.0 * tx) - 1.0 * hx ** 1.5 * np.sin(ph + 0.9)
    b = shift_cols(L_body, und)
    f1 = shift_cols(shift_rows(L_near, 3.2 * fy ** 1.3 * np.sin(ph - 1.2 - 0.8 * fy)), und)
    f2 = shift_cols(shift_rows(L_far, 2.6 * fy ** 1.3 * np.sin(ph - 2.1 - 0.8 * fy)), und)
    return over(over(f2, b), f1)


frames = [frame(t) for t in range(N)]
if __name__ == '__main__':
    report('whale', frames)
    print('  opaque px per frame (src %d):' % int(op.sum()), sorted(set(int((f != T).sum()) for f in frames)))
    sheet(frames, S + '/whale_sheet.png', scale=2, cols=4, bg=1)
    sheet([src, frames[0], frames[4], frames[8], frames[12], np.where(far, 15, np.where(near, 12, np.where(op, 3, T))).astype(np.int16)],
          S + '/whale_zoom.png', scale=5, cols=2, bg=1)
    gif(frames, S + '/whale.gif', scale=3, ms=120)
    if '--write' in sys.argv:
        write_anim('whale', frames); print('written')
