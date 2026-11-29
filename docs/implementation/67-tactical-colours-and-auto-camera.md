# 67 - The tactical map's colours, looks and camera; the auto camera

Status: Done (2026-11-29)
Requirements: LOC-143..LOC-150; LOC-132, LOC-134, LOC-127, TPL-25 changed
Depends on: 65, 66 (the tactical map), 59 (planned moves), 39 (drags), 34 (actions' notices)

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## Design

- **Pieces**: a size 1 token's disc touches its tile's edges (the block's inscribed circle); an elevated token's mark on
  the ground is its base's shape and size (a disc, or its tiles' outline), not a ring.
- **Tile colours** (replacing the painter's colours and plan 66's inset, which read as confusing): what moving into a
  tile costs, its own cost times the active temporary effects on it: **white** (normal), **yellow** (×2), **orange**
  (×3), **red** (×4 and more), blended between; soft tones. Known tiles out of sight darker; tiles players don't know
  (the DM's) darker still. A highlight darkens the others, as before. The map's "depth" setting goes.
- **Looks per map** (the map editor's Tactical tab, with the height scale): **Board** (was "Army board", the default)
  or **Radar**. The Saga template's look goes. **Height scale**: ×0.1 to ×4 by 0.1, ×0.2 by default; walls' height
  follows it.
- **Radar**, readable first: tiles flat black with their outlines in the Board colours (cost, known, hidden); walls as
  in Board with a lighter wire contour; pieces as in Board but darker, with a contour in their colour.
- **Camera**: − and ＋ back (they zoom the 3D camera); a **magnifier** next to Home: close on the picked token (planned,
  or its menu open), else the last tile clicked; **isometric by default**.
- **Others' drags in 3D**: the piece stands where it would land, as in 2D.
- **Auto camera** (2D and 3D; each viewer's toggle by Ping, kept in their browser): when on, the view goes to what
  happens: a token someone else drags (where it would land), a move someone else plans (its route's last point), a
  character an action runs on (its token: a new live message to everyone who sees the character, live link screens
  too). About ten tiles around. Grab attention still works, and anyone can pan and zoom away: the next event takes the
  view again. Not one's own drags and plans (the view would move under one's hand).
- **Animated views**: in 2D the view glides (a CSS transform animated in the browser, saved at the end) to a grab
  attention, a focus, a ping's notice and the auto camera's events; the 3D camera already glides.

## Steps

1. Server: the map's tactical `style` (with the height scale; `depth` gone), the template's look removed; the
   `action_focus` message; tests.
2. Board and scene: colours by cost and fog, discs, ground marks, walls' height, Radar's materials and contours;
   tests; `make gpu-check`.
3. The view and the Set: zoom buttons, magnifier, isometric default, others' drags, the auto camera, 2D glides; the
   editor's look picker.
4. Check in the running app; docs.

## What was built

- Server: the map's `tactical` is `{style, height_scale}` (×0.1–×4, ×0.2 by default; `depth` gone); the template's
  `tactical` and its command removed (an old one is ignored). `hub.action_focus` (to every screen that sees the
  character, live link screens as viewers) after an action on a character. Tests: `test_tactical.py`,
  `test_small_improvements.py`.
- `board.ts`: colours by cost (`costColor`, `movement.tileCost`), fog and highlight; walls scaled. `scene.ts`: Board
  and Radar materials (Radar: black blocks, vertex-coloured outlines, wall and piece contours), the tangent disc, the
  base-shaped ground mark and picked band. `TacticalView`: camera commands `in`, `out`, `look`; others' drags.
- The Map Set: − ＋ and Look closely in 3D, isometric by default, the auto camera (its toggle, the socket's drags,
  routes and action focus), `glideView` (2D views animated on the zoomed layer's transform, the view set at the end;
  a pan or zoom stops it). The editor's Tactical tab: Board or Radar, the new height slider.

## Checked

- Tests: backend (the whole suite), frontend (333), typecheck and build; `make gpu-check` (through its page; no Node
  here): 88 checks, all ok on Metal and on software rendering.
- In the running app (a hex map with every cost, known and hidden tiles, towers, walls, a raised size 2 token):
  Board colours, isometric by default, the camera buttons, Look closely on a picked token (its ground mark and gold
  band in its base's shape), Radar; the auto camera on a player's screen following the DM's drag (on a map enlarged
  for the check: on a small map ten tiles around is the whole map). The Saga's data was restored afterwards.

## Changes from the draft

- **"Location settings"**: the look and the height scale are each map's own, in its editor's Tactical tab (the
  location's map settings), next to their preview.
- **Height scale** ranges ×0.1 to ×4 (by 0.1, as asked; ×0.2 by default).
- **Terrain cost colours** include active temporary effects, stacked as the movement rules do; costs between whole
  numbers blend.
- **Known and hidden** tiles keep a hint of their cost colour, darkened.
- **The auto camera** reacts to others' drags and plans, not one's own (the view would move under one's hand); a move
  being made counts as a planned one (its route's end); an action counts on the map shown, when the character's token
  is there.
- **Look closely** uses the planned token, else the token whose menu is open, else the last tile clicked.
- **Added**: the picked token's gold band follows its base's shape too; others' drags show in 3D (the auto camera
  follows them there).

## Not checked

- The auto camera on an action and on a planned route in the app (the server's message is tested; the map's handling
  is the same path as drags); the 3D camera following it; Direct3D and OpenGL, Firefox, Safari and touch.
