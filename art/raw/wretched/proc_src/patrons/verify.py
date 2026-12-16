import sys,json; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from build import *
P=json.load(open(R+'art/final/wretched/patrons.json'))
names=['patron_drink_a','patron_drink_b','patron_smoke_a','patron_smoke_b','patron_talk_a','patron_talk_b','patron_lean']
assert list(P)==names
for k in names:
    fr=[]
    for i in range(16):
        a=load(SP+f'{k}_{i:02d}.png'); assert a.shape==(64,64,4)
        assert set(np.unique(a[...,3]).tolist())<={0,255}
        f=rgba_to_idx(a); assert ((f>=0)==(a[...,3]==255)).all(),'off-palette pixel'
        fr.append(f)
    report(k,fr)
    p=P[k]
    for i,f in enumerate(fr):
        mx,my=p['mouth'][i]; assert f[my,mx]>=0 or (f[my,mx-1]>=0),('mouth not on/adjacent figure',k,i)
        if 'ember' in p:
            ys,xs=np.nonzero(f==11); assert len(ys)==1 and [int(xs[0]),int(ys[0])]==p['ember'][i],(k,i)
        else: assert (f!=11).all()
        if 'glass' in p:
            pts=sorted(zip(*[v.tolist() for v in np.nonzero(f==12)])); assert 1<=len(pts)<=2 and [pts[0][1],pts[0][0]]==p['glass'][i],(k,i,pts)
        else: assert (f!=12).all()
    onfig=sum(fr[i][p['mouth'][i][1],p['mouth'][i][0]]>=0 for i in range(16))
    print('  points ok; mouth on an opaque pixel in',onfig,'/16 frames; keys',list(p))
print('ALL OK')
