# World 1 — WRETCHED F  (palette `wretched`)
Nocturnal, oppressive Cold War city: brutalist blocks, an underground discotheque, heavy
industry. Angular, mechanical, hypnotic. Three locations the engine cuts between.

## Backdrops (384×688, opaque)
- `bg_street.png` — street outside the club at night: monumental tower block, TV tower and
  cranes on the skyline, club entrance with a red neon sign (abstract glyphs), sodium street
  lamps, wet road. `art/raw/_calib/wretched_backdrop_a.png` already nails this — use it
  unless you can clearly beat it.
- `bg_club.png` — inside the discotheque: low concrete ceiling with a lighting rig and one
  mirror ball, square pillars, speaker stacks, a bar at the back. **No people.** A clear,
  flat dance floor band across the lower-middle (roughly y 430–600) for dancer sprites.
- `bg_machine.png` — a machine hall / power plant interior: boilers, turbines, fat pipes,
  pressure gauges, catwalks, a furnace mouth glowing orange. No people.

## zones.json (backdrop pixel coordinates, [x, y, w, h] rects or [x, y] points)
`street`: `neon` rect, `lamps` list of lamp-head points, `tower` rect (facade of the big
block), `skyline_lights` points (aircraft lights / TV tower tip), `wet` rect (reflective road).
`club`: `floor_y` (y where feet stand), `floor` rect, `mirrorball` point, `rig` list of
spotlight points, `speakers` rects. `machine`: `furnace` rect, `gauges` points,
`piston_slots` list of {x, top, bottom} vertical clear runs where a piston could travel.

## Sprites (transparent, side-on unless noted)
- `dancer_a_00..07`, `dancer_b_00..07`, `dancer_c_00..07` — 64×64. Three different near-black
  silhouetted dancers (1 px crimson/orange rim light), stiff angular robotic disco dancing
  in place, feet anchored at y≈60. Distinct silhouettes (e.g. tall coat, bob haircut and
  flares, shaved head and boots).
- `walker_00..07` — 64×64 trench-coat figure walking in place, side-on, facing right.
- `piston_head.png` 48×48 and `piston_rod.png` 16×64 (vertically tileable) — steel industrial piston.
- `gear_a.png` 64×64, `gear_b.png` 96×96 — flat front-view cog wheels, centred, greys + rust.
- `mirrorball_00..03` — 32×32 rotating mirror ball loop.
- `smoke_00..03` — 24×24 dithered smoke puff growing and thinning.
- `cover.png` — 160×160 track cover for "Wretched F": iconic, graphic, poster-like (e.g. the
  tower block and a huge red neon F-like glyph, or a dancer silhouette inside a concrete
  frame). No readable text needed.
