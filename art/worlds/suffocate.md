# World 5 — I SUFFOCATE  (palette `suffocate`)
A claustrophobic industrial labyrinth: failing machinery, warped corridors, watchers,
fluorescent light, architecture that breathes. Shares Wretched F's severity but is colder,
indoor, airless — burgundy and steel with toxic green. The engine renders an endless
first-person corridor in a shader from the textures below, and cuts to two still chambers.

## Textures (64×64, seamless on all four edges, opaque, flat front-on, no perspective)
- `tex_wall.png` — riveted steel wall panel with a horizontal pipe run and grime.
- `tex_wall2.png` — variant: a louvred vent and a burgundy hazard stripe.
- `tex_floor.png` — metal floor grating.
- `tex_ceil.png` — ceiling panel with one fluorescent tube running across it (tube in the two
  lightest colours).
Verify tiling by viewing a 3×3 tiled preview; fix seams by hand if needed.

## Backdrops (384×688, opaque)
- `bg_fanroom.png` — a tall shaft-like chamber dominated by an enormous circular fan housing in
  the upper-centre (a round opening about 190 px across; **no blades**, dark inside), ducts,
  hanging cables, a grated floor, one bulkhead door.
- `bg_monitors.png` — a surveillance room: a wall of 9–12 CRT monitors in a grid, **screens
  blank and dark** (the engine draws the feeds), a desk with a single chair, tangled cables.

## zones.json
`fanroom`: `fan` {x,y,r}, `door` rect, `floor_y`. `monitors`: `screens` list of rects (the
glass area of each CRT, in reading order), `floor_y`.

## Sprites (transparent; front-facing unless noted)
- `fan_blades.png` 192×192 — a heavy industrial fan rotor seen head-on, centred, 5–7 blades.
- `figure_a.png`, `figure_b.png` — 48×96 gaunt standing humanoid silhouettes (near-black with
  one colour of rim light), arms hanging, slightly wrong proportions; base at the bottom.
- `figure_c_00..03` — 48×96 the same kind of figure with a small head twitch (loop).
- `camera_00..03` — 48×32 wall-mounted CCTV camera panning (loop), side-on.
- `door.png` 64×96 bulkhead door. `exit_sign.png` 32×16 green sign with an arrow, no text.
- `beacon_00..03` — 16×16 rotating warning beacon. `valve.png` 32×32 hand-wheel valve.
- `gasmask.png` 64×64 — a gas mask seen head-on. `hand.png` 64×96 — an open hand pressed
  flat as if against glass, pale fluorescent colours.
- `cover.png` — 160×160 track cover: e.g. a vanishing corridor with one green light and a
  figure, or the gas mask filling the frame.
