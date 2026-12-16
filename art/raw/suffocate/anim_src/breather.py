"""breather: 8-frame heavy-breathing loop built from the static figure_a.png (frame 0 == figure_a).
Chest fills (right half, then left half widen 1px each), shoulders/arms/head rise 1 then 2 px (torso rows stretch),
head tips at the top of the breath and comes back last.  Rows >= 50 (hips, legs, feet) never change."""
from lib import *
A = arr(load(FIN + "figure_a.png")); H, W = 96, 48
CX = 24                     # split column: x < CX is the left half
#        t: 0  1  2  3  4  5  6  7
ER   = [0, 1, 1, 1, 1, 1, 1, 0]      # chest leads: fills before the shoulders lift, empties while they are still up
EL   = [0, 0, 0, 1, 1, 0, 0, 0]
RISE = [0, 0, 1, 2, 3, 3, 2, 1]      # shoulders / arms / head, px up
TILT = [0, 0, 0, 0, 1, 1, 1, 0]      # head tips at the top of the breath
def is_arm(y, x): return 38 <= y <= 76 and (x <= 16 or x >= 31)
def widen(el, er):
    """shoulders+chest rows 29..43 open about the centre column; arms (down to the hands) are pushed out with them"""
    o = np.zeros_like(A)
    for y in range(H):
        for x in range(W):
            if not A[y, x, 3]: continue
            dx = 0
            if (29 <= y <= 43) or is_arm(y, x): dx = -el if x < CX else er
            if y == 29 and abs(x - CX) < 5: dx = 0      # keep the neck root where it is
            o[y, x + dx] = A[y, x]
        if 29 <= y <= 43 and (el or er):                 # fill the opened centre seam with the body colour
            for x in range(CX - el, CX + er):
                if not o[y, x, 3]: o[y, x] = K0
    return o
def rise(a, r):
    if not r: return a
    o = np.zeros_like(a); Z0, Z1 = 36, 49                # torso rows that stretch
    n = Z1 - Z0 + 1
    for y in range(H):
        for x in range(W):
            armcol = (x <= 16 or x >= 31) and y <= 76
            if armcol: sy = y + r if y + r <= 76 else -1  # arms hang rigidly from the shoulders
            elif y >= 50: sy = y
            elif y < Z0 - r: sy = y + r
            else: sy = Z0 + ((y - (Z0 - r)) * n) // (n + r)
            if 0 <= sy < H and a[sy, x, 3]: o[y, x] = a[sy, x]
    return o
def tilt(a, k, r):
    if not k: return a
    o = a.copy(); top = 14 - r
    o[top:top + 5] = 0
    o[top:top + 5, 1:] = a[top:top + 5, :-1]             # upper half of the head slides 1px: a slight tip
    return o
frames = []
for t in range(8):
    f = tilt(rise(widen(EL[t], ER[t]), RISE[t]), TILT[t], RISE[t]); frames.append(img(f))
assert (arr(frames[0]) == A).all()
for i, f in enumerate(frames):
    assert (arr(f)[76:] == A[76:]).all(); f.save(SCR + "out/breather_%02d.png" % i); print(i, check(f))
print("changed px per step (incl wrap):", mad(frames))
sheet(frames, SCR + "sheet_breather.png", 4, 8); gif(frames, SCR + "breather.gif", 4, 110)
sheet([frames[i] for i in (0, 1, 2, 3, 4, 6)], SCR + "z.png", 8, 6)
