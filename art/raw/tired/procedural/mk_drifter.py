"""drifter: 16-frame weightless loop built from the approved drifter_00 frame.
Two layers (hair under body), each moved only by integer row/column shears + a whole-figure bob,
so every source pixel survives exactly once per frame: no sizzle, no colour or proportion change."""
import sys, math
import numpy as np
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plib import *

N = 16
src = load(S + '/orig/drifter_00.png')
H, W = src.shape
yy, xx = np.mgrid[0:H, 0:W]

hair = (src != T) & (((src <= 6) & (((yy >= 24) & (xx <= 27)) | ((yy >= 36) & (xx <= 47))))
                     | ((src == 7) & ((xx <= 18) | ((yy >= 36) & (xx <= 28)))))
hsrc = np.where(hair, src, T)
bsrc = np.where(hair, T, src)

ys = np.arange(H, dtype=float); xs = np.arange(W, dtype=float)
hy = np.clip((ys - 30) / 19.0, 0, 1.2)           # down the hair
hx = np.clip((xs - 28) / 18.0, 0, 1.2)           # along the trailing strands
ay = np.clip((23 - ys) / 10.0, 0, 1.2)           # up the raised arms
lx = np.clip((xs - 52) / 33.0, 0, 1.2)           # along the legs to the feet
rx = (xs - 48) / 38.0                            # head (-1) .. feet (+1)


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
    rock = 1.0 * rx * np.sin(ph - 0.5)
    # hair: seaweed sway travelling from the scalp to the tips, strand ends lifting and sinking
    h = shift_rows(hsrc, 3.0 * hy ** 1.2 * np.sin(ph - 0.6 - 1.6 * hy))
    h = shift_cols(h, rock + 1.9 * hx * np.sin(ph - 2.0 - 1.0 * hx))
    # body: raised arms drift sideways, legs trail in a slow wave towards the feet
    b = shift_rows(bsrc, 2.0 * ay ** 1.2 * np.sin(ph - 2.2))
    b = shift_cols(b, rock + 2.8 * lx ** 1.2 * np.sin(ph - 1.0 - 1.4 * lx))
    f = over(h, b)
    bob = int(round(2.0 * math.sin(ph)))
    return shift_cols(f, np.full(W, float(bob)))


frames = [despeck(frame(t)) for t in range(N)]
if __name__ == '__main__':
    report('drifter', frames)
    n0 = int((src != T).sum())
    print('  opaque px per frame (src %d):' % n0, [int((f != T).sum()) for f in frames])
    sheet(frames, S + '/drifter_sheet.png', scale=4, cols=4)
    sheet([src, frames[0], frames[4], frames[8], frames[12], np.where(hair, src, T)], S + '/drifter_zoom.png', scale=6, cols=2)
    gif(frames, S + '/drifter.gif', scale=4, ms=110)
    if '--write' in sys.argv:
        write_anim('drifter', frames); print('written')
