Scripts that build the upgraded swam animation frames (animation pass, Dec 2026).
  python3 art/raw/swam/_anim/finalize.py        # check + stats only
  python3 art/raw/swam/_anim/finalize.py save   # rewrite art/final/swam/sprites/<anim>_NN.png, then: python3 tools/pack.py swam
swimmer / sleeper / manta : PixelLab animate-with-text-v3 frames (art/raw/swam/swimmer16_a, sleeper8_a, manta16_b3), palette-snapped + cleaned (fin_fig.py, fin_manta.py)
angler / jelly_a / jelly_b / kelp : procedural rigs of the approved first frames in art/raw/swam/_first/*_f0.png (rig_*.py)
fish / bubble_a..d : hand-drawn pixel maps (hand.py)
Preview sheets are written to $SWAM_PREVIEW_DIR.
