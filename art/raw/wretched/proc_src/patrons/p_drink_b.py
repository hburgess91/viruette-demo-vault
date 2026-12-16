from build import *
from view import loadraw
K='drink_b'
def bottlefix(f,zone):
    f=f.copy(); m=(f>=5)&zmask([zone]); ys,xs=np.nonzero(m)
    assert len(ys)>0
    mx=f[m].max(); pts=sorted((y,x) for y,x in zip(ys.tolist(),xs.tolist()) if f[y,x]==mx)
    y,x=pts[0]; f[m&(f>=8)]=7; f[y,x]=12
    return f,[(x,y)]
def frames(zones=[(24,0,63,19),(34,19,63,33)],ref=(20,34,45,52),seq=[0]*6+[2,4,6]+[8,9,10]+[7,5,3,1]):
    base=key(K); A=loadraw('anim16_patron_drink_b_2')
    out=[]; G=[]
    for j,i in enumerate(seq):
        f,b=compose(base,A[i],zones,ref)
        f=degrey(f); f,hl=bottlefix(f,(36,0,63,33)); f[(f>=10)&(f!=12)]=9
        f=pinholes(biggest(f)); out.append(f); G.append(hl[0])
        print(j,'src',i,'align',b,'glass',hl)
    return out,G
if __name__=='__main__':
    fr,G=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8,[{'glass':g} for g in G])
