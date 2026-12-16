import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
import math
N=16; M=4
old=rgba_to_idx(load(SP+'mirrorball_00.png')) if not os.path.exists(S+'mirrorball_old00.png') else rgba_to_idx(load(S+'mirrorball_old00.png'))
mask=old>=0
cx=cy=15.5; RAD=14.3
NB=11; bandh=math.pi/NB
counts={0:24,1:24,2:20,3:16,4:12,5:4}
rng=np.random.RandomState(7)
rowoff=rng.rand(NB)*2*math.pi
tilt={}; tval={}
for b in range(NB):
    n=counts[abs(b-NB//2)]; per=n//M
    tilt[b]=(rng.rand(per,2)-0.5)*0.30
    tval[b]=rng.rand(per)
RAMP=[2,3,4,5,6,7,8,9,11,12]   # dark wine -> pale yellow (skips muddy d8b84a)
hots=[(-0.42,-0.38,1.0),(0.30,-0.10,0.9),(-0.10,0.30,0.8),(0.55,0.35,0.6)]
hots=[(np.array(h[:2]),h[2]) for h in hots]
def norm(v): return v/np.linalg.norm(v)
Lmain=norm(np.array([-0.5,-0.6,0.62]))
frames=[]
RAMP=[1,2,3,4,5,6,7,8,9,11,12]
COLD=[13,14,15,16,12]
hots=[(np.array([-0.40,-0.36]),1.0,0),(np.array([0.28,-0.08]),0.95,0),(np.array([-0.08,0.33]),0.8,0),(np.array([0.42,0.24]),0.7,0),(np.array([-0.50,0.12]),0.6,0),(np.array([0.08,-0.47]),0.7,0)]
def tile_at(x,y,rot):
    nx=(x-cx)/RAD; ny=(y-cy)/RAD
    r2=nx*nx+ny*ny
    if r2>=1: return None
    nz=math.sqrt(1-r2)
    lat=math.asin(ny)
    b=min(NB-1,int((lat+math.pi/2)/bandh))
    n=counts[abs(b-NB//2)]; w=2*math.pi/n
    k=math.floor((math.atan2(nx,nz)-rot+rowoff[b])/w)
    return b,k
def tile_val(b,k,rot):
    n=counts[abs(b-NB//2)]; w=2*math.pi/n
    lc=(k+0.5)*w+rot-rowoff[b]
    pc=(b+0.5)*bandh-math.pi/2
    lc=max(-math.pi/2,min(math.pi/2,lc))
    t=tilt[b][k%(n//M)]
    Nt=norm(np.array([math.cos(pc)*math.sin(lc)+t[0], math.sin(pc)+t[1], math.cos(pc)*math.cos(lc)]))
    r=tval[b][k%(n//M)]
    v=0.33+0.30*max(0,Nt@Lmain)+0.40*(r-0.5)
    if r<0.12: v=0.12
    g=0; cold=0
    for d,inten,c in hots:
        dist=np.hypot(Nt[0]-d[0],Nt[1]-d[1])
        gg=inten*max(0,1-dist/0.17)
        if gg>g: g=gg; cold=c
    if Nt[2]<0.3: g=0
    return v,g,cold
for f in range(N):
    rot=f/N*(2*math.pi/M)
    out=old.copy()
    for y in range(2,30):
        for x in range(32):
            if not mask[y,x]: continue
            t=tile_at(x,y,rot)
            if t is None: out[y,x]=1; continue
            v,g,cold=tile_val(t[0],t[1],rot)
            tb=tile_at(x,y+1,rot); tr=tile_at(x+1,y,rot)
            bevel=0
            if tb is None or tb[0]!=t[0]: bevel=2
            elif tr is None or tr!=t: bevel=1
            edge=math.hypot(x-cx,y-cy)/RAD
            if g>0.2:
                if cold:
                    i=int(round(min(1,g/0.7)*(len(COLD)-1)))-bevel
                    out[y,x]=COLD[max(0,i)] ; 
                else:
                    i=6+int(round(min(1,(g-0.2)/0.5)*4))-bevel
                    out[y,x]=RAMP[i]
            else:
                i=int(round(max(0,min(1,v))*8))-bevel
                out[y,x]=RAMP[max(0,i)]
            if edge>0.93: out[y,x]=min(out[y,x],2) if out[y,x]<13 else 1
            elif edge>0.82 and out[y,x]<13: out[y,x]=max(1,out[y,x]-1)
    frames.append(out)
for f in frames: assert ((f>=0)==mask).all()
if __name__=='__main__':
    sheet(frames,S+'prev_mirrorball.png',8,8)
    print(diffs(frames))
    import pickle; pickle.dump(frames,open(S+'mirrorball.pkl','wb'))
