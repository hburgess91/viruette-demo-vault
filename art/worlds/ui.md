# Interface kit  (palette `ui`)
The menu system of an exceptionally well-art-directed experimental indie game: bone-on-ink,
severe, a little occult, printed-matter feeling. Output goes to `art/final/ui/` (then
`python3 tools/pack.py ui`). No sprites folder needed; every file is used individually.

- `landing.png` 384×688 opaque — the title-screen illustration: **the vault**. A concrete
  archive bunker at night: a heavy circular vault door standing ajar with crimson light
  leaking out, shelves of tape reels and cassettes, a few dead CRT monitors, cables on the
  floor. Mostly ink and dark greys with bone highlights and one crimson light source. Keep the
  top ~190 px dark and uncluttered — the VIRUETTE logotype sits there.
- `logo.png` ≈200×56, transparent — the wordmark **VIRUETTE** (exact spelling, eight letters:
  V-I-R-U-E-T-T-E) in bespoke pixel lettering: tall, condensed, angular, slightly ritual, bone
  colour with a 1 px crimson offset shadow. Verify the spelling letter by letter; if PixelLab
  cannot spell it, assemble it from generated glyphs or draw the letterforms yourself in PIL.
- `display.ttf` + `display.png` — `generate-font-pro`, a condensed angular display face with
  character (think industrial stencil meets 1970s experimental record sleeve), glyph_px 16.
  `body.ttf` + `body.png` — a very legible small pixel font, glyph_px 8, Regular.
- Icons, each 16×16, single colour bone `#f2eeb0` on transparent, 2 px strokes, pixel-perfect and
  instantly readable: `icon_play`, `icon_pause`, `icon_next`, `icon_prev`, `icon_download`,
  `icon_loop`, `icon_auto` (two chained arrows), `icon_down` (chevron), `icon_up`,
  `icon_settings` (three sliders), `icon_lock`, `icon_close`, `icon_check`, `icon_eye`.
  Consistency matters more than flourish: drawing these by hand from bitmap grids in PIL is
  encouraged. They are custom pixel art either way.
- 9-slice frames (transparent centre, perfectly symmetric, edges repeatable):
  `frame_card.png` 48×48 with a 12 px border — a thin double-rule plate with small corner
  rivets/ornaments; `frame_btn.png` and `frame_btn_down.png` 32×32 with an 8 px border — a
  raised and a pressed button plate; `frame_panel.png` 48×48, 12 px border, heavier, for the
  player sheet.
- `knob.png` 12×16 scrubber handle. `noise.png` 64×64 seamless 2-colour dither grain (ink / dark grey).
- `loader_00..07` 32×32 — a tape reel turning (loop), in a `sprites/` folder.
- App icon: design a 48×48 pixel emblem (a V-shaped sigil / an eye inside a tape reel — bold,
  readable at home-screen size, bone and crimson on ink) and export nearest-neighbour upscales:
  `icon_192.png`, `icon_512.png`, `apple-touch-icon.png` (180, opaque, no transparency),
  `icon_maskable_512.png` (emblem inside the central 60 %), `favicon.png` 48×48.
