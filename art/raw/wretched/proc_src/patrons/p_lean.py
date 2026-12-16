from build import *
from view import loadraw
K='lean'
def frames(zones=[(16,0,48,17)],ref=(20,22,40,50),seq=[0,0,0,1,2,3,4,5,7,7,7,5,4,3,2,1]):
    base=key(K); A=loadraw('anim16_patron_lean_2')
    out=[]; G=[]
    for j,i in enumerate(seq):
        f,b=compose(base,A[i],zones,ref)
        f=degrey(f); f[f>=10]=9
        assert f[33,43]==5; f[33,43]=12
        f=pinholes(biggest(f)); out.append(f); G.append((43,33))
        print(j,'src',i,'align',b)
    return out,G
if __name__=='__main__':
    fr,G=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8)
