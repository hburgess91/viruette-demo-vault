"""palmsway: 8-frame loop warped from the approved static palm.png (trunk base fixed, crown sways)."""
import sys, math
import numpy as np
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plib import *

N = 8
src = load(SPR + '/palm.png')
H, W = src.shape
yy, xx = np.mgrid[0:H, 0:W].astype(float)
CX, CY = 28.0, 44.0          # crown centre

# trunk = the column of pixels that runs from the crown to the base
tx = np.interp(np.arange(H), [50, 60, 80, 100, 127], [26.5, 27.5, 29.8, 31.8, 32.5])
trunk = np.zeros((H, W), bool)
for y in range(50, H):
    for x in range(W):
        if abs(x - tx[y]) <= 3.6 and src[y, x] != T:
            trunk[y, x] = True
tsrc = np.where(trunk, src, T)
fsrc = np.where(trunk, T, src)

wy = np.clip((127 - np.arange(H)) / 75.0, 0, 1) ** 2.5     # trunk flex weight: 0 at the base, 1 from y<=52 up
ys = np.arange(H, dtype=float); xs = np.arange(W, dtype=float)
up = np.clip((CY - ys) / 25.0, 0, 1.2)          # rows above the crown
dn = np.clip((ys - CY) / 32.0, 0, 1.2)          # hanging leaflets below the crown
sx = (xs - CX) / 26.0                            # signed distance from the crown, columns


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
    """Pure row/column shears: every source pixel survives exactly once, so no sizzle in the leaflet combs."""
    ph = 2 * math.pi * t / N
    top = 1.5 * math.sin(ph)                      # crown moves 0,+1,+2,+1,0,-1,-2,-1
    tr = shift_rows(tsrc, top * wy)
    dx = top * np.minimum(1.0, wy * 0 + 1) + 1.4 * up * np.sin(ph - 0.5) + 2.2 * dn ** 1.2 * np.sin(ph - 1.3)
    dy = 1.6 * sx * np.sin(ph - 0.7 - 0.5 * np.abs(sx)) + 0.7 * sx ** 2 * np.cos(ph - 0.3)
    fr = shift_cols(shift_rows(fsrc, dx), dy)
    return over(fr, tr)


frames = [despeck(frame(t)) for t in range(N)]
if __name__ == '__main__':
    report('palmsway', frames)
    for f in frames:
        assert (f[100:] == src[100:]).all(), 'trunk base moved'
    sheet([src] + frames, S + '/palm_sheet.png', scale=4, cols=9)
    sheet([src, frames[0], frames[2], frames[6]], S + '/palm_zoom.png', scale=6, cols=4)
    gif(frames, S + '/palm.gif', scale=4, ms=120)
    if '--write' in sys.argv:
        write_anim('palmsway', frames); print('written')
