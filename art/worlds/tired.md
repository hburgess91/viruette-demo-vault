# World 2 — I'M NOT TIRED YET  (palette `tired`)
A deserted futuristic coastal city at night seen from an endless elevated highway. Fluid,
shimmering, wistful, gently euphoric. The engine scrolls strips sideways for a night drive
and cuts to a still vista for quiet passages.

## Backdrop (384×688, opaque)
- `bg_vista.png` — the coast highway curving toward the sea under a huge moon and a ringed
  planet; neon towers on the left. `art/raw/_calib/tired_backdrop_a.png` already nails this —
  use it unless you can clearly beat it.

## Strips (384 wide, transparent background, side-on elevation; the engine mirror-tiles them
horizontally, so nothing should depend on reading left-to-right; bottom edge fully opaque)
- `strip_far.png` 384×140 — distant skyline of slender towers, two or three darkest violets,
  sparse tiny lit windows, antenna lights.
- `strip_city.png` 384×220 — nearer buildings with glowing neon signs (abstract glyphs,
  turquoise and pink), balconies, water tanks, lit windows.
- `strip_rail.png` 384×96 — elevated highway edge seen side-on: guardrail, support posts, road
  lip; the lower 40 px solid road-edge colour.

## zones.json
`vista`: `moon` {x,y,r}, `planet` rect, `sea` rect, `signs` rects, `road` rect.

## Sprites (transparent, side-on)
- `lamp.png` 32×128 — highway lamp post, turquoise glowing head, base at bottom centre.
- `palm.png` 64×128 — dark palm silhouette with a few lavender rim pixels.
- `rider_00..03` — 96×64 lone motorcyclist riding right, wheels spinning, subtle bob (loop).
- `drifter_00..03` — 96×64 sleeping figure floating horizontally, pale lavender, hair and
  clothes drifting (loop). Dreamlike, weightless.
- `moon.png` 96×96 pale full moon disc with dithered craters. `planet.png` 128×96 ringed planet.
- `comet.png` 64×32. `cloud_a.png`, `cloud_b.png` 128×48 thin dithered night clouds.
- `sign_a.png`, `sign_b.png`, `sign_c.png` — 48×64 neon sign boards on short poles, abstract glyphs.
- `cover.png` — 160×160 track cover: e.g. the moon and ringed planet over an empty highway
  vanishing to the horizon, one lit window. Graphic and calm.
