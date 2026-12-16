import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from common import *
def loadraw(name):
    fr=[]; i=0
    while True:
        p=R+f'art/raw/wretched/{name}'+('' if i==0 else f'.{i}')+'.png'
        if not os.path.exists(p) or os.path.getsize(p)==0: break
        fr.append(snap(load(p))); i+=1
    return fr
if __name__=='__main__':
    sc=int(os.environ.get('SC',4)); cols=int(os.environ.get('COLS',8))
    for name in sys.argv[1:]:
        fr=loadraw(name)
        sheet(fr,S+f'raw_{name}.png',sc,cols)
        print(name,len(fr))
        for i,f in enumerate(fr):
            ys,xs=np.nonzero(f>=0)
            print(' ',i,'x',xs.min(),xs.max(),'y',ys.min(),ys.max(),'h',ys.max()-ys.min()+1)
