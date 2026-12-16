# VIRUETTE — Demo Vault · Art Bible

The Vault should feel like a lost experimental video game that an underground label
pressed onto a disc in 1996 and nobody archived. Every pixel on screen — the five song
worlds, the menus, the icons, the type — belongs to one hand.

## 1. Reference frame

- **Era:** late 16-bit / early 32-bit. PC-98 adventure-game backgrounds, Amiga demoscene
  stills, Saturn/PS1 2D menus. Dense ordered dithering, hard edges, restricted palettes.
- **Not:** modern "HD pixel art", chibi/cute styles, soft airbrush gradients, outlined
  cartoon sprites, anything with anti-aliasing, lens flares or glow blur baked in.
- **Mood:** nocturnal, uninhabited, slightly wrong. People appear only as small silhouettes
  or distant figures. No faces in close-up. No readable real-world text or logos.

## 2. Pixel grid

| Thing | Size |
|---|---|
| Visualizer canvas (logical) | **216 px wide**, 384–468 px tall (portrait, follows the phone) |
| Backdrop paintings | **384 × 688**, drawn 1:1 — the camera pans inside them |
| Scrolling strips | 384 wide (mirror-tiled by the engine), height per brief |
| Figures | 40–64 px tall on a 64 × 64 or 96 × 96 canvas |
| Set-piece sprites | up to 256 × 256 |
| Track covers | 160 × 160 |
| UI icons | 16 × 16 (drawn 3×–4× on screen) |

One art pixel is always one logical pixel. Nothing is ever scaled by a non-integer factor
except inside the pseudo-3D worlds (Hibernator road sprites, I Suffocate corridor), where
nearest-neighbour scaling is the period-correct look.

## 3. Palettes

Each world owns a fixed 17–18 colour palette (`art/palettes.json`). **Every pixel of every
asset must be exactly one of its world's colours** (or fully transparent). The engine
re-quantises the final frame to the same palette, so lighting, flashes and colour cycling
are all expressed in those colours and nothing else.

| World | Dark → light ramp | Accents |
|---|---|---|
| Wretched F | black → wine → dirty crimson → burnt orange → sick yellow | cold concrete greys |
| I'm Not Tired Yet | midnight → violet → lavender | turquoise, soft pink |
| Hibernator | char → rust → ochre → bone | dusty pink, petroleum blue, acid green |
| I Swam Backwards | abyss → deep teal → seafoam | washed blue, muted purple, bioluminescent white |
| I Suffocate | black → burgundy | cold fluorescent greys/white, toxic green |

Shared DNA: every palette starts at a near-black with a colour cast and ends at a slightly
dirty off-white; no palette contains pure `#000` or `#fff`. The interface uses bone
`#f2eeb0`, ink `#07060a` and each song's two loudest accents.

## 4. Light, shading, line

- Light comes from **within the scene** (neon, lamps, windows, moons, bioluminescence),
  never from an implied sun behind the viewer. Large areas fall to the darkest two colours.
- Shading is **ordered dither between adjacent ramp colours**. No smooth gradients.
- No outlines on environments. Sprites are read by silhouette; at most a 1 px rim light in
  an accent colour on the lit side.
- Emissive things (signs, eyes, tubes) use the two brightest accent colours with a 1–2 px
  dithered halo in the next colour down. The engine flickers them by palette, so keep them
  flat and clean.

## 5. Perspective and composition

- Backdrops are tall portrait scenes built in horizontal bands so they survive being
  cropped to a 216 px window anywhere: far sky / skyline / mid structures / ground detail.
  Keep the main subject inside the central 240 px and avoid important detail in the outer
  24 px on each side.
- Sprites are drawn **side-on** (worlds 1, 2, 4) or as **front-facing billboards**
  (worlds 3, 5). Never three-quarter top-down RPG view.
- Transparent sprites: hard 1-bit alpha, no shadow baked onto the ground, nothing cropped
  by the canvas edge.

## 6. Animation

- Loops are 8–16 frames (16 for anything with a body: dancers, walkers, swimmers, the
  titan). The engine plays a loop by **phase**, not by frame number — `sp.loop(name, beats / n)`
  — so a 16-frame loop over two beats lands frame 0 and frame 8 on the beat whatever the
  tempo. Frame 0 must be the strong accent pose; put a second accent half-way round.
- Slow motion (breathing, swaying, drifting, wingbeats under ~8 fps) is drawn with
  `sp.morph`, which dissolves each frame into the next: the body stays solid and only the
  pixels that differ fade. Keep consecutive frames close (a few pixels of change) so the
  dissolve reads as movement, not as a double exposure; big pose changes use `sp.loop` /
  `sp.once` instead.
- Small effects (steam, smoke, sparks, bubbles) are built procedurally on the palette
  with ordered dither rather than generated.
- Loops must be seamless, stay in place (no travel across the canvas) and keep the feet /
  base anchored at the same pixel.
- Motion vocabulary per world: **Wretched F** angular, mechanical, eased between accents ·
  **I'm Not Tired Yet** gliding, floating, continuous · **Hibernator** heavy, swaggering,
  elastic · **I Swam Backwards** weightless, slow, reversed · **I Suffocate** twitchy,
  held too long, then too fast.

## 7. Hybrid 2D/3D

Real geometry is allowed only where it is then crushed back into the palette:
pre-rendered rotating objects (rendered flat-shaded, quantised with a Bayer dither),
the Hibernator road plane and the I Suffocate corridor (both drawn in the fragment shader
at canvas resolution and palette-quantised like everything else).

## 8. Things the engine does, so art should not

Glow, flashes, scanlines, chromatic fringing, heat haze, water wobble, fog, colour cycling,
parallax, camera shake. Bake none of these into assets.
