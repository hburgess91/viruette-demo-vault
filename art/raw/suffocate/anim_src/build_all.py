#!/usr/bin/env python3
"""Rebuild every procedural I Suffocate animation and (with --install) copy the frames into art/final/suffocate/sprites.

  python3 art/raw/suffocate/anim_src/build_all.py            # frames + contact sheets in ./_out (or $SUFF_ANIM_OUT)
  python3 art/raw/suffocate/anim_src/build_all.py --install  # also replace the numbered frames in art/final
  python3 tools/pack.py suffocate                            # then repack the atlas

figure_c / camera / beacon are extended from the approved 4-frame sprites kept in src/; breather is built from
art/final/suffocate/sprites/figure_a.png; strider, steam and spark are drawn from scratch.
"""
import glob, os, runpy, shutil, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import lib
ANIMS = {"figc": "figure_c", "breather": "breather", "strider": "strider", "camera": "camera", "beacon": "beacon",
         "steam": "steam", "spark": "spark"}
for script in ANIMS: runpy.run_path(os.path.join(HERE, script + ".py"), run_name="__main__")
if "--install" in sys.argv:
    for name in ANIMS.values():
        for old in glob.glob(lib.FIN + name + "_[0-9][0-9].png"): os.remove(old)
        new = sorted(glob.glob(lib.SCR + "out/" + name + "_[0-9][0-9].png"))
        for p in new: shutil.copy(p, lib.FIN + os.path.basename(p))
        print("installed", name, len(new), "frames")
