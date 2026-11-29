# 66 - The DM's fog view, the dice tray's Roll, and the tactical map's upgrades

Status: Done (2026-11-29)
Requirements: LOC-130..LOC-142, SET-114 (changed)
Depends on: 65 (the tactical map), 62 (movement), 59 (planned moves, highlight)

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## Fixes

- **The DM's fog on a map Set (Play)** is the players' (the same display and fog, nothing seen through), so the DM sees
  what they show without the player view. With the **Fog** tool picked, the fog's **edit view** instead: no fog effect;
  visible tiles in full colour, known ones in greyscale, hidden ones in a much darker greyscale; a thick grey line where
  visible tiles meet known ones, a thick black line where hidden tiles meet the others. A new mode of the map shader
  (`uMode` 2), so `make gpu-check` builds it. Build keeps its flat, see-through fog.
- **The dice tray's Roll** (at the end of your waiting dice) gets a solid background: it was see-through gold over the
  3D scene.

## The tactical map

- **Camera buttons** (the zoom toolbar, by Ping, in 3D): **Home** (the picked token, else the map's centre, from the
  diagonal nearest the current view, 45° up), **turn left / right** (90° around the vertical, gliding), and the
  **cube**: perspective ↔ isometric (an orthographic camera: every tile the same size), each viewer's, kept in their
  browser. The board starts as Home with no token.
