# 97 - Actors Scene: boundary clusters

Status: Done (2026-12-10)
Requirements: SET-30 (changed), SET-121
Depends on: 34 (margins, card size, scatter), 96 (takes)

From the user's request: "on each side, how cards are organized as we add them. If there's only 1 card on the
side, we add it to the center of its region (considering the margins and the neutral zone). The second card is side
by side, the third is a new row but a triangle (in the middle). So it's always a cluster centred in their left or
right region, trying to keep the number of rows and cols constant. When there are too many cards and they don't fit,
we start decreasing card size to fit."

## Goal

The Boundary layout reads as two groups facing each other: the party in a cluster in the middle of the left side,
the others in a cluster in the middle of the right side. Each cluster grows evenly as creatures join, and its cards
shrink when it no longer fits its side, so no creature falls off the scene.

## Out of scope

- The other layouts (grid, row, column, circle, turn bar, free).
- New settings: the boundary keeps spacing, neutral zone, scatter, the margins and the card size.

## UX

The DM picks Boundary (Dialog starts with it) and adds creatures; nothing to set. Each side fills like this:

| Cards | Rows (top to bottom) |
|-------|----------------------|
| 1 | 1, in the middle of the side |
| 2 | 2 side by side |
| 3 | 2, then 1 under their middle (a triangle) |
| 4 | 2, 2 |
| 5 | 3, then 2 centred |
| 7 | 3, 3, 1 |
| 9 | 3, 3, 3 |

When the cluster doesn't fit at the tab's card size, its cards get smaller (each side on its own: a horde on the
right doesn't shrink the party). Cards animate to their new places as the cluster grows, as they do now.

## Design

Pure frontend layout (`stage/sets/actorsScene/layout.ts`, `boundaryRects`); no data change.

- **Regions.** Each side is `width × (1 − neutral %) / 2` wide; its cards stay the sides margin from both its edges
  (the scene's edge and the neutral zone), under the top margin and above the bottom padding (16 px, as the circle).
- **Balanced cluster.** `cols = ⌈√n⌉`, `rows = ⌈n / cols⌉`; full rows from the top, the last row centred. The left
  side fills each row from its outer (left) end inwards, the right side mirrors it (as before: first cards at the
  scene's edges).
- **Centred.** The cluster is centred in its region on both axes.
- **Fit.** The scale is the tab's card size, or less if the cluster doesn't fit the region. When the balanced split
  has to shrink, every other split (rows × columns) is tried: of those within 10 % of the biggest scale, the one
  nearest the balanced split wins. So a short, wide scene can still show a row at full size, while a small shrink
  keeps the balanced shape. Cards never get smaller than 25 %; past that the cluster spills down from the top margin
  and inwards from its outer edge.
- **Scatter** stays as it is, each card's own shift on top of its place.
- Grab attention (`actorRect`) and drag to reorder use the same rects: nothing else changes.

## Steps

- [x] `boundaryRects`: regions, balanced split, fit search, centring, mirrored order.
- [x] Tests in `layout.test.ts` (replace the corner-filling ones).
- [x] Docs: `concepts/stages.md` (layouts table), `requirements.md` (SET-30, SET-121), `glossary.md`, roadmap,
      `open_questions.md`.
- [x] Full checks and a look in the running app (1, 2, 3, 5 and many creatures per side).

## Tests

Unit (`layout.test.ts`): one card in the middle of its region (with and without a neutral zone); two side by side;
three as a triangle; 4, 5, 9 balanced; the right side mirrored; many cards shrink to fit, each side its own scale,
never below 25 %; the card size caps the scale; a short wide scene takes a row at full size, a small shrink keeps the
balanced split; scatter as before; cards stay on the left and right of the neutral zone.

## Open points

None.

## Changes from plan

None. `gridRects` lost its right-to-left fill, which only the old boundary used.

