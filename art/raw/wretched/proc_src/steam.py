import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
from smoke import cover
import math
W,H,N=32,64,8
rng=np.random.RandomState(23)
K=14           # puff templates, each re-emitted every N frames
LIFE=24        # frames a puff lives (3 generations alive at once)
t0=(np.arange(K)*N/K+rng.rand(K)*0.3)%N       # emission phase, evenly spread
side=rng.choice([-1,1],K); drift=(0.3+rng.rand(K)*0.7)*side
wob=rng.rand(K)*2*math.pi; sz=0.8+rng.rand(K)*0.4; x0=(rng.rand(K)-0.5)*3
life=np.where(np.arange(K)%3==0,24,np.where(np.arange(K)%3==1,17,12))
frames=[]
for f in range(N):
    den=np.zeros((H,W)); hf=-np.ones((H,W)); sh=np.zeros((H,W))
    L=np.array([-0.55,-0.6,0.58]); L/=np.linalg.norm(L)
    for k in range(K):
        for g in range(LIFE//N+1):
            age=(f-t0[k])%N+N*g
            if age>=life[k]: continue
            u=age/LIFE; ul=age/life[k]
            y=62-(58*(1-(1-u)**1.6))                       # fast at the grate, slowing as it rises
            x=15.5+x0[k]*(1-u)*min(1,age/2)+drift[k]*7*u**1.5+math.sin(wob[k]+u*5)*2.5*u
            r=(1.8+6.0*u**0.8)*sz[k]
            strength=min(1.2,(1-ul)**0.8*1.5)*(1-0.62*u**0.7)
            for yy in range(max(0,int(y-r-1)),min(H,int(y+r+2))):
                for xx in range(max(0,int(x-r-1)),min(W,int(x+r+2))):
                    dx=(xx-x)/r; dy=(yy-y)/r; d2=dx*dx+dy*dy
                    if d2<1:
                        z=math.sqrt(1-d2)
                        den[yy,xx]=max(den[yy,xx],(1-d2)**0.8*strength)
                        h=z*r*strength
                        if h>hf[yy,xx]: hf[yy,xx]=h; sh[yy,xx]=dx*L[0]+dy*L[1]+z*L[2]
    for yy in range(58,64):      # constant vent plume at the anchor
        for xx in range(13,19):
            d2=((xx-15.5)/2.6)**2+((yy-63.5)/5.5)**2
            if d2<1: den[yy,xx]=max(den[yy,xx],1.0); hf[yy,xx]=max(hf[yy,xx],0.1); sh[yy,xx]=max(sh[yy,xx],0.5-(xx-14)*0.2)
    out=-np.ones((H,W),int)
    for y in range(H):
        for x in range(W):
            c=den[y,x]
            if c<=0 or not cover(c+0.05,x,y): continue
            lv=sh[y,x]*0.6+c*0.5+(BAYER4[y%4,x%4]-0.5)*0.15
            out[y,x]=16 if lv>0.80 else (15 if lv>0.42 else 14)
    out[:, :1]=-1; out[:, -1:]=-1; out[:1]=-1
    frames.append(out)
if __name__=='__main__':
    sheet(frames,S+'prev_steam.png',5,8)
    print(diffs(frames))
    for f in frames:
        ys,xs=np.nonzero(f>=0); print(xs.min(),xs.max(),ys.min(),ys.max(),(f>=0).sum(), ''.join('#' if v>=0 else '.' for v in f[63]))
    import pickle; pickle.dump(frames,open(S+'steam.pkl','wb'))
