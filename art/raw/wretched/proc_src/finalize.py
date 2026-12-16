import sys, glob, os, pickle; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
import build_dancers, walker, mirrorball, smoke, steam, car
out={}
out.update(build_dancers.all_frames())
out['walker']=walker.frames; out['mirrorball']=mirrorball.frames; out['smoke']=smoke.frames; out['steam']=steam.frames
sizes={'walker':(64,64),'mirrorball':(32,32),'smoke':(24,24),'steam':(64,32)}
for name,fr in out.items():
    for p in glob.glob(SP+name+'_[0-9][0-9].png'): os.remove(p)
    for i,f in enumerate(fr):
        assert f.shape==sizes.get(name,(64,64)),(name,f.shape)
        save_idx(f,SP+f'{name}_{i:02d}.png')
    print(name,len(fr),'frames',fr[0].shape[::-1],'diffs',diffs(fr))
assert car.car.shape==(40,96); save_idx(car.car,SP+'car.png')
