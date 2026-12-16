"""figure_c: 8-frame loop built from the approved 4-frame set (the 4-frame figure_c_00..03, kept in src/).  Slow pendulum sway (row shear, arms lag one frame) + head jerk on frames 5-6."""
from lib import *
import math
P = [arr(load(SRC + "figure_c_%02d.png" % i)) for i in range(4)]
H, W = 96, 48
HIP, TOP, SH = 62, 18, 43            # sway pivots at the hips; arms separate from the torso from row SH down
HEADCUT = 36                          # rows <= HEADCUT come from a head pose frame
def f(row): return 0.0 if row >= HIP else ((HIP - row) / (HIP - TOP)) ** 1.25
def sway(t): return 2.0 * math.sin(2 * math.pi * t / 8)
POSE = [0, 0, 0, 0, 0, 3, 2, 0]      # frame 5: head snaps right; frame 6: lunges left/up, enlarged; 7: back
def rnd(v): return int(math.floor(v + 0.5))
def part_masks(a):
    """split rows >= SH into left arm / torso+legs / right arm by runs"""
    op = a[..., 3] > 0; lab = np.zeros((H, W), int)   # 0 body, 1 left arm, 2 right arm
    for y in range(SH, 83):
        xs = np.where(op[y])[0]
        if not len(xs): continue
        runs = []; s = xs[0]; p = xs[0]
        for x in xs[1:]:
            if x != p + 1: runs.append((s, p)); s = x
            p = x
        runs.append((s, p))
        for (s, e) in runs:
            if e < 19: lab[y, s:e + 1] = 1
            elif s > 29 and e > 31: lab[y, s:e + 1] = 2
    return lab
def build(t):
    a = P[0].copy(); pose = POSE[t]
    if pose: a[:HEADCUT + 1] = P[pose][:HEADCUT + 1]
    lab = part_masks(a); out = np.zeros_like(a)
    s = sway(t); sl = sway(t - 1.2)                  # arms lag
    for y in range(H):
        o = rnd(s * f(y))
        if pose and y <= HEADCUT: o = rnd(s * f(HEADCUT + 1))      # jerk head rides rigidly on the shoulders
        for x in range(W):
            if not a[y, x, 3]: continue
            oo = o
            if lab[y, x]:
                oo = rnd(s * f(SH)) + rnd(sl * 0.5 * max(0, y - SH - 4) / 36.0)
                if t == 5 and y >= 70: oo += -1 if lab[y, x] == 1 else 1     # fingers flick out with the jerk
            nx = x + oo
            if 0 <= nx < W: out[y, nx] = a[y, x]
    return img(out)
frames = [build(t) for t in range(8)]
os.makedirs(SCR + "out", exist_ok=True)
for i, fr in enumerate(frames): fr.save(SCR + "out/figure_c_%02d.png" % i); print(i, check(fr))
print("changed px per step (incl wrap):", mad(frames))
base = arr(frames[0])
for i, fr in enumerate(frames): assert (arr(fr)[83:] == base[83:]).all(), i
sheet(frames, SCR + "sheet_figure_c.png", 4, 8); gif(frames, SCR + "figure_c.gif", 4, 90)
