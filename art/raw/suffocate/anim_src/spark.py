"""spark: 6-frame play-once burst, 16x16, centred on the 2x2 block (7..8, 7..8).
0 ignition flash, 1 full star-burst with two jagged arcs, 2 burst breaks into flying sparks, 3-5 sparks fall, cool
(white -> acid green -> dark green) and die.  Hand-placed flash + deterministic ballistic particles."""
from lib import *
import math
W = H = 16
def blank(): return np.zeros((H, W, 4), np.uint8)
def put(a, x, y, c):
    if 0 <= x < W and 0 <= y < H: a[y, x] = c
def pts(a, s, c):
    for x, y in s: put(a, x, y, c)
# ---- frame 0: ignition
f0 = blank()
pts(f0, [(7, 7), (8, 7), (7, 8), (8, 8)], S5)
pts(f0, [(7, 6), (9, 7), (8, 9), (6, 8)], S4)
pts(f0, [(6, 6), (9, 9)], N3)
pts(f0, [(9, 6), (6, 9)], N2)
# ---- frame 1: star-burst + arcs
f1 = blank()
pts(f1, [(7, 7), (8, 7), (7, 8), (8, 8), (7, 6), (8, 6), (7, 9), (8, 9), (6, 7), (6, 8), (9, 7), (9, 8)], S5)       # fat core
pts(f1, [(7, 5), (8, 10), (5, 8), (10, 7), (7, 4), (8, 11), (4, 8), (11, 7)], S5)                                 # pinwheel rays
pts(f1, [(8, 5), (7, 10), (5, 7), (10, 8), (6, 6), (9, 9), (9, 6), (6, 9)], S4)
pts(f1, [(7, 3), (8, 12), (3, 8), (12, 7)], N3)
pts(f1, [(5, 5), (10, 10), (10, 5), (5, 10)], N3)
pts(f1, [(4, 4), (11, 11), (11, 4), (4, 11)], N2)
pts(f1, [(12, 4), (13, 3), (13, 2)], S4); pts(f1, [(14, 2)], N2)                                                  # jagged arc up-right
pts(f1, [(3, 5), (2, 5), (1, 4)], S4); pts(f1, [(1, 3)], N2)                                                      # jagged arc left
pts(f1, [(7, 2), (8, 13), (2, 8), (13, 7)], N1)
# ---- sparks: hand-placed ballistic paths, positions at frames 2,3,4,5 (None = burnt out)
PATHS = [[(4, 4), (3, 5), (2, 8), (2, 12)],        # up-left, long faller
         [(7, 3), (7, 4), (6, 7), None],           # up
         [(11, 3), (12, 4), (13, 7), (13, 11)],    # up-right, long faller
         [(12, 7), (13, 9), (14, 12), None],       # right
         [(10, 10), (11, 12), (11, 14), None],     # down-right
         [(5, 10), (4, 12), None, None],           # down-left
         [(3, 8), (2, 10), (1, 13), (1, 15)],      # left, long faller
         [(8, 11), (8, 13), (9, 15), None]]        # down
def step(a, b):
    """unit step from a towards b (for a 1px tail)"""
    dx, dy = b[0] - a[0], b[1] - a[1]; m = max(abs(dx), abs(dy), 1)
    return int(round(dx / m)), int(round(dy / m))
f2 = blank()
pts(f2, [(7, 7), (8, 8)], S4); pts(f2, [(8, 7), (7, 8)], N2)                    # dying core
for i, p in enumerate(PATHS):
    x, y = p[0]; dx, dy = step((x, y), (7.5, 7.5))                             # streak pointing back at the centre
    put(f2, x + 2 * dx, y + 2 * dy, N2); put(f2, x + dx, y + dy, N3 if i % 2 else S4); put(f2, x, y, S5)
f3 = blank()
for i, p in enumerate(PATHS):
    x, y = p[1]; dx, dy = step(p[1], p[0]); put(f3, x + dx, y + dy, N2); put(f3, x, y, S5 if i % 3 else S4)
f4 = blank()
for i, p in enumerate(PATHS):
    if p[2]:
        x, y = p[2]; dx, dy = step(p[2], p[1]); put(f4, x + dx, y + dy, N1); put(f4, x, y, N3 if i % 2 == 0 else S4)
f5 = blank()
for i, p in enumerate(PATHS):
    if p[3]: put(f5, p[3][0], p[3][1], N2 if i == 0 else N1)
frames = [img(f) for f in (f0, f1, f2, f3, f4, f5)]
for i, f in enumerate(frames): f.save(SCR + "out/spark_%02d.png" % i); print(i, check(f), int((arr(f)[..., 3] > 0).sum()), "px")
sheet(frames, SCR + "sheet_spark.png", 12, 6); gif(frames + [img(blank())] * 4, SCR + "spark.gif", 12, 70)
bg = [Image.new("RGBA", (W, H), K1) for _ in frames]
for b, f in zip(bg, frames): b.alpha_composite(f)
sheet(bg, SCR + "sheet_spark_dark.png", 12, 6)
