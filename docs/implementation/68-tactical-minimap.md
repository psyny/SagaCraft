# 68 - The minimap on the tactical map

Status: Done (2026-11-29)
Requirements: LOC-151, LOC-152
Depends on: 64 (the minimap), 65-67 (the tactical map)

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## Design

- **Its look on the tactical map**: the board from above in the tactical map's own colours (what moving in costs:
  white, yellow, orange, red; known tiles darker, the ones players don't know nearly black; a highlight darkening the
  others; Radar: black tiles outlined in those colours), not the painted picture; creatures' dots as before. Drawn in
  the browser from the map (no picture to make: nothing cached).
- **The camera's view on it**: the ground the 3D camera sees (the screen's corners on the board) outlined, the 2D
  map's box's counterpart, following the camera as it turns, moves and zooms (a few times a second).
- **Click or drag on it**: the camera's centre goes there (a short glide; dragging follows), keeping its turn, tilt and
  zoom. (Before, a click at the whole board's zoom took the camera back to the board's middle.)

## Steps

1. The view: a `pan` camera command; the camera's ground view reported (throttled) while the minimap shows.
2. The minimap: the board's look (a canvas from `buildBoard`), the camera's view as a polygon; the Map Set's wiring.
3. Check in the running app; docs.

## What was built

- `TacticalView`: a `pan` camera command (centred on a point, the pose otherwise kept; a 160 ms glide) and
  `onCamera`: after a draw, the screen's four corners cast on the ground (`y = 0`; past the horizon, as far as the
  board reaches that way) and the camera's centre, in map px, at most every 120 ms (and once when it stops); one draw
  when the minimap turns on.
- `Minimap`: `tactical` (fog, DM, look, the camera's view): a canvas of the board's tiles in their colours (walls as
  strokes), the view as a polygon and a dot; no 2D picture is made meanwhile. The Map Set passes it and turns the
  minimap's clicks into `pan`. Test: `Minimap.test.tsx`.

## Checked

- Tests: frontend (334), typecheck and build (the server is unchanged).
- In the running app: the minimap on the tactical map in the board's colours with the isometric camera's view (a
  diamond, from a corner) and its centre; zoomed in, a click on the minimap moved the camera there, same angle and
  zoom; the perspective camera's view (at the whole board's zoom it reaches past the map: only its near edge shows).
  The Saga's data was restored afterwards.

## Changes from the draft

- "Should change style": read as the minimap taking the tactical map's own look (its colours), as the board seen from
  above.
- **Added**: the ground the camera sees, outlined on it (the 2D map's box's counterpart), so it shows where you look.

## Not checked

- Radar's minimap in the app (the same drawing, outlines instead of fills); touch dragging on the minimap.
