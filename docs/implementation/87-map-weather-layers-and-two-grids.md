# 87 - Map weather among the map, by kind of map; two grids

Status: Done (2026-11-30)
Requirements: EFX-12, EFX-13, EFX-14, EFX-15, LOC-192, LOC-193
Depends on: 48-map-painter-layers (map weather), 49 (weather onto the map), 61-grid-over-terrain, 78-features-paint-tool

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted, once done).

## Goal

Map weather looks like it is part of the map:

- It has two layers: **At map height**, among the things on the map (mist between the trees: under the tall ones,
  over the short ones), and **Above the map** (over everything, as weather was until now).
- Wherever it lands, it lands on what is there. Rain sprinkles on trees, roofs and features, ripples on water,
  hisses on lava and splashes on other ground. Snow settles on top of things and melts in water. Behind a tree, a
  splash is hidden.
- Local maps (seen from straight above) get their own map weathers, with top-down landings: round rings, droplets
  thrown out along the ground, nothing squashed into an oblique ellipse.
- On the EFX page, Map weather is its own tab, with two lists: World maps and Local maps.

The map's grid gets two looks:

- **On top of the map**: over everything.
- **Over the terrain**: on the painted ground, under scenery, walls and features.

With both on, the top one shows only where something covers the terrain (trees, walls, pictures). The two never add
up on one pixel.

## Out of scope

- Weather inside buildings: a local map has no indoors; rain falls on roofs and floors alike.
- Per-effect heights among the map. The **At map height** layer has one height for all its effects.
- Puddles that grow, snow that builds up over minutes, wet ground.
- The tactical (3D) map's weather. It has none, as before.

## UX

