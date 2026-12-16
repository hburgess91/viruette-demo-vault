import sys, json, glob
sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from build import *
import p_drink_a,p_drink_b,p_smoke_a,p_smoke_b,p_talk_a,p_talk_b,p_lean
MODS={'drink_a':p_drink_a,'drink_b':p_drink_b,'smoke_a':p_smoke_a,'smoke_b':p_smoke_b,'talk_a':p_talk_a,'talk_b':p_talk_b,'lean':p_lean}
MOUTH={'drink_a':(37,10),'drink_b':(37,15),'smoke_a':(36,14),'smoke_b':(38,14),'talk_a':(37,15),'talk_b':(38,16),'lean':(36,14)}
TRACK={'drink_a':(26,2,34,13),'drink_b':(23,6,33,18),'smoke_a':(27,3,34,14),'smoke_b':(26,3,40,12),'talk_a':(26,5,35,11),'talk_b':(26,7,35,18),'lean':(24,5,34,16)}
MOUTH_FIX={('drink_b',8):(-1,-1),('drink_b',9):(-2,-2),('drink_b',10):(-2,-2),('drink_b',11):(-2,-2),('drink_b',12):(-2,-2),**{('talk_a',j):(0,1) for j in range(7,13)}}   # (name, frame) -> (dx,dy) override of the tracked head offset
def track(base,f,rect,rng=6):
    x0,y0,x1,y1=rect; bm=base>=0; best=None
    for dy in range(-rng,rng+1):
        for dx in range(-rng,rng+1):
            s=shift(f,-dx,-dy)>=0
            c=int((s[y0:y1+1,x0:x1+1]!=bm[y0:y1+1,x0:x1+1]).sum())*4+abs(dx)+abs(dy)
            if best is None or c<best[0]: best=(c,dx,dy)
    return best[1],best[2]
def rim_up(f,ymax=34):
    """talk_a's generated rim light is very dim: lift the lit (left) edge pixels two steps (3->5, 4->6) on the upper body"""
    g=f.copy()
    for y in range(ymax):
        for x in range(1,64):
            if f[y,x] in (3,4) and f[y,x-1]<0: g[y,x]=f[y,x]+2
    return g
def build_all(verbose=False):
    import io,contextlib
    OUT={}; PTS={}
    for k,m in MODS.items():
        with contextlib.redirect_stdout(io.StringIO() if not verbose else sys.stdout):
            fr,_=m.frames()
        if k=='talk_a': fr=[rim_up(f) for f in fr]
        base=fr[0]
        # centre horizontally on the rest pose
        xs=np.nonzero((base>=0).any(0))[0]; dx=int(round(31.5-(xs.min()+xs.max())/2))
        mo=[]
        for j,f in enumerate(fr):
            t=MOUTH_FIX.get((k,j)) or track(base,f,TRACK[k]); mx,my=MOUTH[k][0]+t[0],MOUTH[k][1]+t[1]
            n=0
            while f[my,mx]<0 and n<3: mx-=1; n+=1      # keep the point on the face: front-most opaque pixel of that row
            assert f[my,mx]>=0,(k,j); mo.append((mx,my))
        fr=[shift(f,dx,0) for f in fr]
        pts={'mouth':[[x+dx,y] for x,y in mo]}
        em=[];gl=[]
        for f in fr:
            ys,xs_=np.nonzero(f==11); em.append([int(xs_[0]),int(ys[0])] if len(ys)==1 else None)
            assert len(ys)<=1
            ys,xs_=np.nonzero(f==12); p=sorted(zip(ys.tolist(),xs_.tolist()))
            assert len(p)<=2,(k,len(p)); gl.append([p[0][1],p[0][0]] if p else None)
        if any(e is not None for e in em): assert all(e is not None for e in em); pts['ember']=em
        else: pts['ember']=None
        if any(g is not None for g in gl): assert all(g is not None for g in gl); pts['glass']=gl
        else: pts['glass']=None
        OUT['patron_'+k]=fr; PTS['patron_'+k]=pts
    return OUT,PTS
if __name__=='__main__':
    OUT,PTS=build_all()
    for k,fr in OUT.items():
        report(k,fr)
        p=PTS[k]; marks=[{n:(tuple(p[n][j]) if p[n] else None) for n in ('mouth','ember','glass')} for j in range(16)]
        zoomsheet(fr,S+f'chk_{k}.png',10,8,marks)
        print('  mouth',p['mouth']); print('  ember',p['ember']); print('  glass',p['glass'])
    if '--write' in sys.argv:
        for k,fr in OUT.items():
            for q in glob.glob(SP+k+'_[0-9][0-9].png'): os.remove(q)
            assert len(fr)==16
            for i,f in enumerate(fr):
                assert f.shape==(64,64); save_idx(f,SP+f'{k}_{i:02d}.png')
        lines=[]
        for k,p in PTS.items():
            inner=',\n'.join(f'  "{n}": '+json.dumps(v,separators=(',',':')) for n,v in p.items() if v is not None)
            lines.append(f' "{k}": {{\n{inner}\n }}')
        open(R+'art/final/wretched/patrons.json','w').write('{\n'+',\n'.join(lines)+'\n}\n')
        print('written')
