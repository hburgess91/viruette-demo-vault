import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
order=[16]+list(range(1,16))
fr=[]
for i in order:
    f=snap(load(raw('manta16_b3',i))); f,rem=despeck(f)
    if rem: print('frame',i,'despeck removed',rem)
    fr.append(f)
if __name__=='__main__':
    stats(fr,'manta'); check(fr,'manta')
    print('edge px',[int((f[0,:,3]>0).sum()+(f[-1,:,3]>0).sum()+(f[:,0,3]>0).sum()+(f[:,-1,3]>0).sum()) for f in fr])
    # colour census per frame
    for n,f in enumerate(fr):
        op=f[f[...,3]>0][:,:3]; u,c=np.unique(op,axis=0,return_counts=True)
        d={HEX[[tuple(p) for p in PAL].index(tuple(k))]:int(v) for k,v in zip(u,c)}
        print(n,' '.join(f'{k[1:]}:{v}' for k,v in sorted(d.items(),key=lambda kv:-kv[1])))
    sheet(fr[:8],S+'p_manta_1.png',4,4); sheet(fr[8:],S+'p_manta_2.png',4,4,labels=list(range(8,16))); onion(fr,S+'on_manta.png',3)
    if 'save' in sys.argv: save(fr,'manta'); print('saved')