The DM, preparing (EFX page) and playing (the map's Weather tool, on a Stage or in the editor).

- **EFX → Map weather**, a tab beside Environments and Fog presets. On top, **World maps** / **Local maps**. Then the
  list of that kind's weathers, as before: ＋ New, From an example…, Duplicate, Delete. The picked weather shows:
  - a live preview over a sample map (a world map seen from the front, or a local map seen from above);
  - its two layers' effects:
    - **At map height** (weather and fog; a **Height** slider: how high it reaches, in tiles);
    - **Above the map** (weather, fog, light, a vignette).
- A Saga starts with world presets (as before; Mist and Heavy rain now use the map's height for their mist) and
  local presets the first time Local maps opens: clear, light and heavy rain, thunderstorm, light and heavy snow,
  snowstorm, sandy wind, sandstorm, mist, fog bank, falling leaves, fireflies, emberfall, ashfall.
- The map's **Weather** tool lists the weathers for its kind of map (local maps: Local; others: World). A weather
  chosen before keeps working on any map.
- **Grid** (the map's Grid tab): **Lines** has two tabs, **On top of the map** and **Over the terrain**. Each tab
  has Show, then its look (colour mode, opacity, width, style, glow), with one line on what it does.

## Design

### Map weathers (server)

- `domain/efx.py`:
  - Kinds: `stage`, `weather` (world maps) and `local_weather` (local maps). The column is already a string, so no
    migration is needed.
  - `WEATHER_LAYER_EFFECTS`: `near` (At map height) takes weather and fog; `fore` (Above the map) as before; `far`
    takes none.
  - A weather's `near` layer keeps a `height` (tiles, 0.1 to 4, default 1).
  - `clean_layer(layer, raw, kind)` checks against the kind's rules.
  - `local_weather_presets()`; world presets' Mist and Heavy rain move their mist to `near`.
- `services/environments.py`:
  - Each weather kind is seeded once, with its own flag.
  - `weather_view` gives `near` and `fore`.
  - `map_weather` takes either weather kind; `check_environment` refuses both.
  - Copies keep their kind.
- `services/template_extras.py`: kinds travel with templates; an unknown kind is read as `stage`.

### Weather on the map (browser)

**Sims** (`maps/weather/weatherSim.ts`):

- `MapWeatherSim(effects, { warm, perspective: 'oblique' | 'top', among, surface })`.
- Falling stays as it was: every drop knows at spawn where it lands (`surface.at`) and at what height.
- A drop drawn top-down falls by its height above what it lands on, so it meets its landing point.
- Landings per kind and surface:

  | Weather | On a thing | On water | On lava | On other ground |
  |---------|------------|----------|---------|-----------------|
  | Rain, storm | sprinkles | ripples | a hiss of steam | a splash |
  | Hail | a high bounce | a plop and ripple | — | a bounce |
  | Snow, ash | settle on top | melt (a faint ripple) or float | hiss | settle |
  | Leaves | rest on top | float and drift | — | lie |
  | Embers | a shower of sparks | hiss | — | glow and ash |

- Top-down marks are round and spread along the ground. Oblique marks are as before.
- Above the map, on world maps, ground marks hidden behind a standing thing in front are left out.

**Surface** (`maps/weather/surface.ts`, pure), from the painting:

- Liquid per tile (terrain types with `art.fluid`; lava by `art.liquid`), and rivers as bands along their channels.
- Things from the painter's sprites (`paintSprites`), bucketed per tile:
  - pictures and boundary boxes, but not particles, glows or overhead things;
  - local maps: the picture's footprint (an ellipse);
  - world maps: an ellipse at the foot for landings, and the picture's ellipse for what hides the ground behind it.

**At map height in the painter** (`painter/renderer.ts`):

- `PaintView.weather` carries a canvas, the layer's height and a key.
- After the ground (and the terrain grid), the grid pass draws the weather canvas (premultiplied) into the painting.
  It now runs for the lines, the weather, or both.
- After the sprites, a **cover pass** draws the sprites once more (`uEmitPass = 2`) into a cover texture:
  - R: how much they cover (pictures, boxes, falls; not particles or glows);
  - G: the height of the visible surface (world pictures: per pixel above their foot; local pictures: their light
    height, or 0.8 tile; boxes: their height).
- A small **veil pass** draws the weather over what the sprites cover, by how low it is: full at the ground, none at
  the layer's height. Short things are inside the mist; tall ones rise out of it.
- The weather canvas is drawn at most about 1.2 MP (half resolution or less) to keep the upload small.

**Wiring** (`maps/MapView.tsx`, `maps/weather/MapWeather.tsx`, `MapRenderer.tsx`):

- The weather's sims are made in MapView (`useMapWeather`), with the map's surface (memoised on the painting) and
  perspective (local: top).
- The Above-the-map sim draws on the overlay as before. The At-map-height sim draws into the painter on a painted
  map, or under the Above-the-map one on the overlay when the map has no painting.
- The wind comes from either layer's weather.

### Two grids

- Server (`domain/maps.py`):
  - The flat look fields stay the **On top of the map** look; `grid.top` (shown, default true).
  - `grid.terrain` = `{on, color, opacity, mode, line, style, glow, glow_color, glow_opacity}` (default off, the
    default look).
  - `grid.set` takes `top` and a partial `terrain`.
  - Older maps: `layer: "terrain"` becomes `terrain` on with their look, and top off. `layer` is dropped.
- The painter draws the terrain look in its grid pass (plan 61).
- The map shader draws one look, by `uGridCover`:
  - 0: everywhere (no terrain grid drawn by the painter);
  - 1: only where the terrain is covered: `max(cover, the picture's alpha)`, plus the editor's unknown tiles;
  - 2: only on the editor's unknown tiles (plan 61's `uGridUnder`).
- The cover comes from the painter's cover pass, made when both grids are on.
- The shader's look is the top one if shown, else the terrain one. When the painter can't draw (no painting, still
  building), the shader draws it everywhere.

## Steps

- [x] Server: weather kinds, layer rules, height, presets, seeding, views; the grid's two looks; tests.
- [x] EFX: the Map weather tab (World / Local), two layers and Height, the preview by kind.
- [x] The map's Weather tool lists by map kind.
- [x] Sims: perspective, layers, surface, landings per surface; the surface from the painting; tests.
- [x] Painter: the weather in the grid pass, the cover pass, the veil pass; MapRenderer and MapView wiring.
- [x] Grid: two looks in the Grid tab, MapRenderer, the map shader's cover; tests.
- [x] gpu-check (the new passes), the full suites, the app check (world and local maps, both layers, both grids).
- [x] Docs.

## Tests

- Server:
  - kinds and their lists;
  - `near` rules and height;
  - local seeding happens once and on its own;
  - a map takes either kind of weather;
  - a Stage refuses both;
  - copies keep their kind;
  - templates carry kinds;
  - the grid's `top` and `terrain`, and older `layer` maps.
- Sims: landings per surface (a drop over a thing, water, lava, ground), top-down marks, occluded marks left out,
  the At-map-height layer ignoring things.
- Surface: liquid tiles, rivers, things' footprints, hiding behind standing things.
- Painter: the cover and veil passes run when asked; the cache key holds the weather.
- Grid: the Grid tab's two tabs; MapRenderer's look and cover mode per case.
- gpu-check: the painter with the weather, the cover and both grids, on every backend this machine has.

## What was built

**Server**:

- `domain/efx.py`: the kinds `weather` and `local_weather`, and each weather layer's effects and names. The `near`
  layer's `height` (`weather_height`). `clean_layer(layer, raw, kind)` and `local_weather_presets`, `presets_for`.
  The world Mist and Heavy rain presets now put their mist in `near`.
- `services/environments.py`:
  - each kind seeded once, with its own flag;
  - `preset_layers`;
  - `weather_view` gives `kind`, `near` (with its height) and `fore`;
  - a map takes either kind of weather; a Stage takes neither;
  - copies keep their kind.
- `services/template_extras.py`: layers are checked against their kind, so imports keep the height.
- `api/efx.py`: `local_weather_examples`.
- `domain/maps.py`:
  - the grid's `top` and `terrain` (`_grid_looks`, `_set_look`);
  - `grid.set` takes `top` and a partial `terrain`;
  - an older client's `layer` is still read;
  - older maps' `layer` becomes the two looks.

**Weather**:

- `maps/weather/weatherSim.ts`:
  - `WeatherSurface`, `WeatherOptions` (perspective, among, surface);
  - every drop knows where it lands and at what height;
  - `landingMarks` (pure: the marks per weather and surface);
  - new marks: ripple, sprinkle, steam, float;
  - top-down drawing: round marks, flakes and leaves lying flat, rounder fog banks, lightning branching from above;
  - lightning only above the map;
  - ground marks hidden behind standing things;
  - a sim takes a new surface without restarting.
- `maps/weather/surface.ts`: liquids from fluid terrain and river channels; things from the painter's sprites (world
  maps: domes over their foot; local maps: footprints at their light height; walls along their edge); what hides the
  ground behind a standing picture or a wall's face.
- `maps/weather/MapWeather.tsx`:
  - `useMapWeather` makes both layers' sims, with the same warm and gentle start as before;
  - the overlay draws the layer above the map, and on a map without painting the at-map-height layer under it.
- `maps/MapView.tsx`: the surface, memoised on the painting; the sims; the at-map-height layer goes to MapRenderer;
  the wind comes from either layer.

**Painter**:

- `painter/gridPass.ts`: the weather canvas over the ground (and lines), under the sprites. `uLines` turns the lines
  off when only the weather is drawn.
- `painter/spriteShader.ts`: the cover pass (`uEmitPass` 2), with heights for pictures, boxes and falls; glows and
  particles are left out.
- `painter/weatherPass.ts`: the veil.
- `painter/renderer.ts`: the weather texture, uploaded with rows flipped and premultiplied; the cover texture and its
  framebuffer; the fifth program; `coverTexture`; the still cache follows the weather and the cover.

**Map and grid**:

- `MapRenderer.tsx`:
  - `gridLooks` (which look the shader draws, and where);
  - the cover texture on unit 3;
  - the weather canvas (at most 1.2 MP) drawn for the part in view, at the overlay's sizes;
  - the 2D fallback draws the shown look.
- `maps/shader.ts`: `uGridCover` (in place of `uGridUnder`) and `uCover`. The top look shows where the painter's
  cover or a picture covers the terrain.
- `maps/tools/GridTool.tsx`: Lines has two tabs (On top of the map, Over the terrain), each with Show and its look,
  and a hint per state.

**EFX page and Weather tool**:

- `saga/efx/EnvironmentsPage.tsx`: Map weather is its own section (`/efx/weather`, `?maps=local`), with
  World maps / Local maps. Its layers have names and hints, and at-map-height has a Height slider.
- `saga/efx/weatherSample.tsx`: the preview's sample maps (a pond and trees; a world map from the front, a local map
  from above), and their surface.
