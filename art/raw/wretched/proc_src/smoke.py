import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
import math
W=H=24; N=8
def cover(c,x,y):
    """nested dither patterns: solid / checker / 25% / 12.5% / none"""
    if c>0.72: return True
    if c>0.44: return (x+y)%2==0
    if c>0.20: return x%2==0 and y%2==0
    if c>0.06: return (x%4==0 and y%4==0) or (x%4==2 and y%4==2)
    return False
def puff(seed,Rs,offs,rise,W=24,H=24,cx0=12,cy0=12.5,nl=7,spreadk=None):
    rng=np.random.RandomState(seed)
    ang=(np.arange(nl)/nl+rng.rand(nl)*0.08)*2*math.pi+rng.rand()*6
    dist=0.72+rng.rand(nl)*0.22; size=0.52+rng.rand(nl)*0.22
    blobs=[(0,0,1.0,1.5)]+[(math.cos(a)*d,math.sin(a)*d*0.9,s,0) for a,d,s in zip(ang,dist,size)]
    L=np.array([-0.55,-0.65,0.52]); L/=np.linalg.norm(L)
    frames=[]
    for f in range(len(Rs)):
        Rm=Rs[f]; hf=-np.ones((H,W)); sh=np.zeros((H,W)); den=np.zeros((H,W))
        sp=1.0 if spreadk is None else spreadk[f]
        for bx,by,bs,bias in blobs:
            cx=cx0+bx*Rm*sp; cy=cy0+by*Rm*sp-rise[f]; r=Rm*bs
            for y in range(H):
                for x in range(W):
                    dx=(x-cx)/r; dy=(y-cy)/r; d2=dx*dx+dy*dy
                    if d2<1:
                        z=math.sqrt(1-d2); h=z*r+bias
                        den[y,x]=max(den[y,x],(1-d2)*(0.75+0.25*bs))
                        if h>hf[y,x]: hf[y,x]=h; sh[y,x]=dx*L[0]+dy*L[1]+z*L[2]
        out=-np.ones((H,W),int)
        for y in range(H):
            for x in range(W):
                if hf[y,x]<0: continue
                c=den[y,x]+offs[f]
                if not cover(c,x,y): continue
                lv=sh[y,x]+(BAYER4[y%4,x%4]-0.5)*0.18-max(0,-offs[f])*0.5
                out[y,x]=16 if lv>0.66 else (15 if lv>0.18 else 14)
        if offs[f]>=0.7:   # solid frames: drop 1px nubs
            m=out>=0; p=np.pad(m,1).astype(int)
            nb=sum(np.roll(np.roll(p,dy,0),dx,1) for dy in(-1,0,1) for dx in(-1,0,1))[1:-1,1:-1]-m
            out[m&(nb<3)]=-1
        frames.append(out)
    return frames
frames=puff(5,[2.4,3.5,4.6,5.5,6.1,6.5,6.8,7.0],[1,1,1,1,0.5,0.2,-0.05,-0.38],[0,0.3,0.6,1.0,1.4,1.8,2.2,2.6],spreadk=[0.8,0.85,0.9,0.95,1.0,1.03,1.06,1.08])
if __name__=='__main__':
    sheet(frames,S+'prev_smoke.png',10,8)
    for f in frames:
        ys,xs=np.nonzero(f>=0); print(xs.min(),xs.max(),ys.min(),ys.max(),(f>=0).sum())
    import pickle; pickle.dump(frames,open(S+'smoke.pkl','wb'))
