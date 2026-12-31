# 125 - A sigil frame for every spell level

Status: Done
Requirements: TPL-53
Depends on: 122 (the sigil player), 123 (authored sigil vectors)

## Goal

Spells go from level 0 to 9, and a school's frame was drawn for levels 0, 1 and 2 only: a 9th-level spell had the
frame of a 2nd-level one. The art direction already says what the higher frames should be (more outer bands, the
base figure echoed larger, more writing). They are now made from the level 2 drawing, so every level has a frame
and a spell cast with a higher slot looks it.

## Design

`spellbook/lib/sigils.py` makes the missing frames when it gathers the art for the page (`_generated_tiers`); no
art file is written, and a level somebody draws later replaces the made one.

- **The outline and the band.** In the level 2 frame, the stroke shapes that reach furthest from the centre are the
  outline; the furthest of the others, if it reaches at least 0.7 of the outline, is the band's inner line. Their
  ratio is the band's (0.85 for the circles and squares, 0.82 for the triangles and the hexagram).
- **A band more** is the outline again, scaled about the centre by 1 / ratio, and the frame's `ornamentation_s`
  places again, moved out by the same scale and carrying it for their runes. The band is the drawn one, magnified:
  the same figure, the name written once more around it.
- **Lines only** (the outline echoed 1.08 larger, no places): when the figure has no inner line to measure from
  (Conjuration), or when the band would take the frame past 1.45 times the drawn one.
- **A rim**: the outline once more, 1.035 larger.
- Each level has its own steps outwards (`process_params.json`, `generated_tiers.levels`): 3 a band; 4 a band and
  a rim; 5 two bands; 6 a band, a rim, a band; 7 the same and a rim; 8 two bands and two rims; 9 a band, a rim, a
  band and two rims. A spell cast with a higher slot grows by a line or a band each level.

A made record holds only what it adds to the drawn frame it extends: the echoed outlines (each a `<symbol>`, in
groups of category `main`, so they are never left out), the scale of each written band, the whole frame's pen
strokes (so the echoes are drawn in when the spell is cast) and how much wider the view is. Levels with the same
frame name the first (`same_as`). The page's script puts a made record on its drawn one the first time it is used
(`wholeFrame`), draws a place's symbol at the place's own scale, and widens the SVG's view by the record's
`viewbox_scale`: the frame fills the same share of the picture at every level.

## Steps

1. `lib/sigils.py`: `_outline`, `_banded_record`, `_generated_tiers`, `frame_of`, the settings and their defaults.
2. `template/default/script.js`: `same_as` and `wholeFrame` in `resolveTopology`, a place's `scale`, the view.
3. Tests (`tests/test_sigil_frames.py`), contact sheets of every school at levels 2, 3, 5 and 9, still and drawn in.
4. Docs: `concepts/sigils.md`, the art direction, `composition_def.md`, `code_map/html_sigil_gen.md`.
