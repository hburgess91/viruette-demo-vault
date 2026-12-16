# World 4 — I SWAM BACKWARDS  (palette `swam`)
A drowned, dreamlike world: abandoned buildings, drifting figures, bioluminescence, ruins and
impossible architecture. Slow, weightless, melancholic. The engine stacks the three backdrops
into one very tall column of water and sinks/rises through it over five minutes, so:
**the bottom 90 px of every backdrop, and the top 90 px of `bg_cathedral` and `bg_abyss`,
must dissolve (dither) into the two darkest palette colours.**

## Backdrops (384×688, opaque)
- `bg_shallows.png` — a flooded suburb seen underwater: rooftops, telephone poles and street
  lamps, a swing set, kelp growing through windows; brighter washed-blue water toward the top.
- `bg_cathedral.png` — a sunken cathedral / civic ruin with impossible Escher-like stairs,
  arches leading nowhere, columns, a rose window.
- `bg_abyss.png` — the deep: colossal broken statue heads, a whale skeleton, a trench wall with
  bioluminescent growths (seafoam / pale points). Very dark.

## zones.json
For each backdrop a `glows` list of {x, y, r} at points that should softly pulse (lit windows,
bioluminescent clusters, the rose window), plus `rose` {x,y,r} for the cathedral window.

## Sprites (transparent, side-on)
- `swimmer_00..07` — 96×64 clothed swimmer doing a slow breaststroke facing right, in place
  (loop). The engine plays it reversed. `sleeper_00..03` — 96×64 limp figure drifting, loop.
- `jelly_a_00..03` 48×64 and `jelly_b_00..03` 32×48 — jellyfish pulse loops (seafoam, purple).
- `angler_00..03` — 64×48 anglerfish with a pale lure, idle loop.
- `kelp_00..03` — 32×128 swaying kelp, base at the bottom.
- `fish_00..01` — 16×8 tiny fish, two-frame tail flick.
- Drifting debris, single frames: `chair.png` 32×32, `piano.png` 96×64 (grand piano),
  `clock.png` 32×32, `streetsign.png` 32×64, `birdcage.png` 32×48, `door.png` 48×80,
  `tv.png` 32×32, `bicycle.png` 64×48.
- `leviathan.png` 256×128 — an enormous eel-like / whale-like creature as a near-black
  silhouette (two darkest colours plus one eye point), for a rare distant pass.
- `cover.png` — 160×160 track cover: e.g. a figure sinking upside-down above a drowned
  rooftop, light from above.
