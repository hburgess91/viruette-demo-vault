#!/usr/bin/env python3
"""Procedural 8-frame jellyfish pulse loops rigged from the approved first frames.
Frame 0 = relaxed/widest (beat), bell contracts over frames 0-2, relaxes slowly 3-7; tentacles follow with a depth-dependent delay."""
import sys, math; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
N=8
CC=[0.0,0.55,1.0,0.9,0.7,0.48,0.27,0.1]
def c_at(t):
    t%=N; i=int(math.floor(t)); f=t-i; a,b=CC[i],CC[(i+1)%N]
    f=f*f*(3-2*f); return a+(b-a)*f
def jelly(path,top,rim,k0,k1,ext,lag,ly,wave,cxo=0.0):
    src=load(path); H,W=src.shape[:2]; op=src[...,3]>0
    xs=np.nonzero(op[top:rim+1].any(0))[0]; cx=(xs.min()+xs.max())/2.0+cxo
    bot=int(np.nonzero(op.any(1))[0].max()); H0=rim-top+1; TL=bot-rim
    frames=[]
    for t in range(N):
        c=CC[t]; out=np.zeros_like(src)
        e=int(round(ext*c)); Hb=H0+e
        # ---- tentacles first (bell is drawn over their attachment)
        Lt=TL*(1+ly*c_at(t-lag*0.6)); 
        for y in range(rim+1,min(H,int(rim+1+math.ceil(Lt)))):
            d=(y-rim-1)/max(1.0,Lt-1)            # 0 at the bell, 1 at the tips
            sy=rim+1+int(round(d*(TL-1)))
            if sy>bot: continue
            s=1-k1*c_at(t-lag*d)                  # width follows the bell, late
            dxw=wave*d*math.sin(2*math.pi*(t/N)-math.pi*1.0*d)
            row=[x for x in range(W) if op[sy,x]]
            row.sort(key=lambda x:abs(x-cx))      # centre outwards: outer strands win
            for x in row:
                nx=int(round(cx+(x-cx)*s+dxw))
                if 0<=nx<W: out[y,nx]=src[sy,x]
        # ---- bell
        for j in range(Hb):
            y=rim-Hb+1+j
            sy=top+int(round(j*(H0-1)/max(1,Hb-1))); r=(sy-top)/(H0-1)
            k=c*(k0+(k1-k0)*r**1.5)
            row=[x for x in range(W) if op[sy,x]]
            if not row: continue
            Wr=max(abs(x-cx) for x in row)
            row.sort(key=lambda x:abs(x-cx))
            out[y]=0
            for x in row:
                v=abs(x-cx)/Wr; g=1.5*v-0.5*v**3          # squeeze the middle, keep the rim pixels
                nx=int(round(cx+math.copysign(abs(x-cx)-k*Wr*g,x-cx)))
                if 0<=y<H and 0<=nx<W: out[y,nx]=src[sy,x]
        frames.append(out)
    return frames
A=jelly(R+'_first/jelly_a_f0.png',top=8,rim=23,k0=0.05,k1=0.24,ext=2,lag=3.0,ly=0.0,wave=1.0)
B=jelly(R+'_first/jelly_b_f0.png',top=10,rim=21,k0=0.04,k1=0.24,ext=1,lag=2.5,ly=0.0,wave=0.8)
if __name__=='__main__':
    for n,f in(('jelly_a',A),('jelly_b',B)):
        stats(f,n); check(f,n); sheet(f,S+f'p_{n}_rig.png',5 if n=='jelly_a' else 7,8)
        if 'save' in sys.argv: save(f,n); print('saved',n)
