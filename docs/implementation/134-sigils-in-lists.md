# 134 - Sigils in lists

Status: Done
Requirements: SAGA-34
Depends on: 124 (a spell read with its sigil), 132 (sigils fill their space)

## Goal

A sigil was seen only after opening a spell. In a list of hundreds of spells the sigils are what tells them apart at
a glance (the school's figure, the essence's colour), and what makes a player curious about one. A sigil player per
row is impossible: each is a frame with a WebGL canvas, and a browser allows about sixteen.

## Design

- The sigil player (`services/spellbook_page.py`) takes `sc.picture {id, spell, level, size}`: it builds the sigil
  off the page, draws it once, whole (no pen, no glow of its own), cuts the picture to the box it is drawn in (plan
  132) and answers `sc.picture {id, url}` with a PNG's data address, or null.
- `frontend/src/spellbook/sigilPictures.ts`: `sigilPicture(spell, level)`. One hidden player frame, started at the
  first picture asked for; two pictures made at a time; each kept for the visit (by spell and level); one that
  failed is asked again next time; a player that never answers doesn't hold the others back.
- `SigilThumb.tsx`: a place of 52 px that asks for its picture when it comes near the view
  (`IntersectionObserver`) and shows it with a glow of the sigil's own colour.
- The builder's options (`BuildTab.tsx`): an option whose category draws a sigil, and that has no picture of its
  own, shows it between its `?` and its name while its rules are closed (open, they show the sigil large).

`frameMessage` keeps only an image's data address from the frame's answer.

## Steps

1. `sc.picture` in the player; `frame.ts` reads the answer.
2. `sigilPictures.ts`, `SigilThumb.tsx`, the builder's rows, the styles.
3. Tests: `sigilPictures.test.tsx` (the answer read, one player, kept, shown), `tests/test_spellbook.py`.
4. A look: a wizard's spell list in the builder.
