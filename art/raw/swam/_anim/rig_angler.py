#!/usr/bin/env python3
"""Procedural 8-frame angler loop rigged from the approved frame (art/raw/swam/_first/angler_f0.png).
tail sweep (foreshorten + shear + 1-step shade), jaw hinge, lure pendulum + glow levels, chin barbels sway."""
import sys, math; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
src=load(R+'_first/angler_f0.png'); H,W=src.shape[:2]
IDX={tuple(p):i for i,p in enumerate(PAL)}
def idx(px): return IDX[tuple(int(v) for v in px[:3])]
N=8
JAW=[0,1,2,2,1,1,0,0]
GLOW=[3,3,2,1,0,0,1,2]
def frame(t):
    ph=2*math.pi*t/N
    th=math.sin(ph)                      # tail lateral angle: + towards viewer
    s=1-0.36*abs(th)**1.2                # tail foreshortening
    sh=1.6*math.sin(ph-math.pi/3)        # tail tip vertical shear (lagging)
    A=2.0*math.sin(ph-math.pi/4)         # lure swing
    B=1.3*math.sin(ph-math.pi/2)         # barbel sway
    a=JAW[t]; g=GLOW[t]
    out=np.zeros_like(src)
    op=src[...,3]>0
    # ---- static body (everything not in a moving part)
    def is_tail(x,y): return x<=16
    def is_lure(x,y): return x>=50 and y<=19
    def is_jaw(x,y): return x>=41 and y>=(23 if x>=50 else 25 if x==49 else 26)
    for y in range(H):
        for x in range(W):
            if op[y,x] and not(is_tail(x,y) or is_lure(x,y) or is_jaw(x,y)): out[y,x]=src[y,x]
    # ---- tail: pivot column 17, forward map from pivot outwards so the outline wins
    for x in range(16,-1,-1):
        d=17-x; nx=17-int(round(d*s)); dy=int(round(sh*d/12.0))
        for y in range(H):
            if not op[y,x]: continue
            c=idx(src[y,x])
            if x<=13:
                if th>0.9 and c in(2,3,4): c+=1
                elif th<-0.9 and c in(3,4,5): c-=1
            ny=y+dy
            if 0<=ny<H and 0<=nx<W: out[ny,nx]=C(c)
    # ---- jaw (+ barbels riding on it)
    for y in range(H):
        for x in range(41,W):
            if not op[y,x] or not is_jaw(x,y) or is_lure(x,y): continue
            dy=int(round(a*(x-40)/12.0)); dx=0
            if y>=37:                                   # each chin barbel rides rigidly on its root column
                dy=int(round(a*((44 if x<=46 else 48)-40)/12.0))
                if y>=39 and abs(B)>0.6: dx=1 if B>0 else -1
            out[y+dy,x+dx]=src[y,x]
    # small rear ventral fin tip
    # ---- lure: pendulum shear below the top of the stalk, glow level by palette
    halo=[]
    for y in range(H):
        for x in range(50,W):
            if not op[y,x] or not is_lure(x,y): continue
            gy=max(0.0,min(1.0,(y-5)/14.0))**1.3
            nx=x+int(round(A*gy)); c=idx(src[y,x])
            if y>=13:
                if g==3:
                    if c==6: c=7
                    elif c==7: c=17
                    halo.append((y,nx))
                elif g==1:
                    if c==17: c=8
                    elif c==7: c=6
                elif g==0:
                    c={17:7,7:6,6:5,5:4}.get(c,c)
            out[y,nx]=C(c)
    if g==3:
        for (y,x) in halo:
            if y<15: continue
            for dy,dx in((0,1),(0,-1),(1,0)):
                yy,xx=y+dy,x+dx
                if out[yy,xx,3]==0 and (xx+yy)%2==0: out[yy,xx]=C(6)
    return out
fr=[frame(t) for t in range(N)]
if __name__=='__main__':
    stats(fr,'angler'); check(fr,'angler')
    sheet(fr,S+'p_angler_rig.png',7,4); onion(fr,S+'on_angler.png')
    if 'save' in sys.argv: save(fr,'angler'); print('saved')
