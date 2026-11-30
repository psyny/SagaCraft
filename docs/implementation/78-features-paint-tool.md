# 78 - Features as a paint tool

Status: Done (2026-11-30)
Requirements: LOC-51 (rewritten), LOC-163, LOC-164, LOC-165, LOC-166, LOC-167, LOC-168, LOC-169
Depends on: 48-map-painter-layers, 74-storybook-local-maps, 77-overhead-local-map-art

## Goal

Features stop being a list of named things added with ＋. The Features tool works like the other painter tools
(Paint, Erase, Pick, colours), plus Select: the selected feature shows a box with handles to move, resize and turn
it, and its looks (the type's variants) are one click away. Things that cover ground rather than stand alone
(single trees and rocks, barrels and crates, gravestones, debris, alien growth) move to Scenery, painted one a tile.
The same on world and local maps.

## Out of scope

- Selecting several features at once (a box, Shift+click), copying and pasting them.
- Thumbnails of the types and looks in the pickers (they stay names).
- Turning world maps' standing art in 3D: a turn tilts the picture in the map's plane; Mirror is the useful turn for
  standing art.
- The tactical map (3D) still draws no painting (plan 67).

## UX

The DM, preparing a map in the map editor (mouse or touch). The Features tool's row:

- **Painting** (no feature selected): Theme ▾, Category ▾, Type ▾ | Size ▾ (a range, From and To: 25% to 400%),
  Rotation ▾ (a range: -180° to 180°), Offset X ▾ and Offset Y ▾ (ranges: -100% to 100%, half a tile: its edges),
  Mirror, Look (Random, or one of the type's looks) | Snap ▾ (Tiles; Tiles, edges, corners; Free) | Paint, Erase,
  Pick, Select | the three colours, ↺. Each one placed takes a size, a rotation and offsets at random within the
  ranges (equal ends: always that; an offset moves it from where it snaps, onto the next tile if past its own); the
  outline shows the next one, already rolled.
  - Paint: the feature's outline follows the pointer (snapped); a click places one; a drag places a row, one per
    snapped spot at least the feature's width apart. One undo step per click or drag.
  - Erase: the feature under the pointer is outlined; a click or a drag over features takes them away (one step).
  - Pick: a click on a feature takes its type, colours, size, rotation, mirror and look (both ends of each range),
    then Paint again.
- **Select**: a click picks the feature under the pointer (the nearest in front); it shows a dashed box with four
  corner handles (resize) and a knob above it (rotation, by 15°; Shift: free). Dragging the feature moves it
  (snapped). The row then shows the selected one: its name ✕ | Size, Rotation, Offset X, Offset Y (no handles for
  these), Mirror, Look | Snap | Hidden (eye),
  Delete | modes | its colours, ↺.
- Keys while the tool is open: `[` `]` size −/+ 10% (painting: both ends), R a quarter rotation (Shift+R back;
  painting: the range), M mirror, L the next look, Delete or Backspace the selected one, Esc deselects (then closes
  the tool).
- Features hidden from players get a dotted outline while the tool is open (they used to be marked in the list).

Moved to Scenery (one a tile, thinned by Density): Trees and rocks (oak, pine, birch, willow, palm, snag, stump,
log, outcrop, rock shelf, shale formation), Supplies and remains (barrels, crates, sacks, gravestones, debris), and
Future's Alien growth (bioluminescent tree, fan cluster, mineral outcrop). Saved features of those types become
scenery on their tile the next time the map is read.

## Design

- **Data** (a layer's `paint.features`): `{"id", "type", "tile": [c, r], "size", "variant", "colors", "name",
  "hidden", "angle"?, "flip"?, "offset"?}`.
  - `size`: 0.25 to 4 (was whole tiles 1 to 4), times the type's height.
  - `angle`: degrees clockwise, [0, 360), kept when not 0.
  - `flip`: mirrored, kept when true.
  - `offset`: `[dx, dy]` from its tile's centre in tile sizes, each within ±0.75, kept when not 0. Its tile stays the
    one it stands on (players see it when they see that tile).
  - `name` stays stored (the DM's; players never get it) but has no editor any more.
  - At most 500 features a layer (was 300): painting makes more of them.
- **Commands** (map commands, each one undo step): `paint.features.add` `{features: [...]}` (up to 100 at once),
  `paint.features.save` `{feature: {id, ...changes}}`, `paint.features.delete` `{id}` or `{ids: [...]}`.
- **Moved types**: the catalogue builder (`backend/scripts/storybook_catalogues/local.py`, `future.py`) emits them
  as scenery with `"placement": "tile"` (one at each painted tile's centre) and a small jitter (new for that
  placement); their category's `per_tile` is 1. Their sprites keep their names. `map_paint.normalize_paint` turns
  saved features of a moved type into scenery on their tile (when it has none), in their colours.
- **Drawing**: `painter/sprites.ts` places a feature at its tile's centre plus its offset, at its size, mirrored and
  turned; pictures get a turn (a new per-instance attribute in the sprite shader, `aTurn`), around their anchor.
- **The tool** (`painter/tools.tsx`, `useFeaturesTool`): modes Paint, Erase, Pick, Select; its overlay (the
  outline, the selection box and handles) goes in the map overlay's children. Geometry is pure in
  `painter/features.ts`: a feature's box (its look's parts, sized, mirrored, turned), what's under a point, snapping.
- Visibility unchanged: players get features on tiles they see, never hidden ones or names (`map_paint.render`).

## Steps

- [x] Server: feature fields, `paint.features.add`, `delete` with ids, moved types read as scenery.
- [x] Catalogue: move the types to Scenery (builder sources), rebuild; `tile` placement's jitter.
- [x] Drawing: offset, size, mirror, turn; the shader's turn; gpu-check.
- [x] The tool: modes, outline, selection box and handles, keys; no list.
- [x] Tests, app check, docs.

## Tests

- Backend: feature fields' checks (size, angle, flip, offset), adding several, deleting several, moved types become
  scenery on their tiles (and a feature on a tile that has scenery is dropped), the catalogue's moved types,
  players never get hidden features or names.
- Frontend: features geometry (box, hit, snap), sprites (turn, mirror, offset, size), the tool (paint a click and a
  row, erase, pick, select and change, keys), the row has no list.

## What was built

- `domain/map_paint.py`: `save_feature` takes size 0.25 to 4, `angle`, `flip`, `offset` (defaults not kept);
  `add_features` (all or none, up to 100), `delete_feature` with `ids`; `_TO_SCENERY` and `_features_to_scenery` read
  saved features of moved types as scenery on their tile. At most 500 features a layer.
- `services/locations.py`, `api/locations.py`: `paint.features.add` ("Features placed"), `paint.features.delete` with
  ids ("Features erased"); each one undo step.
- Catalogue: `Catalogue.one_a_tile` (`backend/scripts/storybook_catalogues/catalogue.py`); `local.py` and
  `future.py` emit the moved types as scenery (categories Trees and rocks, Supplies and remains, Alien growth;
  `per_tile` 1). Rebuilt: only the four additions JSON files changed, no sprite.
- `painter/sprites.ts`: `tile` placement's jitter; features at their point (`featurePoint`), size, mirror, turn, their
  parts with them (a mirrored spin turns the other way); `Sprite.angle`. `renderer.ts` and `spriteShader.ts`: a sixth
  per-instance attribute, `aTurn` (24 floats an instance).
- `painter/features.ts`: a feature's box, what's under a point, snapping, handles, angles, sizes.
- `painter/tools.tsx`: `useFeaturesTool` rewritten (Paint, Erase, Pick, Select; Size and Rotation ranges with the
  next one's values rolled ahead, `turnRange`; Offset X and Y ranges, `offsetSpot`, `halfTile`; Mirror, Look, Snap; keys;
  the overlay: the next one's outline, the hovered one, the selected one's box, handles and knob, hidden ones dotted).
  `toolbar/MapTools.tsx`: Features is a row tool (no ☰ list, no ＋). `toolbar/widgets.tsx`: RangeTool (From and To
  sliders in a tray). `toolbar/icons.tsx`: MirrorIcon, LooksIcon.
- `gpu-check.html`: a style with more than 255 brushes is checked in parts (a palette holds 255); half its features
  turned and mirrored.

## Checked

- Backend: the map-paint tests (new: fields, several at once, moved types, the command and its undo steps) and the
  whole suite. Frontend: geometry, sprites (turn, mirror, offset, one-a-tile jitter), the tool (paint a click and a
  row, erase, pick, select, handles, keys, eye, delete, Esc), the whole suite, tsc and the build.
- GPU check: Metal and SwiftShader, all ok (the shaders build and draw, turned features included).
- In the app (Saga 4, a throwaway local map, deleted after with its undo steps): the Features row (no list), the
  outline following the pointer, a drag painting a row of carpets a width apart, R turning the next one, Select's box
  and handles on a turned bed, the knob turning it to 180°, a corner sizing it to 125%, a drag moving it, L and M; all
  saved. Erase over a row, Pick then Paint. Scenery's Trees and rocks and Supplies and remains: birches and
  gravestones one a tile. A hex grid: Tiles, edges, corners snapping a table to a hex corner. Ranges (a second
  throwaway map): Size 60% to 140% and Rotation -180° to 180°, two dragged rows of chests, each saved at its own size
  (70% to 140%) and rotation. Offsets (a third): Offset X 100%, Offset Y -100% to 100%: tables painted with their
  centres on their tiles' right edges, each at its own height.

## Changes from the draft

- What moved to Scenery: the local trees and rocks (11), barrels, crates and sacks, gravestones, debris, and Future's
  alien growth (3). The chest and everything one would turn (furniture, doors, stairs, stalls, vehicles, consoles)
  stayed features; so did every world feature (landmarks, vessels, creatures, birds and clouds): they are unique, and
  their standing art can't be painted as cover.
- Follow-up (the user's): painting's Size and Turn became ranges, and Turn is named Rotation; each one placed takes
  values at random within them. A rotation range runs from -180° to 180° so "a little either way" is one range.
- Follow-up (the user's): **Offset X** and **Offset Y**, ±100% a tile's edges, ranges when painting, the selected
  one's in its row (no handles). Measured from the point a feature stands on: its centre for overhead (local) art,
  its foot for standing (world) art, so world features stay standing where they did. An offset adds to the snapped
  spot; past the tile, the feature goes to the tile it lands on (players see it with that tile).
- Added beyond the draft: **Mirror** (the useful turn for standing art; a turn tilts it), **Snap** (tiles' centres;
  also edges' middles and corners, so a door can sit on a wall; free), keys, and Erase and Paint by dragging.
- Names: the list was where they were edited, so there's no editor any more; stored names stay (the DM's).
- Hidden features: a dotted outline while the tool is open, in place of the list's eye; the eye is on the selected
  one's row.
- The selection box is the parts' sprite frames, a little larger than the drawing where the art has margins.

## Not checked

- Touch screens (dragging handles with a finger; the handles are small on a phone).
- Direct3D, Vulkan and OpenGL (not on this Mac); turned world-map features in the app (unit tests only).
- Players' view in the app (hidden features and names are server-tested).
- Hundreds of features on one layer (hit testing goes through them all on every pointer move).
