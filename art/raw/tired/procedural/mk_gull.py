"""gull: 8-frame flap loop, 32x24, flying right. Hand-pixelled poses (body template + wing pose tables)."""
import sys
import numpy as np
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plib import *

N = 8; W, H = 32, 24
C = {'W': 9, 'L': 8, 'M': 7, 'D': 6, 'V': 5, 'P': 16, 'Q': 15, 'R': 14, 'E': 2}
FAR = {'W': 'M', 'P': 'M', 'L': 'M', 'M': 'D', 'D': 'V', 'Q': 'D'}

BODY = [(-2, 20, "LWW"),
        (-1, 12, "MLLLLLLLWWEWQR"),
        (0, 9, "DMLLLLLLLLLLLWWQ"),
        (1, 12, "MMPPPPPPMM")]

# near-wing poses, rows = (dy, x0, pixels) relative to the shoulder (x=17, y=back row). Leading edge on the right.
POSES = {
    'U': [(-10, -5, "M"), (-9, -5, "MW"), (-8, -5, "PMW"), (-7, -4, "PPW"), (-6, -4, "PPPW"), (-5, -3, "PPW"),
          (-4, -3, "PPPW"), (-3, -2, "PPW"), (-2, -2, "PPPW"), (-1, -1, "PPPW"), (0, -2, "PPPPW")],
    'UM': [(-6, -7, "MW"), (-5, -7, "PPW"), (-4, -6, "PPPW"), (-3, -5, "PPPW"), (-2, -4, "PPPPW"), (-1, -3, "PPPPW"),
           (0, -3, "PPPPPW")],
    'M': [(-1, -7, "MLLLLLWW")],
    'DM': [(0, -3, "MWWWW"), (1, -3, "MWWWW"), (2, -4, "MWWW"), (3, -4, "MWWW"), (4, -5, "MWW"), (5, -6, "DMW"),
           (6, -6, "DM")],
    'D': [(0, -2, "MWWW"), (1, -2, "MWWW"), (2, -3, "MWWW"), (3, -3, "MWWW"), (4, -3, "MWW"), (5, -4, "MWW"),
          (6, -4, "MWW"), (7, -4, "MW"), (8, -5, "DMW"), (9, -5, "DM")],
    'R1': [(0, -2, "MWWW"), (1, -3, "MWWW"), (2, -4, "MWWW"), (3, -5, "MWW"), (4, -6, "MWW"), (5, -7, "MWW"),
           (6, -8, "DMW"), (7, -8, "DM")],
    'R2': [(-1, -4, "LLLWW"), (0, -7, "MWWW"), (1, -9, "MWW"), (2, -10, "DM")],
    'R3': [(-5, -9, "MMP"), (-4, -8, "MPPPW"), (-3, -6, "PPPPW"), (-2, -4, "PPPW"), (-1, -3, "PPPPW"), (0, -3, "PPPPPW")],
}
ORDER = ['U', 'UM', 'M', 'DM', 'D', 'R1', 'R2', 'R3']
BY = [13, 13, 12, 12, 12, 12, 12, 13]


def put(a, rows, ox, oy, remap=None):
    for dy, x0, s in rows:
        for i, ch in enumerate(s):
            if ch == '.': continue
            if remap: ch = remap.get(ch, ch)
            y, x = oy + dy, ox + x0 + i
            if 0 <= y < H and 0 <= x < W:
                a[y, x] = C[ch]


def frame(t):
    a = np.full((H, W), T, np.int16)
    by = BY[t]; pose = POSES[ORDER[t]]
    put(a, pose, 17 + 2, by - 1, FAR)        # far wing, behind the body
    put(a, BODY, 0, by)
    put(a, pose, 17, by - 1)                 # near wing
    return a


frames = [frame(t) for t in range(N)]
if __name__ == '__main__':
    report('gull', frames)
    sheet(frames, S + '/gull_sheet.png', scale=12, cols=4, bg=1)
    sheet(frames, S + '/gull_small.png', scale=3, cols=8, bg=1, labels=False)
    gif(frames, S + '/gull.gif', scale=8, ms=90)
    if '--write' in sys.argv:
        write_anim('gull', frames); print('written')
