# 132 - Sigils fill their space

Status: Done
Requirements: SAGA-33
Depends on: 122 (the sigil player), 125 (frames for every level)

## Goal

The sigil player sized a sigil by asking the browser how large its drawing was. A browser measures a turned shape by
the box it was turned in, so the schools whose figure is a triangle or a star (Divination, Necromancy) were taken
for larger than they are: their sigils sat small and off-centre, in the builder, on the sheet, on the Stage. A
triangle is also drawn around its centre of weight, a third of its height from its base, so even a true measure
around the canvas' middle left it high or low.

## Design

- `spellbook/lib/sigils.py`: every school frame's record carries `box`, `[left, top, right, bottom]`: the extent of
  its lines' own points (`_extent`). A made frame's box is its drawn frame's, grown from the centre by the frame's
  scale.
- `template/default/script.js` (`buildSigilSvg`): the sigil's SVG carries `data-drawn-box`: the frame's box and
  every symbol placed (some places are outside the frame: a rune under a star).
- The sigil player (`services/spellbook_page.py`, `scFit`): the box named is sized to fill the player's frame and
  moved so its middle is the frame's. A page without the attribute is measured by the browser, as before.

Every place that shows a sigil goes through the player (`SigilView`, the Stage's casts, the contact sheet), so all of
them get it.

## Steps

1. `box` on drawn and made frames; `data-drawn-box` in the page; `scFit` reads it.
2. Tests: `tests/test_sigil_frames.py` (every frame's box; a triangle measured by its points).
3. A look: a contact sheet across the eight schools and levels 0 to 9.
