import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from common import *
from collections import deque
RAW=R+'art/raw/wretched/'
def rawframe(clip,i):
    return snap(load(RAW+clip+('' if i==0 else f'.{i}')+'.png'))
def components(mask):
    lab=-np.ones(mask.shape,int); n=0; sizes=[]
    for y,x in zip(*np.nonzero(mask)):
        if lab[y,x]>=0: continue
        q=deque([(y,x)]); lab[y,x]=n; c=0
        while q:
            cy,cx=q.popleft(); c+=1
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    ny,nx=cy+dy,cx+dx
                    if 0<=ny<mask.shape[0] and 0<=nx<mask.shape[1] and mask[ny,nx] and lab[ny,nx]<0: lab[ny,nx]=n; q.append((ny,nx))
        sizes.append(c); n+=1
    return lab,sizes
def biggest(f):
    f=f.copy(); lab,sizes=components(f>=0)
    if sizes: f[(lab>=0)&(lab!=int(np.argmax(sizes)))]=-1
    return f
def rowcost(f):
    return [int((f[y]!=f[y+1]).sum()) for y in range(63)]
def pick_rows(fs,n,y0,y1,gap=3,forbid=()):
    """greedy: rows (to delete) with the smallest summed difference to the next row, >=gap apart, in [y0,y1]"""
    c=np.sum([rowcost(f) for f in fs],0); order=sorted(range(y0,y1+1),key=lambda y:(c[y],-y)); out=[]
    for y in order:
        if len(out)==n: break
        if y in forbid: continue
        if all(abs(y-o)>=gap for o in out): out.append(y)
    return sorted(out)
def delrows(f,rows,foot=60):
    keep=[y for y in range(64) if y not in rows]
    g=f[keep]; g=np.concatenate([-np.ones((len(rows),64),int),g],0)   # pad on top => bottom rows stay
    ys=np.nonzero((g>=0).any(1))[0]; return np.roll(g,foot-ys.max(),0)
def shiftx(f,dx): return np.roll(f,dx,1)
def show(f):
    for y in range(64): print(f'{y:2d} '+''.join('.' if v<0 else '0123456789abcdefg'[v] for v in f[y]))
SRC={  # name: (rest (clip,i), peak or None, target height)
 'drink_a':(('raw_patron_drink_a_1',0),('raw_patron_drink_a_1',10),56),
 'drink_b':(('raw_patron_drink_b_1',1),None,52),
 'smoke_a':(('raw_patron_smoke_a_1',2),('raw_patron_smoke_a_1',5),55),
 'smoke_b':(('raw_patron_smoke_b_2',4),('raw_patron_smoke_b_2',5),55),
 'talk_a':(('raw_patron_talk_a_1',0),('raw_patron_talk_a_1',6),53),
 'talk_b':(('raw_patron_talk_b_1',1),None,51),
 'lean':(('raw_patron_lean_1',13),None,53),
}
if __name__=='__main__':
    out=[]
    for k,(a,b,H) in SRC.items():
        fa=rawframe(*a); fb=rawframe(*b) if b else None
        ys=np.nonzero((fa>=0).any(1))[0]; print(k,'rows',ys.min(),ys.max(),'cost',rowcost(fa)[ys.min():ys.max()])
        if fb is not None: print('   rest/peak diff',int((fa!=fb).sum()),'rows>=30 diff',int((fa[30:]!=fb[30:]).sum()))
        out+=[fa]+([fb] if fb is not None else [])
    sheet(out,S+'picked_raw.png',6,6)
