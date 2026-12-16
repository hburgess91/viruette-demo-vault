"""beacon: 8-frame seamless rotation (45 degrees per frame). Frames 0/2/4/6 are the approved 4-frame set
(front / right / back / left); 1/3/5/7 are hand-authored in-betweens. Base (rows 10-14) and dome outline never change."""
from lib import *
OLD = [arr(load(SRC + "beacon_%02d.png" % i)) for i in range(4)]
ch = "0123456789abcdefg"
def paint(base, rows):
    """rows: {row: string for x=4..11} ('.' keeps the base pixel)"""
    a = base.copy()
    for y, s in rows.items():
        for i, c in enumerate(s):
            if c != ".": a[y, 4 + i] = PAL[ch.index(c)] + (255,)
    return a
# interior cells x=4..11.  4/5/6 = burgundy ramp, b/c = cold white core, 3/7 = lamp stem (kept from the base with '.')
F1 = {2: ".556666.", 3: "5566bcc6", 4: "5566ccc6", 5: "5566ccc6", 6: "5566bcc6", 7: "556..666", 8: "556..666", 9: "556...6."}   # 45: front-right
F3 = {2: ".444455.", 3: "45444556", 4: "44444566", 5: "44444566", 6: "44444566", 7: "444..566", 8: "444..556", 9: "444...5."}   # 135: back-right, glow through the glass
def mirror(a):
    m = a.copy(); m[2:10, 4:12] = a[2:10, 4:12][:, ::-1]
    for (y, x) in ((7, 7), (7, 8), (8, 7), (8, 8), (9, 7), (9, 8), (9, 9), (9, 11), (2, 4), (2, 11)): m[y, x] = OLD[2][y, x]   # stem + outline corners stay put
    return m
f1 = paint(OLD[0], F1); f3 = paint(OLD[2], F3)
seq = [OLD[0], f1, OLD[1], f3, OLD[2], mirror(f3), OLD[3], mirror(f1)]
frames = [img(a) for a in seq]
for i, f in enumerate(frames):
    assert (arr(f)[10:] == OLD[0][10:]).all(); f.save(SCR + "out/beacon_%02d.png" % i); print(i, check(f))
print("changed px per step (incl wrap):", mad(frames))
sheet(frames, SCR + "sheet_beacon.png", 12, 8); gif(frames, SCR + "beacon.gif", 12, 80)
