#!/usr/bin/env python3
"""Write every upgraded swam animation to art/final/swam/sprites (old numbered frames removed first)."""
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
import fin_fig, fin_manta, rig_angler, rig_jelly, rig_kelp, hand
PT=[tuple(p) for p in PAL]
def remap(f,mp,region=None):
    f=f.copy(); n=0
    for y,x in zip(*np.nonzero(f[...,3]>0)):
        if region and not region(x,y): continue
        i=PT.index(tuple(int(v) for v in f[y,x,:3]))
        if i in mp: f[y,x]=C(mp[i]); n+=1
    return f,n
out={}
out['swimmer']=fin_fig.sw
# sleeper: the trouser legs are pure teal in the approved frame; stray blue/purple pixels the generator left there go back onto the teal ramp
sl=[]
for f in fin_fig.sl:
    f,n=remap(f,{9:3,10:4,14:2,5:4,11:4,13:1,15:3},lambda x,y:x>=53); sl.append(f)
    if n: print('sleeper leg pixels fixed',n)
out['sleeper']=sl
# manta: the generator leaked a few purple pixels into some frames; put them on the blue ramp
ma=[]
for f in fin_manta.fr:
    f,n=remap(f,{13:1,14:9,15:10,16:11}); ma.append(f)
    if n: print('manta purple pixels fixed',n)
out['manta']=ma
out['jelly_a']=rig_jelly.A; out['jelly_b']=rig_jelly.B
out['angler']=rig_angler.fr; out['kelp']=rig_kelp.fr; out['fish']=hand.fish
if __name__=='__main__':
    for k,v in out.items():
        assert check(v,k); stats(v,k)
        if 'save' in sys.argv: save(v,k)
    if 'save' in sys.argv:
        for k,v in hand.bub.items(): Image.fromarray(v).save(FIN+k+'.png')
        print('saved all')
