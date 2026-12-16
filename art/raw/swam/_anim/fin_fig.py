import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
PT=[tuple(p) for p in PAL]
def census(fr):
    for n,f in enumerate(fr):
        op=f[f[...,3]>0][:,:3]; u,c=np.unique(op,axis=0,return_counts=True)
        d={PT.index(tuple(k)):int(v) for k,v in zip(u,c)}
        print(f'{n:2d}',' '.join(f'{k}:{d.get(k,0):3d}' for k in range(18)))
sw=[despeck(snap(load(raw('swimmer16_a',i))))[0] for i in [16]+list(range(1,16))]
sl=[despeck(snap(load(raw('sleeper8_a',i))))[0] for i in [8]+list(range(1,8))]
if __name__=='__main__':
    print('swimmer'); census(sw); print('sleeper'); census(sl)
    print('f0 orig census'); census([load(R+'_first/swimmer_f0.png'),load(R+'_first/sleeper_f0.png')])
