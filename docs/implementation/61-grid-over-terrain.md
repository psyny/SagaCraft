# 61 - The grid's layer: on top, or over the terrain

Status: Done
Requirements: LOC-101
Depends on: 59-styles-player-view-tactical-moves (grid styles and glow), 48-map-painter-layers

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted, once done).

## Goal

The map's grid settings get a **Layer**:

- **On top** (the default, what maps had): the grid over the whole map.
- **Over terrain**: over the painted terrain and routes (roads, rivers), under the scenery (landscape: trees,
  mountains, buildings), boundaries (walls, fences), effects and features.

Whatever the layer, highlights, previews and the map tools (tile highlights, a dragged token's landing tiles, routes
and movement costs, the painter's brush, links, paths, regions, labels, tokens) stay on top of everything.

## Design

- **Server** (`domain/maps.py`): `GRID_LAYERS = ("top", "terrain")`; the grid's `layer` ("top" by default; older maps
  read as "top"), set with `grid.set` like the other grid settings.
- **The painter draws it** (`maps/painter/renderer.ts`): with the grid over the terrain, the ground pass (terrain,
  routes) is drawn into a texture of its own, then a small **grid pass** (`maps/painter/gridPass.ts`) draws it with the
  grid into the painting's texture, and the sprites (scenery, boundaries, effects, features) go over that as before. A
  texture and a cheap full-canvas pass more, only for maps with the grid there. The pass reads the ground's colour, so
  Contrast and Inverse work as on top; it draws the line's style and glow, and on map Sets no lines on tiles the fog
  hides from the viewer. The fog is drawn over it by the map shader (the lines fade into it like the terrain).
- **Shared GLSL** (`maps/shader.ts`): the grid's geometry (a point's tile, the tile's centre and corners) and the line
  (its coverage, glow and colour) are one piece of code used by the map shader and the grid pass.
- **The map shader** draws no lines nor glow where the painter drew them (`uGridUnder`), except in the fog editor
  (flat fog) on unknown tiles, where the fog covers the painting: their lines stay on top, so the DM sees the tiles
  to paint. The flat fog's grey line between tiles of different states stays on top too.
- **Only on painted maps**: a map of pictures alone has no terrain to sit on, so its grid stays on top; while the
  painter's shaders build (or if they failed), the grid is drawn on top too. The pictures are drawn over the painting
  (as before), so on a painted map with pictures the grid is under the pictures.
- **Highlights and tools**: they are drawn over the map's canvas (SVG and HTML), so nothing changes for them.
- **UI** (`maps/tools/GridTool.tsx`): Layer: **On top** / **Over terrain**, with a line saying what it does (or, on a
  map without painting, that its grid stays on top).
- **The painter's cache**: a still painting is drawn again only when what it shows changes; with the grid in it, that
  includes the lines' look, width and glow (they follow the zoom) and, on map Sets, the viewer's fog.

## What was built and checked

- Server: `GRID_LAYERS`, the default, `grid.set`, older or unknown values read as "top". Tests: `test_grid_layer`.
- `maps/shader.ts`: `GRID_GEOMETRY` and `GRID_LINE` (shared), `uGridUnder`; `maps/painter/gridPass.ts`; the painter's
  fourth program and its ground texture (`renderer.ts`, `gridDrawn`); `MapRenderer.tsx` passes the lines (`lines`).
  Tests: the grid pass draws (ground, then the pass), the cache, none while building, the shared GLSL; the Grid tab's
  Layer.
- `make gpu-check` (headless Chrome on this Mac: SwiftShader and Metal; OpenGL can't start a WebGL context here):
  every check passes, the painter's draw now also with the grid over the terrain.
- In the running app, on a painted hex map (Test Saga's "New location": desert, pine and oak forests, fences): on top,
  the lines cross the trees and fences; over terrain, they go under them. The Forest tool's brush preview is drawn
  over the trees. With the fog on, the editor keeps lines on unknown tiles; on visible and known tiles they're under
  the trees. The DM's player view as a player, on a map Set (soft fog): lines under the trees, greyed on known
  tiles, none in the fog. The map's data and the live map Set were restored after.

## Changes from the draft

- **Only on painted maps**: "over terrain" needs a painting; a map of pictures alone keeps its grid on top (the Grid
  tab says so), and pictures on a painted map stay over the painting and its grid.
- **The fog editor**: unknown tiles keep their lines on top (the fog covers the painting there; the DM needs to see
  the tiles to paint the fog).
- **Names**: the setting is "Layer", its choices "On top" and "Over terrain".

## Steps

1. Server: the setting, its default, `grid.set`; tests.
2. Shader: the shared grid GLSL; the map shader's `uGridUnder`.
3. Painter: the grid pass and its texture; MapRenderer passes the lines' widths and the fog.
4. The Grid tab's Layer; frontend tests; `make gpu-check`.
5. Check it in the running app on a painted map: on top and over terrain, a map Set, tools and highlights over it
   (a hex map; square grids by the tests and `make gpu-check`).
