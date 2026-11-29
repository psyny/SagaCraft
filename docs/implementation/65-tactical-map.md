# 65 - The tactical map: a 3D view of a map Set

Status: Done (2026-11-28)
Requirements: LOC-121..LOC-129, TPL-25, SAGA-17
Depends on: 62 (movement: elevation, walls, blocked tiles, the planner), 63, 64

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## Goal

A map Set can show its map as a **tactical map**: a 3D board where the terrain's heights are plain to see. The DM turns
it on or off from the Map's menu (next to the location and layer pickers; off by default); everyone looking at the
Set sees it. It's a view of the same map: the same tokens, planner, drags and clicks.

## Design

- **The board** (square or hex): each tile of the grid is a block whose top is at its elevation (in the map's units,
  a tile's width being its distance: 5 ft high on a 5 ft grid is one tile's width); its colour is the painted terrain's
  (white where nothing is painted). Blocked tiles have no block (a hole). Walls stand on their edges. Players see
  the tiles they know (known ones greyed, as in 2D); the DM sees all, the ones players don't know dimmed.
- **Tokens**: a chess-piece-like piece standing where the token is (its tile's top, plus its elevation), its picture
  on top as an image that always faces the camera, its border in the token's colour. An elevated token has a line down
  to the ground and a ring there marking its tile; a ring at its base marks the tile it stands on. Clicked, a token does
  what it does in 2D (its menu, its sheet, picking it for a move); the DM's Move tool drags it onto a tile.
- **The planner**: clicking tiles plans a route as in 2D (the route drawn over the tiles' tops, its card at its end
  with ↶ ✕ ✓), the reachable tiles tinted; the same rules and checks.
- **Styles** (the Saga template, Locations → World map / Local map → Tactical map): **Army board** (shaded blocks, soft
  light, outlines) or **Radar** (a sci-fi wireframe: dark translucent blocks with glowing edges).
- **Each member's own options** (User page, off by default): anti-aliasing, contact shadows (shadows cast by the light
  onto the board: depth at a glance). They cost the most to draw.
- **Camera**: drag to turn around the board, right-drag (or two fingers) to move, wheel to zoom; it starts looking at
  the board from the south, a little from above.
  It follows the Set's view (centre and zoom; each viewer keeps their own angle): Focus on a token, a received Grab
  attention, a ping's notice and the minimap make it glide there. The DM's Grab attention sends the 3D camera's centre
  and zoom (players in 2D get that view as usual).
- **Tech**: three.js (already the dice's), WebGL 2 (every current browser: Chrome, Edge, Firefox, Safari 15+, iOS and
  Android). Without WebGL the Set says so and the DM can turn the tactical map off (the 2D map always works).
- **Not in 3D** (the 2D map has them): labels, links' icons, paths and regions, the fog's look, pings' marks (pings
  still go out), the highlight, routes' animation.

## Steps

1. Server: the Set's `tactical` setting and its command; the template's tactical style per map kind; members'
   `tactical_aa` and `tactical_shadows` (migration); tests.
2. The 3D view (`maps/tactical/`): the board from the map (pure layout, tested), styles, tokens, walls, picking and
   dragging, routes and their card, reach; lazy loaded.
3. The Map Set: the toggle, the view in place of the 2D map, its callbacks; the template's style; the User page.
4. `make gpu-check` with the board; check in the running app; docs.

## What was built

- Server: the map Set's `tactical` (`tactical.set`, in its template settings, rendered to everyone); the template's
  `tactical` (`{world: {style}, local: {style}}`, `domain/movement.clean_tactical`, command `tactical.set`), given with
  a map as `tactical`; members' `tactical_aa` and `tactical_shadows` (migration `a8c2e5f1d473`, `PATCH /me`).
  Tests: `tests/test_tactical.py`.
- `maps/tactical/board.ts` (pure, tested): the board from a map as this viewer has it (blocks, colours, holes, walls,
  tiles' tops). `scene.ts`: the 3D objects (board, token pieces, routes, reach) in each look, shared with
  `gpu-check.html`. `TacticalView.tsx` (lazy loaded): renderer, camera and OrbitControls, picking (raycast), the DM's
  drags (the piece follows the pointer), route cards, render on demand.
- The Map Set: the Tactical button, the 3D view in place of the 2D map with the same callbacks per mode (players'
  sheets and planning, the DM's Select menu, Move drags, Plan); the zoom buttons hidden in 3D; the minimap without
  its view box in 3D (its clicks move the camera).
- Template › Locations › World map / Local map: a "Tactical map" look (Army board / Radar). Saga → User: the two
  options.

## Checked

- Tests: backend (`test_tactical.py`, the whole suite), frontend (`board.test.ts`; 330 tests), typecheck and build.
- `make gpu-check` (run through its page in headless Chrome; Node isn't installed on this machine): 88 checks, all ok
  on Metal and on software rendering (SwiftShader), the 8 tactical ones included (square and hex, both looks, with and
  without shadows and anti-aliasing). OpenGL isn't available on this Mac; Direct3D (Windows) wasn't checked.
- In the running app (a hex map with towers, holes, walls and an elevated token): Army board, Radar, shadows and
  anti-aliasing render; the DM's planner (route over a tower, its card and buttons), a token's menu (Select), Focus on
  it (the camera glides there), a Move drag (the piece follows; the move is saved); a player's view (only known tiles,
  greyed out of sight). The Saga's data was restored afterwards.

## Changes from the draft

- **"Two techs, one for compatibility"**: one, three.js on WebGL 2, which every current browser has (Chrome, Edge,
  Firefox, Safari 15+, iOS, Android). The compatible fallback is the 2D map, which always works: without WebGL the Set
  says so and the DM turns the tactical map off.
- **"A line from the token to its point, a circle at the end"**: every token is a piece (pedestal at its point, a stem
  up to its picture); an elevated one also has a dashed line down to a ring on its tile, as the draft's elevated
  tokens. A picked token gets a gold ring at its base.
- **Added**: the camera follows the Set's view (focus, grab attention, pings' notices, the minimap) and the DM's grab
  sends the 3D view; the route's card is placed past the route's end, away from it; tokens show their initials while
  their picture loads.
- **Not in 3D**: labels, links' icons, paths and regions, the fog's look, pings' marks, the highlight, routes'
  animation (the 2D map has them).

## Not checked

- Direct3D (Windows) and OpenGL backends, Firefox and Safari (three.js's own shaders; the GPU check passes on Metal and
  software); touch gestures on a real phone or tablet; very large maps' speed (one instanced mesh for all blocks).