- `SectionTabs.tsx`: the section tab. `App.tsx`: the route.
- `maps/tools/AmbienceTools.tsx`: the Weather tool lists its map kind's weathers, with a link to their list.
- `gpu-check.html`: the map shader with each grid-cover mode and a cover texture; the painter with the weather, the
  cover and the veil, checking that the cover pass drew.

## Checked

- **Server**: the grid's two looks (shown, looks, partial changes, an older client's layer, older maps, broken looks);
  local weathers (their own list seeded once, layer rules, the height kept in range, a Stage's environment unchanged,
  copies keep their kind, a map takes it, a Stage refuses it); kinds and heights through a template export and import;
  the world presets' Mist at the map's height. The whole suite: 280 passed.
- **Frontend**:
  - landings per weather and surface; rain sprinkles off things and ripples on water; round marks from above and
    flattened from the front; marks behind standing things hidden; at map height, the ground under things; a new
    surface without restarting;
  - the surface: water, river channels, domes and footprints, walls, what's left out, hiding;
  - the painter: the weather in the grid pass, the cover when asked, the still cache, the cover pass's order in the
    shader;
  - `gridLooks` per case; the Grid tab's two tabs, Show, each look's changes, hints;
  - the section tab.
  - The whole suite (400), tsc and the build pass.
