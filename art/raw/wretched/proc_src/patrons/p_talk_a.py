from build import *
from view import loadraw
K='talk_a'
def glassfix(f,zone):
    f=f.copy(); m=((f>=10))&zmask([zone]); ys,xs=np.nonzero(m); assert len(ys)>0
    y,x=sorted(zip(ys.tolist(),xs.tolist()))[0]; f[m]=4; f[y,x]=12; hl=[(x,y)]
    for (xx,yy) in ((x,y+1),(x+1,y)):
        if m[yy,xx]: f[yy,xx]=12; hl.append((xx,yy)); break
    return f,hl
def frames(zones=[(20,0,40,16),(40,10,63,32)],ref=(21,30,40,55),seq=list(range(16)),clip='anim16_patron_talk_a_3'):
    base=key(K); A=loadraw(clip)
    out=[]; G=[]
    for j,i in enumerate(seq):
        f,b=compose(base,A[i],zones,ref)
        f,hl=glassfix(f,(30,26,38,33)); f=degrey(f); f[(f>=10)&(f!=12)]=9
        f=pinholes(biggest(f)); out.append(f); G.append(hl[0])
        print(j,'src',i,'align',b,'glass',hl)
    return out,G
if __name__=='__main__':
    fr,G=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8)