- **The map's tactical settings** (its editor's new **Tactical** tab, map command `tactical.set`, given with the map):
  **height scale** (×0.25 to ×4: terrain and tokens' elevation) and **difficult terrain's depth** (0 to 30% of a tile,
  not scaled by the height scale). The editor **previews** the tactical map (a Tactical button in its bar; opening the
  tab turns it on); its tools are left out meanwhile.
- **Players' own Tactical button** (their Set bar): on or off for them; the DM's toggle stays everyone's, and a
  player's own choice holds until the DM changes it.
- **Difficult terrain** (tiles costing more, active temporary effects): the tile's rim stays at its top, its inner 70%
  is sunk by the map's depth.
- **Hidden tiles** (players don't know them) are nearly black in the DM's 3D.
- **Pieces**: size 2 and up stand on a base the shape of their tiles (as their 2D outline), not a disc; the picture
  sits closer (half the stem); an elevated token's line down is thick dashes.
- **Drags**: pressing a token with Move never turns the camera (the press is caught before the camera's controls); the
  piece stands where it would land.
- **Planned moves glide** in 3D as in 2D (the Set's speed); routes and glides climb on the tile they leave and drop on
  the tile they reach (up, then across; across, then down).
- **Tile info**: double-clicking a tile with Select opens a small window: its movement cost, height, temporary
  effects, walls (what the viewer knows). More can go there later.
- **The DM's menu in 3D** shows what works there: the location and layer, Tactical, Grab attention, Selection (the
  edit tools, the daytime and the weather are hidden; an open edit tool goes back to Selection).
- **Highlight** works in 3D: brush strokes on tiles, regions, on and off; the board darkens the other tiles and tints
  the brush and the hidden highlight's tiles.

## Steps

1. Server: the map's `tactical` settings (normalised, `tactical.set`), merged into the map's `tactical` with the
   template's look; tests.
2. The fog's edit view (shader, renderer, the Set's display); the dice tray's Roll.
3. The 3D board and objects: height scale, difficult tiles, hidden tiles, the highlight (board.ts); bases, stems,
   dashes, stepped routes, plates (scene.ts); tests.
4. The view: cameras and their buttons, the drag's capture, glides, painting, double-click; the Map Set's wiring
   (players' toggle, the menu in 3D, tile info); the editor's Tactical tab and preview.
5. `make gpu-check`; check in the running app; docs.

## What was built

- Server: a map's `tactical` (`height_scale`, `depth`; `domain/maps.normalize_tactical`, `set_tactical`, map command
  `tactical.set`), merged into the map's `tactical` with the template's look. Tests: `test_tactical.py`.
- The map shader's third mode (`uMode` 2, `FogDisplay` `'edit'`): known tiles `0.22 + grey × 0.62`, hidden
  `0.07 + grey × 0.22`, thick lines from 8 samples of the fog around each pixel (in a loop, read directly: see
  `stateAt`). The map Set: the players' display and no see-through in Play, the edit view with the Fog tool, Build
  unchanged. The tray's Roll: a solid background.
- `board.ts`: the height scale (`lift`), `difficult`, hidden tiles nearly black, the highlight's darkening, `stepped`
  and `alongSteps` (tested). `scene.ts`: insets (an instanced extruded rim), footprint bases, a shorter stem, thick
  dashes, `tilePlates`, stepped route tubes.
- `TacticalView.tsx`: a perspective and an orthographic camera (poses: target, turn, tilt, zoom; glides between them),
  `camera` commands (home, turns), native pointer listeners (the press caught in the capture phase), painting,
  double-click, glides of pieces, the route card's side by least coverage.
- The Map Set: players' own toggle (`sagacraft.tactical.<set>`), the camera buttons and the cube
  (`sagacraft.tactical.iso`), only Selection in the DM's 3D menu, Highlight and tile info wired (`TileInfo.tsx`,
  tested), glides' tiles. The map editor: the Tactical tab (`tools/TacticalTool.tsx`) and its preview.

## Checked

- Tests: backend (the whole suite), frontend (333; `board.test.ts`, `TileInfo.test.ts`), typecheck and build.
- `make gpu-check` (through its page in headless Chrome; no Node on this machine): 88 checks, all ok on Metal and on
  software rendering, the map's edit view and the tactical scene's new parts included. OpenGL isn't available on this
  Mac; Direct3D wasn't checked.
- In the running app (a hex map with towers, holes, walls, difficult tiles, a raised size 2 token, a size 3 token):
  the DM's 3D menu, insets, footprint bases, dashes, nearly black hidden tiles; Turn left (counter-clockwise),
  isometric; a highlight stroke in 3D; a tile's info by double-click; a planned route climbing and dropping, its
  card beside it, the glide climbing onto a raised tile; a player's own Tactical button; the DM's fog as players see
  it and the Fog tool's edit view; the editor's Tactical tab, preview and height scale (saved, players get it); the
  tray's Roll. The Saga's data was restored afterwards.

## Changes from the draft

- **The cube** switches perspective and isometric (orthographic), as the user chose.
- **"In the location settings"**: the height scale and the depth are each map's own (its editor's Tactical tab, next
  to its preview); the look stays the Saga template's, per kind of map.
- **Players' Tactical button** is for their screen only; the DM's stays everyone's, and a player's choice holds until
  the DM changes it (so a DM switching to 3D for a fight brings everyone along).
- **Difficult terrain** includes active temporary effects; one depth whatever the cost.
- **Big tokens' bases** follow their tiles on square grids too, not only hex, for the same reason.
- **Thick dashes** are small cylinders: WebGL draws lines one pixel wide everywhere.
- **The fog's edit view** lifts known and hidden tiles off black (otherwise, on a dark map, hidden tiles and the black
  line between states were the same black).
- **Tile info** is on the tactical map (where the draft put it), for players too (what they know).
- **Highlight in 3D**: a press paints instead of turning the board; turn with the buttons, right-drag to move.
- **The drag conflict** was mostly gone after plan 65's last fix; the press is now caught before the camera's controls
  see it, so they never start.
- **Added**: the route's card goes on the side that covers the least of the route (a route doubling back hid under
  it); the turn buttons' icons show their direction.

## Not checked

- Direct3D (Windows) and OpenGL backends, Firefox and Safari; touch (a finger paints the highlight, two fingers move
  and zoom) on a real device; the Radar look and square grids with the new parts in the app (the GPU check builds
  them); a player's double-click; very large maps (the board rebuilds on each highlight stroke).
