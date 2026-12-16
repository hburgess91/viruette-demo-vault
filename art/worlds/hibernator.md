# World 3 — HIBERNATOR  (palette `hibernator`)
A surreal desert road trip: colossal prehistoric skeletons, heat-warped machinery, lonely
buildings, odd creatures. Muscular, swaggering, a slightly sinister sense of humour. The
engine draws the sky, sun and a pseudo-3D road itself and scales the sprites below along the
roadside (OutRun style), so everything is a **front-facing billboard standing on the ground**:
transparent background, the base touching the bottom edge, bottom-centre anchored, no ground
shadow, lit from the upper left by a low sun.

## Strip / textures
- `strip_mesa.png` 384×120 — far mesas and buttes on the horizon, rust and dusty pink with
  dithered shadow sides; transparent sky; flat fully opaque bottom edge. Mirror-tiled.
- `tex_sand.png` 64×64 — seamless top-down cracked desert sand, opaque, ochre range.

## Sprites
- `ribs_arch.png` 256×176 — a colossal ribcage whose ribs arch over like a tunnel; the
  bottom-centre 110 px must be empty so the road passes through.
- `skull_rex.png` 160×128 — giant theropod skull half buried in sand.
- `mammoth.png` 192×160 — standing mammoth skeleton.
- `spine.png` 192×96 — huge vertebrae breaking the sand like a sea serpent.
- `pumpjack_00..07` — 128×128 oil pumpjack nodding (loop), heat-worn, rust and petroleum blue.
- `gas_station.png` 160×112, `motel_sign.png` 64×128 (arrow sign, abstract glyphs, acid green
  bulbs), `water_tower.png` 64×128, `billboard.png` 128×96 (peeling board painted with one
  huge eye), `wrecked_car.png` 128×64, `cactus_a.png` 48×96, `cactus_b.png` 48×64,
  `rock_a.png` 64×48, `rock_b.png` 64×48, `tumbleweed.png` 32×32.
- `vulture_00..03` — 64×64 two-headed vulture on a fence post, idle loop.
- `lizard_00..03` — 48×80 lizard-man hitchhiker in a poncho, thumb out, idle loop.
- **The Hibernator** (the set piece; all 256×256, same scale, feet baseline at y≈244, side-on
  facing right): `titan_sleep.png` a colossal dinosaur skeleton curled asleep, half sunk in
  sand; `titan_rise_00..07` it wakes, lifts its skull and stands (plays once; frame 0 matches
  `titan_sleep`); `titan_walk_00..07` standing skeleton walking in place (loop). Eye sockets
  may glow acid green when awake.
- `hood.png` 216×96 — the driver's view of a 1970s muscle-car hood filling the bottom of the
  screen (long hood with a centre scoop, top edge of the dashboard); transparent above the
  hood line; rust / petroleum blue paint with ochre highlights.
- `cover.png` — 160×160 track cover: e.g. a huge sun with the skeleton's skull silhouetted
  against it and a road running into it.