- **GPU check**: all 90 checks pass on Metal and SwiftShader. The painter draws with the weather, the cover and the
  veil, and the map shader with each cover mode. OpenGL can't start a WebGL context on this machine.
- **In the app**: Saga 4, two throwaway maps, both deleted after with their undo steps, plus two throwaway world
  weathers, deleted.
  - World map (grass, a lake, a pine forest, both grids):
    - Mist at the map's height lies over the lake and the ground, under the trees, and veils the lower trees;
    - the terrain grid (dark) runs on the ground under the trees, and the top one (faint white) crosses the trees;
    - in Heavy rain, splashes on open ground and none inside the forest.
  - Local map (grass, a pool, flagstones, oaks, a pine, a house roof) in local Heavy rain: round ripples on the pool,
    round splashes on the grass, no rings on the roof or crowns. Its Weather tool lists the local weathers, with the
    link.
  - EFX → Map weather: the tab, World maps and Local maps (`?maps=local`), the previews (the mist under the sample
    trees; local rain rippling and sprinkling), the two layers' panels.
  - The Grid tab's two tabs.

## Changes from the draft

- **Local weather**: the draft asked for new effects for local maps. Local maps' weathers use the same effects, drawn
  as the map is seen: a local map from straight above. The falling stays as it was (as the draft wished) and the
  landings are top-down. Local maps get their own list and presets; the presets mix both layers.
- **The two layers**: Layer 1 ("on map height") is **At map height**, Layer 2 ("above map height") is **Above the
  map**. Layer 1 has one **height** per weather (0.1 to 4 tiles): things lower than it are veiled, taller ones rise
  out of it. This is "tree height affects them": mist wraps the trunks while the crowns stay clear.
- **Collisions by what is hit**:
  - Every weather has its marks per surface: things (scenery, features, walls), water, lava, other ground. Rain:
    sprinkles, ripples, steam, splashes; snow settles on top or melts; leaves and ash float.
  - On world maps a thing's top is a dome, so landings cover its picture on the screen. Ground marks behind a
    standing thing are hidden (the "notion of distance").
  - At map height, weather lands on the ground under things, since it's drawn under them.
  - Lightning only strikes from above the map.
- **The grid**: "the top grid only on pixels where the terrain grid doesn't show" is read as: only where something
  covers the terrain (the painting's things, pictures). So the two never add up, even when their widths or glows
  differ.
  - Without a painting, or while the painter gets ready, the shown look is drawn on top: the top one's, else the
    terrain's.
  - Older maps keep their one look where it was.

## Not checked

- Windows (Direct3D), phones and tablets, and OpenGL (not available here).
- The cost on weak devices. Each frame, at-map-height uploads a canvas of at most 1.2 MP and draws the sprites once
  more for the cover, plus two full-canvas passes. This only happens on painted maps with that layer, or with both
  grids (the cover alone). Animated maps can be turned off per device, as before.
- Players' view, map Sets on a Stage and the live link: the same MapView path, not looked at in the app.
- Each weather kind on each surface in the app. Only rain and mist were looked at; snow, hail, leaves, ash and embers
  were covered by the unit tests.
