import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
import math
W=H=64; N=16; STEP=8; V=2.5            # 8 frames per step, ground speed 2.5 px/frame -> 20 px step, 40 px per loop
GY=61.0                                # y of the ground plane (bottom edge of pixel row 60)
HX=32.0; HIPY=35.5
ST=9.6                                 # stance lasts 9.6 of 16 frames (double support), swing 6.4
src0=rgba_to_idx(load(S+'walker_old00.png')); src3=rgba_to_idx(load(S+'walker_old03.png'))
TP=np.roll(src3,1,0)                   # passing-pose torso moved to bob 0
BOB=[0,0,-1,-1,-1,-1,0,0]
BOOT=[(-2.5,-2.0),(1.5,-2.0),(2.5,0.3),(6.0,1.2),(6.5,3.0),(-2.5,3.0)]   # ankle at (0,0), sole at y=3
HEEL=(-2.5,3.0); TOE=(6.5,3.0)
D=(V*ST-9.0)/2                         # heel lands D ahead of the hip, toe leaves D behind it
def rot(p,th): c,s=math.cos(th),math.sin(th); return (p[0]*c-p[1]*s,p[0]*s+p[1]*c)
def stance(p):
    heel=math.floor(HX+D-V*p+0.5)      # contact point slides back at exactly V px/frame (snapped to the pixel grid)
    ax=heel+2.5; ay=GY-3.0
    if p<1.6:                          # heel strike: pivot on the heel, toe still up
        th=-math.radians(24)*(1-p/1.6)
        r=rot((-HEEL[0],-HEEL[1]),th); return (heel+r[0],GY+r[1]),th
    if p<=5.2: return (ax,ay),0.0
    th=math.radians(50)*((p-5.2)/(ST-5.2))**1.25     # heel peels off: pivot on the toe
    tx=heel+9.0; r=rot((-TOE[0],-TOE[1]),th); return (tx+r[0],GY+r[1]),th
def foot(p):
    """p = phase in frames [0,16). returns ankle (x,y) and pitch (rad, - = toe up)"""
    p%=N
    if p<ST: return stance(p)
    s=(p-ST)/(N-ST)
    (x0,y0),t0=stance(ST-1e-6); (x1,y1),t1=stance(0)
    e=s*s*(3-2*s)
    x=x0+(x1-x0)*(0.5*s+0.5*e); y=y0+(y1-y0)*e-3.2*math.sin(math.pi*s)
    th=t0+(t1-t0)*min(1,s*1.15)**0.9
    return (x,y),th
def capsule(a,p0,p1,r0,r1,val):
    x0,y0=p0; x1,y1=p1; dx,dy=x1-x0,y1-y0; L2=dx*dx+dy*dy or 1e-9
    for y in range(H):
        for x in range(W):
            t=max(0,min(1,((x+0.5-x0)*dx+(y+0.5-y0)*dy)/L2))
            if math.hypot(x+0.5-x0-t*dx,y+0.5-y0-t*dy)<=r0+(r1-r0)*t: a[y,x]=val
def polyfill(a,pts,val):
    for y in range(H):
        for x in range(W):
            px,py=x+0.5,y+0.5; ins=False
            for i in range(len(pts)):
                (xa,ya),(xb,yb)=pts[i],pts[(i+1)%len(pts)]
                if (ya>py)!=(yb>py) and px<xa+(py-ya)*(xb-xa)/(yb-ya): ins=not ins
            if ins: a[y,x]=val
TH,SHIN=12.3,12.4
def leg(a,p,bob,val):
    (ax,ay),th=foot(p); hx,hy=HX,HIPY+bob
    d=math.hypot(ax-hx,ay-hy); L=min(d,TH+SHIN-0.01)
    ca=(TH*TH+L*L-SHIN*SHIN)/(2*TH*L); ang=math.atan2(ay-hy,ax-hx)-math.acos(max(-1,min(1,ca)))   # knee bends forward
    kx,ky=hx+TH*math.cos(ang),hy+TH*math.sin(ang)
    capsule(a,(hx,hy),(kx,ky),3.4,3.0,val); capsule(a,(kx,ky),(ax+0.2,ay-0.8),3.0,2.4,val)
    polyfill(a,[(ax+q[0],ay+q[1]) for q in (rot(b,th) for b in BOOT)],val)
    return (kx,ky),(ax,ay)
def xat(k,an,y):                       # x of the shin at height y
    (kx,ky),(ax,ay)=k,an
    if abs(ay-ky)<1e-6: return ax
    t=max(0,min(1,(y-ky)/(ay-ky))); return kx+(ax-kx)*t
frames=[]
for i in range(N):
    j=i%STEP; bob=BOB[j]
    a=-np.ones((H,W),int)
    kB,aB=leg(a,i+STEP,bob,0)          # far leg
    kA,aA=leg(a,i,bob,1)               # near leg (one tone lighter so the legs read when they cross)
    hem=49+bob
    # coat skirt follows (and trails) the legs
    lag=0.9
    xs=[]
    for ph in (i-lag,i-lag+STEP):
        tmp=-np.ones((H,W),int); k,an=leg(tmp,ph,BOB[int(ph)%STEP],0); xs.append(xat(k,an,hem))
    kR=max(kA[0],kB[0])
    hemL=min(26.0,min(xs)-4.2); hemR=max(40.0,max(xs)+3.6,kR+4.4)
    wy=33+bob
    polyfill(a,[(26,wy),(38.6,wy),(hemR,hem-1.2),(hemR-0.3,hem+1),(hemL+0.6,hem+1),(hemL,hem-1.2)],1)
    # skirt shading: rim light on the back edge, dark front edge, shadow under the hem
    for y in range(wy,hem+1):
        row=np.nonzero(a[y]==1)[0]
        if len(row)==0: continue
        l,r=row.min(),row.max()
        a[y,r]=0
        a[y,l]=6 if (y<hem-8 or (hem-y)%2==0) else 3
        if y>=hem-1: a[y,l]=0
    row=np.nonzero(a[hem]==1)[0]
    for x in row:
        a[hem,x]=0
    # torso, head and hat (approved sprite pixels), bobbing with the hips
    for y in range(0,34):
        yy=y+bob
        if yy<0: continue
        for x in range(W):
            if TP[y,x]>=0: a[yy,x]=TP[y,x]
    frames.append(a)
if __name__=='__main__':
    sheet(frames,S+'prev_walker.png',6,8)
    print(diffs(frames))
    for i,f in enumerate(frames):
        ys,xs=np.nonzero(f>=0); print(i,xs.min(),xs.max(),ys.min(),ys.max(),''.join('#' if v>=0 else '.' for v in f[60]))
    import pickle; pickle.dump(frames,open(S+'walker.pkl','wb'))
