#!/usr/bin/env python3
"""Procedural 8-frame kelp sway: travelling-wave displacement of the approved frame (inverse nearest-neighbour map,
integer offsets, so every pixel is an original pixel). Bottom 8 rows are copied untouched."""
import sys, math; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
src=load(R+'_first/kelp_f0.png'); H,W=src.shape[:2]; op=src[...,3]>0
N=8; ROOT_ROWS=8
ext=[(int(np.nonzero(op[y])[0].min()),int(np.nonzero(op[y])[0].max())) if op[y].any() else None for y in range(H)]
MARG=[min([min(e[0],W-1-e[1]) for e in ext[max(0,y-2):y+3] if e] or [0]) for y in range(H)]
# smooth the margin limit so the clamp does not kink the stem
MARG=[min(MARG[max(0,y-6):y+7])+0.0 for y in range(H)]
def frame(t):
    out=np.zeros_like(src); ph=2*math.pi*t/N
    for y in range(H):
        if y>=H-ROOT_ROWS: out[y]=src[y]; continue
        u=(H-ROOT_ROWS-1-y)/float(H-ROOT_ROWS-1)          # 0 at the root .. 1 at the tip
        amp=3.0*(u*u*(3-2*u))**0.9                         # sway grows towards the tip
        amp=min(amp,MARG[y])                               # never push a blade off the canvas
        for x in range(W):
            # main sway travels up the stem; a little x-dependent phase makes the blades ripple
            dx=amp*math.sin(ph-2.6*math.pi*u-0.10*(x-16))
            dy=1.0*min(1.0,u*3)*math.sin(ph-2.0*math.pi*u*2.0+0.35*(x-16))
            sy=y-int(round(dy)); sx=x-int(round(dx))
            if not(0<=sy<H-ROOT_ROWS and 0<=sx<W): continue
            out[y,x]=src[sy,sx]
    return out
fr=[frame(t) for t in range(N)]
if __name__=='__main__':
    stats(fr,'kelp'); check(fr,'kelp')
    print('root identical:',all((f[-ROOT_ROWS:]==src[-ROOT_ROWS:]).all() for f in fr))
    print('edge columns used:',[int((f[:,0,3]>0).sum()+(f[:,31,3]>0).sum()) for f in fr],'top row',[int((f[0,:,3]>0).sum()) for f in fr])
    sheet(fr+[src],S+'p_kelp_rig.png',4,9); onion(fr,S+'on_kelp.png')
    if 'save' in sys.argv: save(fr,'kelp'); print('saved')
