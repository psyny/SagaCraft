# Locations and maps

A **Location** is a resource (see `rulesets.md`) that represents a place and its **map**: a world map, a region,
a town, a tavern, a battleground. Locations nest (**sub-locations**: a town is *part of* a region), and each
has a map built from pictures, with a grid, fog of war, resources placed on tiles, paths and regions. Map Sets put
them on Stages (see `stages.md`).

## The Locations tab

A tab for every member (players see the locations shared with them, like any resource):

- **New location** (DM).
- A list of locations as cards (icon, name, tags, what it is part of, how many places are inside), with:
  - **search by name**,
  - **Top level only**: locations that aren't part of another one,
  - **tags**: the DM's tags (picking several shows the locations that have all of them).
- A location whose parent a player can't see shows to them at the top level: they don't learn the parent exists.
- **Location map** (beside New location): how the places connect, to see how the world can be travelled.

## Location map

Locations → Location map (`/locations/map`): the locations the member sees, as a graph (drawn like the
relationship graph):

- A **line** is a link on a place's map to another place (see "Resources on tiles"): an arrow when only one
  map links to the other, a plain line when both do. Players get the links they'd see on each map: not on tiles
  unknown to them.
- A **dashed line** goes from a place to the place it's **part of**.
- Places that are part of the same place **share a colour** and sit in a **soft region** of it (with their
  parent); regions nest (a town's region inside its land's). Places in no region are grey. The layout pulls each
  region's places together.
- **Click a place** to open its page. Wheel zooms, drag pans, nodes can be dragged (not saved).

## A location's page

The page uses the whole width and height under the Saga's header (the DM needs room), and **Full screen** puts
the whole page in the browser's full screen. The map takes most of it (pan with a drag, zoom with the wheel or
the buttons, "Fit"). Over the map, the **map tools bar** (plan 45; the same as on a Map Set, see `stages.md`): its first
row the tools (**Selection**: Select, or Move to drag tokens; **Fog**; **Links**; **Tokens**; **Paths**; **Regions**;
**Labels**), its second row the open tool's tools. A kind of things (links, tokens, paths, regions, labels) starts its row
with **☰** (the layer's list: a click on a name selects it; its **eye**: players see it or only the DM; **rename**;
**delete**) and **＋** (add one: it's selected, ready to draw or place), then the selected one's name and tools. A
click on a thing on the map with its tool open selects it too. **Esc** steps back (a tray, then drawing or placing,
then the selection, then back to Selection). The whole map's settings are tabs in a side panel, and the map stays in
place while switching between them:

The whole map's tabs:

| Tab | What the DM does |
|-----|------------------|
| **Details** | Name, icon, description, **part of** (the parent, picked with the resource picker), **tags**, who sees it, the places inside (and "+ New place inside") |
| **Grid** | Square, hex or none; tile size; tiles X and Y; **fog of war** on or off; the tile's physical size; line look |
| **Background** | The **no-map colour**: what shows where no picture covers the map (black by default) |
| **Layers** | The map's layers (see "Layers": add, rename, order, delete); ✎ in a layer's row picks the **layer being edited**; under the list, its **Pictures** |

The layer's pictures (in Layers, under the layer picked): upload them; drag them on the map (with the Selection tool),
snapping to the other pictures' edges, to the grid, or off; scale; order; remove. The bar's tools work on the layer
being edited.

Players get the page read-only: the map as they may see it (their fog, the paths, regions and links they may see), the
description, tags and places inside; a layer picker when the map has more than one. Clicking a resource on the map
opens it (the resource view).

The map is drawn for the part of it in view, at the screen's resolution, so the grid, the fog's edges and the pictures
stay sharp at any zoom; pictures are smoothed both ways (mipmapped when zoomed out, bicubic when zoomed in past their
resolution).

## Layers

A map has one or more **layers**, in order (floors of a tower, the cave under the forest, the same place by night):

- **The whole map's**: the grid, the fog (one fog for every layer), the no-map colour, and the layers' list.
- **Each layer's**: a name, **see-through** (where it has no picture, the layers under it show), its **pictures**, and
  its **tokens, links, paths, regions and labels**.
- Viewing a layer shows its pictures and, where it's see-through, those of the layers under it (down to one that
  isn't), over the no-map colour; and only its own tokens, links, paths, regions and labels. Players get one composed
  picture per layer and fog (signed, like the map's).
- The Layers tab: first the list (add a layer on top, rename, see-through, move up and down, delete with what's on it;
  a map keeps one; the layer being edited is outlined), the ✎ starting each row picks it, then the layer's tools.
- A token moves to another layer from the Tokens tool, or with a click in a Map Set's Move tool (on the same tile).
- Maps from before layers have one layer, "Map", with everything they had.

## The map painter

Plans 47 to 49. Instead of (or under) pictures, the DM **paints** the map on its grid, in the map editor only (the
location page and a map Set's full editor; never a Stage's tool row), in **layers**, bottom to top: **terrain**
(grounds and water), **routes** (roads and rivers), **boundaries** (walls, cliffs, hedges), **scenery** (forests,
mountains, settlements), **effects** (fireflies, mist, embers...) and **features** (unique things). One tool each on the map tools bar, after the **Images** tool (the pictures). Pictures always lie
**over** the painting.

- **Settings** (Details tab, *Map painting*): choose **World map** or **Local map**. Each map type offers
  its own **styles** and brushes. Storybook is the default for world maps. Painterly Fantasy is the default
  for local maps. Both map kinds have Fantasy, Modern, and Future brushes. Animation is each user's choice per device (User page → On this device → Animate maps).
- Every painting tool picks a **theme**, a category and a type in the **brush picker** (plan 79: the tool's first
  button, the brush's picture and name; it opens **Pick a brush**: the theme and the categories on top, then the
  category's brushes as cards with a square preview and the brush's name; a card picks it), has
  **Paint**, **Erase** and **Pick** (the eyedropper:
  a click on a tile takes its type and colours, then Paint again), and the type's **three colours** (each type names
  what they paint: a forest's needles, shade and trunks), **↺** right after them putting the type's own back.
- **Themes** (plan 72): **Fantasy**, **Modern**, **Future**. The theme is the map's (kept with its painting settings,
  Fantasy by default): chosen in any painting tool's brush picker, every tool shows it, and the map opens on it. A theme's
  categories and types are the ones flagged with it; many are every theme's (grounds, grass, water, rivers, cliffs,
  forests, mountains, mist...), others one or two themes' (settlements and castles are Fantasy's; highways, railways
  and light roads Future's). Pick on something of another theme switches to a theme that has it. Themes only filter
  what's offered: what's painted shows whatever the theme.
- **Terrain**: Ground (grassland, sand, desert with dunes, cracked earth, rock, snow, ice, marsh, farmland, ash, a
  lava field), Pavement (cobblestone, flagstones, tiles, bricks), Grass (low, tall), Liquids (ocean: waves moving with
  the wind; lake: choppy water, short crossing chop moving on it; a lava lake: molten, bright highlights, solid crust
  drifting on it, glowing), with a
  brush (size, round or square). Drag on the map: the stroke shows at once, saved when released;
  **[** and **]** change the brush. **Transitions** are one system for every pair: borders wobble with noise around the
  tile centres and the two blend within a dithered band, inside about a tile; water meets land with a sharp shore in the
  water's third colour (its shoreline, sandy by default; its foam is a lighter shade of its deep colour); two liquids
  (a lake and the sea, lava and water) blend into each other through swirling noise, like blood spreading in water; water's
  surface ripples (drifting when animated), and at night the stars shine on it. Each tile varies at random, seamlessly.
  The ground is seen in the map's **one perspective** (plan 51): tilted like the trees and buildings standing on it,
  what lies on it is foreshortened (stones and fields wider than tall, their near side in shade), and the land's edge
  above water shows a thin bank (`docs/concepts/map-painter-art.md`, "One perspective").
- **Routes**: Roads (dirt road, paved road, trail), Transit (Future's: highway, railway, light road), Rivers (river: a stream at a
  small width, plan 56; lava river: small pieces of crust floating on molten lava, riding its flow, its banks jagged and
  dark, glowing). **Width** (plan 56, the tool's tray: 5% to 100%, 25% the type's own, 100% four times it): each tile
  keeps the width it was painted at, and a route narrows or widens smoothly from a tile to the next (its width at a
  tile's centre is that tile's, at the edge between two tiles their mean; two tiles of one width meet without a bump); a
  route drawn into another doesn't change the tile where they meet (a tributary widens into the river; a stroke's first
  and last tiles keep theirs when their route goes on elsewhere).
  The link
  between two tiles' centres under the pointer shows: a **click** adds it (plan 52); a drag goes on from tile to tile,
  each step joining two neighbouring tiles; a tile with two connections draws a curve through it, where several meet,
  a junction. Old roads and rivers
  wobble (they still meet their neighbours), modern ones run straight; in the map's perspective they're thinner where
  they run across it than where they run up it, and a river's far bank shows. A river's **Flow** (the tool's; painting
  over one sets it again): **Surrounding** (the default: the way the rivers it joins flow, so a river drawn from another
  goes on downstream; direction A when it joins none), **Direction A** (toward the south or east), **Direction B**
  (toward the north or west); small chevrons on it point downstream (moving when animated). Drawn into a lake or the
  sea, it opens into it, to about a tile's edge whatever its width, and ends at its shore (never drawn over water). A road over water (a river, a lake) is a
  bridge. Erasing parts the link clicked or the tiles along the drag, or clears a tile whose centre is clicked. Changing between square and hex grids
  clears them (their directions mean another thing).
- **Scenery**: Forests (pine, broadleaf, redwood, dead trees, palms), Mountains (hills, mountains, snowy peaks,
  volcano), Settlements (village, town or city: one type, plan 56; farms, camp with bonfires burning, castle, keep,
  ruins), painted on tiles with a brush like terrain
  and drawn standing over the terrain and routes: tiles of one type join into one forest, range or city (organic edges;
  trees and peaks rise over the tiles behind them). **Density** (plan 56, the tool's tray): how many of its pictures
  stand on each tile, 1% to 100% of its category's most (one scale for every type of a category: Forests and
  Settlements 100 a tile, Mountains 30), from a few to packed; a type starts at its own (a pine forest about 21 a tile,
  a keep one); the hint says about how many a tile and the type's name for it. A village, town or city is the
  settlement at a low, middle or high density (cottages, then a church from 15 a tile, then townhouses and towers from
  35). Pick takes a tile's density too. A castle's, keep's or ruins' buildings stay inside their tiles'
  edges, where a wall can stand (a boundary).
- **Boundaries** (after Routes; plans 49 to 51): Walls (wooden fence, palisade, stone wall, brick wall, castle wall,
  ruined wall), Cliffs (low, medium, high cliffs: vertical faces; low, medium, high slopes: inclined faces, seen on
  every side, their corners rounded), Hedges (hedgerow), Barriers (arcane barrier). A boundary belongs to the
  **edge between two tiles** (one per edge), in the same perspective and depth order as the scenery (a wall going up
  the map is a thin line, one across shows its face). Painting is a stroke: across the line between two tiles puts a
  boundary on it, along the grid's lines draws a continuous wall; the edge under the pointer is highlighted. Erase and
  Pick work on edges; **Turn** (cliffs, slopes) puts a cliff's high ground on its other side (a new cliff faces the viewer: the
  tile above it is high). Castle walls get towers where they end, turn or meet another wall; a road through a boundary
  opens it (castle walls: a gatehouse); a river crossing one **falls** there: the waterfall is the river's (its look
  and colours, lava too; on its centre; a cascade down a slope), the same over any boundary (fences, hedges and barriers let it through a gap instead).
  Maps painted before plan 50 had boundaries painted on tiles: they became those areas' outer edges (cliffs keeping
  their painted side high); before plan 49, castles, keeps and ruins drew their own walls: those became the matching
  wall around their tiles.
- **Effects** (environmental effects, between Scenery and Features; plan 49): Lights (sparse fire and wildfire (plan 54:
  flames like the camp's, sparks, smoke), fireflies, magic motes,
  will-o'-wisps, glowing mushrooms), Mist and smoke (ground mist, smoke, steam vents), Falling (autumn leaves, blossom
  petals), Rising (embers, swamp bubbles), painted on tiles with a brush like scenery. Their particles fill the
  painted tiles (organic edges) and stand in the scenery's depth order (mist drifting between trees, fireflies among
  them); they move when maps are animated (each user's choice), some show only at night (fireflies, wisps), some light
  themselves (embers, motes, mushrooms' glow).
- **Features** (plan 78: a paint tool): things placed one by one, each sized, rotated and mirrored on its own. World
  maps: Buildings (tower, windmill, lighthouse, temple), Places (mine, cave, camp, standing stones, portal, monument),
  Sky (birds, clouds: over everything, moving), vessels, creatures, landmarks; local maps: furniture, doors, stairs,
  stalls, lanterns, wells, vehicles, consoles... Its row: the type | **Size**, **Rotation**, **Offset X** and
  **Offset Y** (ranges, From and To: each one placed takes a size, 25% to 400% of its type's, a rotation, degrees
  clockwise, and an offset from where it snaps, ±100% half a tile (a tile's edges; on a hex, its sides across and its
  corners down), at random within them; equal ends: always that; past its tile, it's on the tile it lands on),
  **Mirror**, **Look** (Random or one of the type's) | **Snap** (Tiles: their centres; Tiles,
  edges, corners; Free) | **Paint** (a click places one, a drag a row, one a snapped spot a width apart; the next one's
  outline follows the pointer, already rolled), **Erase** (a click or a drag over features), **Pick** (a feature's
  type, colours, size, rotation, offset, mirror and look: both ends of the ranges), **Select** | its colours. **Select**: a
  click picks the feature in front under the pointer; its dashed box has corner handles (size) and a knob above it
  (rotation, by 15°; Shift: free); a drag moves it; its row shows it (size, rotation, its offsets from its tile's
  centre, mirror, look, the eye, delete, its colours; the offsets have no handles). An offset moves the point the
  feature stands on: an overhead picture's centre (local maps), a standing picture's foot (world maps). Keys: `[` `]` size, R a quarter rotation (Shift+R back; painting: the whole range), M mirror, L the
  next look, Delete; Esc deselects. Features hidden from players are dotted while the tool is open. On a standing
  picture (world maps' art), a rotation tilts it: Mirror is its useful one. Scenery and features stand
  in one depth order: what is nearer (lower on the map) covers what is behind it.
  What covers ground more than it stands alone is scenery **one a tile** (plan 78: at each painted tile's centre, a
  little off it; Density thins it): the legacy local catalog's Trees and rocks (oak, pine, birch, willow, palm, snag, stump, log, outcrop,
  rock shelf, shale formation), Supplies and remains (barrels, crates, sacks, gravestones, debris), Future's Alien
  growth. Maps saved with them as features got them as scenery on their tile.

- **Daytime** (the tools bar, in the editor and on a Stage: the DM changes it during play, players see it live): an
  hour from 0 to 24, its light over the whole map, painting and pictures alike: as painted by day, golden at dawn and
  dusk, dark blue at night but still readable, with the night's own lights: lit windows and lanterns (the sprites' night
  parts, glowing), fireflies over forests, stars on the water; what lights itself glows softly around it (a bloom), and
  lights the ground around it (a second glow about two and a half times as wide, half as strong). What glows by its
  nature (fire, lava, magic, glowing mushrooms) glows at every hour, less visibly by day (plan 53); lights people turn
  on glow at night only. Kept with the map (`ambience`), set by `ambience.set`.
- **Weather** (beside Daytime, editor and Stage alike): one of the Saga's map weathers (EFX → Map weather: rain, snow,
  storms, sand, mist, embers...; a local map lists the local maps' weathers, another map the world maps', plan 87)
  drawn on the map, catching no clicks; everyone sees it. It falls **onto the map** (plan 49): each drop or flake lands
  on a point of the map, in the map's perspective (a local map seen from straight above), and leaves a mark there by
  what is there (plan 87): sprinkles and settled snow on the top of trees, roofs, walls and features, ripples on water,
  steam on lava, splashes, settled snow and ash, leaves lying on other ground; above a world map, what lands behind a
  standing thing is hidden by it. Its layer **at the map's height** is drawn among the map's things: under what
  stands taller than its height, veiling what is lower (mist among the trees, their crowns clear); its layer **above
  the map** over everything. It moves with the map. See `docs/concepts/efx.md` ("Map weather").

**Art as assets**: what can be painted and how each style draws it is data, one folder per style
(`backend/sagacraft/map_painter/styles/<style>/`: JSON for each layer's types, SVG sprites for scenery and features),
served to every browser (cached); see `docs/concepts/map-painter-art.md`.

**Kept as data, drawn by every browser**: a layer's painting is a palette (type and colours; scenery's density, a
route's width) and per-tile channels
(terrain, scenery, boundaries on each tile's own edges, effects, roads, rivers, their kinds and the river's flow) run-length encoded, plus its features: a few hundred
bytes for a whole map, no pictures. Players get only the painting of the tiles they see (known, visible, and the fog's
edge ring), no hidden feature, no feature names. Layers seen through show the painting under them where the upper one
painted nothing. The first time a browser on Windows shows a painting it takes a moment to get the painter ready (the
map shows meanwhile, the painting appears when it's ready; the editor gets it ready when it opens; the browser keeps it
for the next times). Each browser draws the part in view on the GPU (the ground in one pass, the sprites in one more),
and only again when the painting, the view or the time (animated) changes.

## Downloading a map

The map editor's Details tab: **Download…** opens a window (plans 52, 54) where the DM picks the **resolution** (the
long side: small 1024, medium 2048, large 4096 px), **PNG or PDF**, **the players' fog or no fog**, **the grid or no
grid**, then downloads. It's always the map **as the players see it** (the server's players' view,
`GET .../map/players`, the DM's only: what's shared with them, never DM-only labels or hidden features; with their fog:
their fog in the default look, their composed picture, the painting of their tiles; without it, `?fog=false`: all of
the painting and the pictures not hidden), still and **without the weather**, at the current hour, on the layer shown;
tokens, resource icons and pings are left out. Drawn in the browser by the map's own renderer, offscreen. The PDF is
one A4 page (turned the picture's way) holding it as a JPEG.

## Pictures

A new location's map starts with its Saga template's **new maps** settings (plan 94; Template → Locations → New maps):
the grid's two looks and the tactical look; each map's editor then changes its own.

A map is one or more **pictures** placed in map pixels: one big picture, or many put side by side (the tiles of
a big map) or on top of each other. Maps are **grid first** (plan 46): the DM sets the grid, then places and sizes the
pictures on it (the grid never follows them). While dragging, a picture snaps to the other pictures' edges (so tiles
meet exactly) or to the grid lines. The picked picture has **handles**: its corners resize it (the opposite corner
stays), the round handle above it turns it (Shift: by 15°); it can be **flipped** across (X) or down (Y) and turned by
90°. A picture keeps its own scale, angle and flips; players' composed picture draws them the same. Each layer has its
own pictures (see "Layers"). They're the **Images** tool on the map tools bar (plan 47): ☰ lists them in drawing order
(**eye**: only the DM sees it, players' composed picture leaves it out; rename; delete), ＋ uploads one, the picked one
can be sent back or brought forward. On a painted map, pictures lie over the painting (players' composed picture is
transparent where no picture lies).

How many pictures a map holds, and how big each may be, are the "Location map pictures" upload limits.

## Grid

| Setting | Meaning |
|---------|---------|
| Type | **Square**, **hex** (pointy-top, odd rows shifted half a tile) or **none** |
| Tile size | In map pixels (square: its side; hex: its width); 100 by default |
| Tiles X, tiles Y | How many tiles across and down (the pictures don't change them) |
| Fog of war | On or off (see "Fog of war") |
| Physical size | What one tile is at the table ("5 ft", "1 mile", "1 day"): a scale legend on the map |
| Lines (plan 87) | Two grids, each its tab: **On top of the map** (shown by default) and **Over the terrain** (hidden by default); each **Show**, and its own look (below). With both shown, the top one shows only where something covers the terrain (the painting's trees, buildings, walls, features; pictures), the terrain's wherever the terrain shows: the two never add up on a pixel, so the terrain's can be the full grid and the top one a subtle reminder over the things |
| Colour | **Contrast** (the default: black or white at each pixel, against the map under it), **a color** or **inverse** (the inverse of the map's colour at each pixel); opacity (0.5 by default); width (0 to 2 px in steps of 0.1, 0.5 by default; 0: no lines; as seen unzoomed, fitted: zooming in thickens the lines like the rest of the map; a map Set's own zoom does too) |
| Style (plan 59) | **Solid** (the default), **Dots** (only a dot where lines meet) or **Crosshairs** (only each side's ends, a fifth of it from each: squares meet in "+", hexes in "Y") |
| Glow (plan 59) | How far the lines glow (0 to 24 px; 0: none, the default), its **colour** and **opacity**: good for sci-fi maps |
| Over the terrain (plan 61) | Over the painted terrain and routes, under the scenery (trees, mountains, buildings), boundaries (walls, fences), effects and features. Only a painted map has a terrain: on a map of pictures alone (or while the painter gets ready) a shown grid is drawn on top (the top one's look, else the terrain's), and pictures stay over the painting (and its grid). Highlights, previews, the map tools, tokens, links, paths, regions and labels are drawn over the map either way. In the fog editor (flat fog), unknown tiles keep their lines on top, so the DM sees the tiles to paint. Maps from before plan 87 kept their one look: on top, or over the terrain (the top one hidden) |

The grid starts at the map's top left (older maps keep the offset they had; it's no longer set in the Grid tab).

**Tiles are counted from the grid's top left corner** (the origin): a tile is (column, row). Everything that
sits on tiles (fog, links, paths) is kept by column and row. So:

- changing the tile size moves things *with* their tiles;
- adding tiles adds empty ones at the end; removing them drops the last columns or rows (and what was on them).

The grid is drawn by the graphics card, per pixel (from its distance to the tile's edge), never as one shape
per tile: a 40 000-tile grid costs the same as a small one. Over the terrain, the map painter draws it (a small pass
between its ground and its sprites); the map shader draws it on top otherwise (and while the painter's shaders build).

## Fog of war

Off by default (everyone who sees the map sees all of it); turned on in the **Grid** tab. When on, each tile has a
state **for each member group** (see `sagas-and-access.md`); the DM paints the **players'** (viewers see what players
see; older maps keep what other groups had):

| State | On the location page (flat) |
|-------|-----------------------------|
| **Unknown** | Black |
| **Known** | The map in black and white (greyed); the grid line between known and visible tiles turns grey |
| **Visible** | The map in colour |

A member sees, on each tile, the best state among their groups (e.g. a player who is also a scout). Groups with
nothing painted see everything unknown.

**Painting** is meant to be quick (the **Fog** tool on the map tools bar, always for the players): a state
(keys **V**, **K**, **U**), a brush size (**[** and **]**) or a rectangle, and drag. The stroke shows at once
and is saved when released. "Reveal all", "All known", "Hide all" fill the whole map.

**Players never receive what they don't know**: they get one picture composed by the server for their fog
(black outside the tiles they know and the unknown tiles touching them: the **edge ring**, where the immersive
fog's soft edge is drawn), their fog states, the links on tiles they know, and the paths and regions
shared with them. The DM's pictures and fog layers stay with the DM.

On Stages, map Sets draw the fog with one of the Saga's **fog presets** (below).

## Fog presets

How map Sets draw the fog of war for everyone, built by the DM on the **EFX** page ("Fog presets", next to
"Environments"; the old Locations address leads there); on the Stage a Map only **picks** one (chips in its settings and Play menu). Every Saga starts
with one, **White mist** (plan 94: the Test Saga's, a faint, cool mist moving fast, from its template file or, without
one, the app's default); the DM adds, duplicates, edits and deletes
presets, keeping at least one. A map using a deleted preset falls back to the first one.

The section has three columns: the presets (the first is the default), the picked preset's settings, and a
**live preview**: a sample map (a drawn terrain, no picture, under a square or hex grid) with visible, known and
unknown areas, as players will see it ("Players see") or as the DM does ("You see"). Sliders preview while
dragging and save when released.

| Setting | What |
|---------|------|
| Name | |
| **Display** | **Soft** (styled fog with organic edges, never in the tiles' shape: visible tiles are always fully shown and known tiles fully seen; the map's colour fades into the known tiles next to visible ones; the fog's soft edge is drawn in the edge ring, the unknown tiles touching known or visible ones; farther unknown tiles are all fog) or **Flat** (tile by tile: black, grey, the map) |
| **Style** | Mist, Smoke, Clouds, Ink, Parchment, Void, Nebula, Embers, Blizzard, Depths (soft only) |
| **Colors** | Three, each with a role in the style (below). Picking a style gives it its own; then any changes ("Reset" brings the style's back) |
| **Size** | ×0.25 to ×4: how big the fog's features are |
| **Intensity** | 0 to 100%: the style's main variable (below) |
| **Motion** | Still (0) to ×2: how fast it moves |
| **Edge** | Smooth to ragged: how organic the soft edge is |
| **Known tiles** | How much colour and light known tiles lose: 0 like visible ones, 50% grey (the default), 100% dark grey (both displays) |

| Style | Colours (1, 2, 3) | Intensity |
|-------|-------------------|-----------|
| Mist (drifting veils) | shadow, veils, light | denser, more contrasted veils |
| Smoke (curling) | dark, smoke, wisps | more curl, thicker wisps |
| Clouds (puffs over a sky) | sky, cloud shade, cloud | more of the sky covered |
| Ink (still, dark) | ink, grain, stains | more grain and stains |
| Parchment (old paper) | stains, paper, light paper | more stains |
| Void (a sky with twinkling motes of random sizes) | sky, stars, tinted stars | more stars |
| Nebula (space: glowing gas, dust, tiny stars; swirls and slides slowly) | space, gas, second gas | brighter gas |
| Embers (ash and smoke, glowing embers rising and flickering) | ash, smoke, embers | more embers |
| Blizzard (snow haze, flakes on the wind) | shadow, snow haze, flakes | harder snow, stronger wind |
| Depths (deep water, rippling light) | deep, water, light | brighter light |

The location page (the DM's editor) always shows the fog flat; the players' read-only location page uses the
default White mist look.

## Resources on tiles (links)

A tile can link to one or more resources (characters, items, other locations). Each shows as a **round icon
with a ring** (gold: character, blue: location, purple: item) on the tile; several on one tile share it,
smaller. The icon is the resource's icon (or its picture's face crop, or its initial).

- The DM's **Links** tool: **＋** opens the **resource picker** (the location's sub-locations suggested first), then a
  click on a tile puts them there. A link is selected from ☰ or by clicking its icon; **Move** (click another tile),
  **Open** (its resource).
- Each link has its own **eye** (plan 45): hidden, only the DM sees it (faded).
- Members see an icon for each resource they may see, on tiles they know, unless the link is hidden. Clicking it opens
  the resource (in map Sets, only for the roles the DM allows).

## Paths

A path is a list of tiles **in order**: the party's journey, a treasure trail, directions. Its look:

| Setting | Options |
|---------|---------|
| Body | **solid**, **dashed**, **dotted** (a line); **arrows** (chevrons) or **arrowheads** (filled): a string of them along the way, with no line |
| Tail (start), head (end) | none, arrow, circle |
| Shape | **poly**: straight from tile centre to tile centre; **spline**: curves through the middle of each edge it crosses, perpendicular to it (the entry and exit edges come from the previous and next tiles) |
| Color, width | Width: **thin**, **normal** (the default) or **bold** |
| Progress | 0–100% (default 100): how much of it is drawn, from its start; the head sits at the cut. Progress on a route: the whole path stays, the DM slides how far the party got (the map follows while dragging). Players get only the tiles up to the cut, never the route ahead |
| Who sees it | The eye: players (the default) or only the DM |

Lines, arrows, heads and tails all have a **contour** in black or white, whichever stands out from the path's colour
(`color/theory.bestInk`), so they read on any map.

Drawing: **＋** adds a path, drawing at once (or pick one and **Draw**): click tiles in order (clicking the last one
again removes it); **Undo** (the last tile), **Reverse**, **Clear**. Not drawing, a click on a tile picks the path through
it.

## Regions

A region is a **named group of tiles**: a kingdom, a forest, a district, the dragon's hunting grounds. The
tiles needn't touch (islands) and may leave holes.

| Setting | Options |
|---------|---------|
| Show | **Fill** (the tiles get a colour), **border** (only the outline), or **both** |
| Fill | Colour, opacity |
| Border | Colour, width (thin, normal, bold), line (solid, dashed, dotted); a dark contour like paths |
| Shape | **Tile edges** (the outline follows the tiles exactly) or **spline** (a smooth curve through the middle of each border edge: straight runs stay straight, corners round off, a hex border's zigzag smooths out); the fill follows the same shape |
| Name | Shown on the map (on the tile nearest the region's middle), or not |
| Who sees it | The eye: players (the default) or only the DM |

**Painting**: **＋** adds a region (or pick one), **Add** or **Remove**, then drag a brush (sizes, **[** **]**) or a
rectangle on the map (none selected, a click on a tile picks the region there); the stroke shows at once and is saved when released. While one region is edited, the
others fade.

**Borders** (regions and the map Sets' highlight) are the tile edges between tiles in the group and tiles out of
it (or off the grid), chained into closed loops: one per separate piece, and one per hole. On hex grids too.

## Labels

A label marks a place on the map without editing its picture: a village, a cave, "here be dragons".

| Setting | Options |
|---------|---------|
| Text | Up to 80 characters |
| Pin | **Pin**, **dot**, **star**, **flag**, **diamond**, or **none** (text only) |
| Text side | **Above** the pin (centred), on its **left** or its **right** |
| Size | Small, medium, large (follows the grid's tile size, so it keeps its scale with the map) |
| Pin colour | Any colour |
| Text on click | Players see only the pin; a click shows the text (another click hides it) |
| Who sees it | The eye: players (the default) or only the DM; players also see it only on a place they know (known or visible tile) |

Pins (and ping pins) have a soft gradient: light at the top, the colour, then darker.

**Placing**: **＋**, then click the map (its text is its name: rename it in ☰); pick a label in the list or on the
map; **Move**, then click the new place. The editor shows every label's text.

## Tokens

**Movement** (plan 59): what tiles cost to move into, a map tool of the DM's (location page, the Map Set): **Normal**
(1), **Double** (difficult terrain), **Blocked** (nothing moves in: walls, chasms) or **Other** (plan 60: a slider that drops
down, 1× to 10× by halves), painted with the brush or a rectangle on the shown layer; tiles show their cost ("1.5×"),
warmer as they cost more. Planned moves go around blocked tiles and count each tile's cost; players get the costs
of the tiles they know (blocked ones crossed out in red, harder ones tinted with their number, while planning).
Plan 62 gives the tool three kinds: **Costs** (that), **Elevation** (a tile's ground height in the map's units; 0
clears; a blocked tile's elevation is its height: a flyer above it passes, 0 unbounded) and **Walls** (blocked edges
between tiles, drawn across a line or along the grid's lines; Erase; **From the painting** turns every painted
boundary into a wall: the DM's choice, since terrain looks never decide movement by themselves). Heights show as ▲10
and walls as thick lines while the tool is open (walls also while planning). A **region** can be a **temporary effect**
on movement (plan 62, the Regions tool's Movement: 1.5× to 10× to move in, and On/Off; off, the map's own costs
apply again). See "Movement" below.

**Mobile tokens** sit on a map's tiles and move: the **Tokens** tool (location page, the Map Set's Full editor):
"＋" a **character** or an **item** (picked), a **group** of characters, or a **custom** one (a name and a picture
uploaded on the spot, category "Token pictures": temporary, deleted with the token or when replaced). Click a tile to
place it (it's selected); each has a **size** (1 to 10), a **layer** (it moves to another, on the same tile), an
**eye** (players see it, the default, or only the DM), and who else moves it on the live Stage: **Moved by** (DM only,
the default; Players; Its players: a character's or an item's; Anyone) and **When** (a character's: Always or On its
turn; plan 58, see `stages.md` "Map Set"); a custom one can be renamed.

- **Look**: the resource's icon (else its face crop, else its initials); a group's initials; a custom one's picture or
  initials.
- **Shape**: size 1 is round. On a square grid a size n token covers n×n tiles as a rounded square; on a hex grid a
  cluster of hexes (2 → 3 hexes, 3 → 7: a hex and its ring, 4 → 12, 5 → 19, 6 → 27, 7 → 37, on to 10), outlined as one
  shape.
- **Border**: as thick at every size as a size-1 token's, and on a larger token drawn inside its shape (never past its
  tiles). A character's in its player's colour (several players: white; no player: black) in the style of its
  display template (Gradient by default);
  an item's in its owner's colour, by the same rule; a group's in the group's colour; a custom one's black. A black
  border has a light hairline so it shows on dark maps.
- **Moving**: the DM drags tokens (the Tokens tool; a Map Set in Play with Move, where a click moves one to another
  layer); they follow the pointer and snap to
  the tile they're dropped on. Moving or adding tokens doesn't redraw the players' composed picture.
  While one is dragged (plan 39) it's drawn over every token, with **where it was** (dashed), **where it would land**
  (the tiles, bright gold) and **"Distance moved: 15 ft"**: tiles (a square's diagonal counts one; hex steps) × the
  grid's distance per tile, else in tiles. On a Map Set of the live Stage the others see the same, live, as the DM
  drags (each where they'd see the token: shared with them, not under their fog where it was or where it's going);
  nothing is saved until the drop.
- **Values**: a character's token shows what its display template's *Token* mode places: on the token, and in hover
  trays (left, right, top: the name by default, bottom) while the pointer is on it. Map links to characters use the
  same template.
- Players see a token when it's shared with them and not on a tile their fog hides; a character or item they can't
  see shows as "?".

## Movement

Plan 62. SagaCraft is a **spatial movement calculator**: it works out routes, what they cost, how far a token can go
and where it may stop; the DM still decides everything gameplay (no actions, spells, conditions, falling,
opportunity attacks). A token moves without any speed or size set: what needs missing data is simply off.

- **Rules** come from the Saga template (Locations → World map, Local map; `rulesets.md`): diagonals and corners,
  difficult terrain stacking, sizes, other creatures, squeezing, height, movement modes. The location's **Map type**
  selects which movement rules apply.
- **What counts**: tile costs, walls, elevations and active temporary effects (the shown layer's); other tokens (as
  the mover's member sees them). A token covers its size's tiles: every one must be passable, or a narrower footprint
  when squeezing is allowed (an extra cost). Another token whose tiles and height overlap is passed by the rules for
  allies (neutral counts as allied) or enemies, by size; an **unblocking** one never blocks. Who is an ally or an
  enemy: the character groups' alliances (`characters.md`).
- **Modes**: walking, crawling and swimming follow the ground within the walking step (plan 63: each size's); climbing at any height; flying
  keeps its height, rising over higher ground and over blocked tiles of a given height (after a flight the token keeps
  its new elevation). A mode without its own speed uses walking's, each step costing the mode's multiplier.
- **Cost of a step**: its distance (diagonals by the rules; the vertical part by the rules, less the elevation the
  token's size ignores) × the terrain (the tile's cost and its effects, stacked; a big token's tiles: highest or
  average) × the mode's multiplier, plus passing a creature and squeezing.
- **Allowance**: the mode's speed (else walking's) in the map's units; with one, the planner tints the tiles the token
  can still reach, marks steps past it and says what's left or how far over; without one, routes still work.
- **The planner** (the Map Set's Plan, players' Move): its row is the mode (the allowed ones), **ignore tokens** and
  **ignore temporary effects** (icon toggles, off), **Undo** (greyed out when there's nothing to undo: buttons never
  move), **Move**, then a hint (or what's wrong). The card at the route's end shows its tiles and distance, the vertical
  distance covered, what's left or how far over, and two buttons: undo the last point, clear the route (the token stays
  picked); plan 63: and **✓**, making the move (when it can be made). A route through a wall, a blocked tile, a creature
  it can't pass or a step too steep isn't offered; one that can't end where it does says so and Move waits.
- **The planner's terrain** (plan 63: for a role-playing table, not a technical one): blocked tiles are grey and
  walled in (a wall on each edge between a blocked tile and an open one); costs are written small, tinted by their
  cost (2× yellow, 3× orange, 4× and more red); between two tiles whose heights differ more than the planned token's
  size walks, a dotted wall; where it can walk the change, a **ramp**: a trapezoid across the edge, half the edge long on
  the higher tile, half that on the lower one, dark to light toward the higher side. Players see these between tiles
  they know.
- **A token above its ground** shows it, small, inside its bottom (⇡10).
- **Squeezing** (plan 63): a big token's footprint must stand on its tiles with no wall between two of them, and every
  tile of it crosses walls the same way the token's own tile goes (square and hex grids): a channel walled in on both
  sides, or a door, is too narrow for it, so it squeezes (the squeezing cost, each step it's squeezed) or can't go.
- **The server checks** a member's move with the same rules and toggles (`domain/movement.py`, mirrored by
  `frontend/src/maps/movement.ts`); allowance is only a warning. The DM still drags tokens anywhere (Move) to
  override.
- **Tokens' menu** (Select, on a Map Set): **Elevation** above its ground (the rules' elevation steps) and
  **Unblocking**.
- Players get elevations, walls and effects of tiles they know; a token they may plan with brings its speeds and
  which tokens are its enemies.

## Local map painting

Choose **Details → Map painting → Map type → Local map** on an unpainted location to use **Painterly Fantasy**.
Use **Terrain** for grass, bedrock, and room floors. Paint low clutter with **Scenery**. Place tree canopies, roofs,
furniture, and other precisely positioned objects with **Features**, where each can move, rotate, or resize.
**Boundaries** paint wall caps, doors, windows, and narrow rock ledges. Pick door brushes under **Doors**. Turn a
ledge to change the side its rock strip occupies. In the location editor's **Select** tool or the Stage map in Play,
the DM can click a door to open or close it. Walls, closed doors, and windows block planned character movement.
Open doors admit movement.

Use the **Lights** toolbar button to place point lights on a Painterly Fantasy local map. Select a light marker to
edit its **Radius**, **Animation**, and **Spot**, **Falloff**, and **Ambient** colors. Spot colors nearby surfaces.
Falloff colors the outside of the beam, and Ambient adds a low fill to shaded surfaces within reach. Choose
**Steady**, **Fireplace**, **Torch**, **Unstable fixture**, or **Siren**. Pair opposite siren phases for an alternating
flash. Use **Move** on a selected light and click its new position. Move stays active on that light until you
leave Move or choose another tool.

Placed lights and effects have markers in the location editor and the DM's flat Stage map while using **Select**.
Click a light marker on Stage to toggle it. Fire, smoke, and fireflies keep their switches in **Effects**.
Light travels across grid edges and through windows or open doors. Walls and closed doors stop it, while tall props
can reduce it. A soft wall shadow falls on the terrain and routes underneath the scenery. Daytime changes the
ambient light's color and direction. Night is much darker, and tall features cast short diffuse ground shadows.
Each wall side receives the light from the tiles it borders. Lava fields, pools, and streams light nearby tiles.
Painterly Fantasy emission eases out from **10:00 to 11:00**, stays off until **13:00**, and eases back in by
**14:00**. This schedule preserves the DM's saved switches. Animated lights use steady intensity on devices
with animated maps turned off.

Organic shores and ground transitions round around adjacent tiles of the same terrain. Changes between ground
materials have a visible contour. Built floors meet other terrain with a narrow transition along the grid.

Use **Terrain → Road surfaces** to paint a road across as many tiles as it needs. Add ruts, painted lane lines, or
Future's illuminated edge strips with **Routes → Ground marks**. Their glow follows the local emission schedule. A
compact sedan spans about three standard 5-foot tiles in length at its default size.

Use **Features → Trees** for trees and **Features → Rocks** for individually placed boulders and formations.
Use **Scenery → Rocks** for low scattered stones and gravel. When any tile in a visible character's footprint
touches the tree's tile or its neighbors, the tree shows its base at full opacity and its canopy at 20% opacity.
The full canopy returns when all visible characters leave the area.

Clear the painting on every layer before changing the map type. Original maps with a complete set of replacements
upgrade automatically. A map with unmatched local brushes continues to use its legacy catalog.
[Map painter art](map-painter-art.md)

## Minimap

Plan 64. A map Set's zoom toolbar (− Fit ＋ Ping) has a **minimap** button (each viewer's choice, kept in their
browser). On, a small picture of the whole map shows over that toolbar (under it when the toolbar is at the top of the
screen): the map as this viewer sees it (players: their fog; the DM: all of it), a **dot** per creature's token in its
group's colour (its player's when in no group; none for a "?" token a player can't tell), and the **box** of what
the Set shows now. Click or drag on it to look there.

The picture is drawn offscreen by the map's own renderer (as a download is, without the grid or labels) and cached in
the browser's memory by what it shows (the pictures, the painting, the fog, the hour...), never by its tokens: a token
moving never redraws it; a change to the map does, a moment after it settles, the last picture showing meanwhile.

On the **tactical map** (plan 68) the minimap is the board from above in the tactical map's colours (what moving in
costs, the fog, the highlight; Radar: black tiles outlined in them), drawn in the browser from the map (no picture to
make), with the creatures' dots, and the **ground the 3D camera sees** outlined (with its centre), following the
camera. A click or drag on it moves the camera's centre there, keeping its turn, tilt and zoom.

## Tactical map

Plans 65-67. A map Set can show its map in 3D: the DM's **Tactical** button in the Map's menu (after the location and
layer pickers; off by default) turns it on or off for everyone looking at the Set; players (and viewers) have their
own **Tactical** button in their Set bar, for their screen only, which holds until the DM changes theirs. It's a view
of the same map: the same tokens, planner, drags, clicks, pings and highlight.

- **The board** (square or hex): each tile is a block whose top is at its elevation, in the map's units over its
  distance per tile (5 ft up on a 5 ft grid is one tile's width) times the map's **height scale**. Blocked tiles are
  holes; walls stand on their edges, a little over the higher tile (their height scaled too).
- **Its colours** say what matters in play (plan 67; not the painting's): what moving into a tile costs, its own cost
  and its active temporary effects stacked as the movement rules do: **white** (normal), **yellow** (×2), **orange**
  (×3), **red** (×4 and more), blended between, in soft tones. Known tiles out of sight are darker; the tiles players
  don't know (the DM's) darker still. With a **highlight**, the other tiles darken.
- **Tokens** are pieces, like chess pieces: a pedestal (size 1: a disc touching its tile's edges; size 2 and up: a
  base the shape of their tiles, as their 2D outline) and a short stem in the token's colour, its picture (its
  initials until the picture loads, or without one) on top, always facing the camera. An elevated token has thick
  dashes down to its base's shape on the ground; a picked one a gold band around its base. Clicked, a token does what
  it does in 2D (the DM's token menu, a player's sheet, picking it to plan); the DM's **Move** drags it (the press
  never turns the camera), the piece standing on the tile under the pointer; others' drags show the same way.
- **The planner** works as in 2D (the same rules and checks): the route runs over the tiles' tops, climbing on the tile
  it leaves and dropping on the tile it reaches; the reachable tiles are tinted; the route's card (↶ ✕ ✓) sits past its
  end, on the side that covers the least of the route. A planned move **glides** along its route, as in 2D.
- **Highlight** (the DM's Selection tool): brush strokes and regions on the board, as in 2D (the brush tinted); in 3D
  a press paints instead of turning the board (turn with the buttons or right-drag to move).
- **A tile's info**: double-clicking a tile with Select opens a small window: what moving into it costs, the temporary
  effects on it, its ground's height, its walls (what the viewer knows).
- **The DM's menu in 3D** keeps what works there: the location and layer, Tactical, Grab attention, Selection (the edit
  tools, the daytime and the weather are left out; the full editor stays).
- **The camera**: drag to turn around the board, right-drag (or two fingers) to move, wheel or pinch to zoom. Its
  buttons (by Ping): **− ＋**, **Home** (the picked token, else the whole map, from the corner nearest the current turn,
  45° up: how it starts), **Look closely** (close on the picked token, else the last tile clicked), **turn left /
  right** (a quarter around the vertical) and the **cube**: **isometric** (orthographic: every tile the same size; the
  default) or perspective, each viewer's, kept in their browser. It follows the Set's view: Focus on a token, a Grab
  attention, a ping's notice and the auto camera make it glide to their centre and zoom (the minimap: to its point, the
  zoom kept), each viewer keeping their own angle. The DM's Grab attention sends the 3D camera's centre and zoom
  (players in 2D get that view too).
- **The map's settings** (its editor's **Tactical** tab, `tactical.set`, given with the map to everyone): its **look**
  and its **height scale** (×0.1 to ×4 by 0.1, ×0.2 by default: the terrain's heights, tokens' elevation and walls;
  ×1 is true to the map's units). The editor's **Tactical** button (and opening the tab) previews the 3D board, its
  tools left out meanwhile.
- **Looks** (each map's; plan 67): **Board** (the default: shaded blocks in their colours, soft light, dark outlines)
  or **Radar**, readable first: flat black blocks whose outlines take the Board colours, walls as in Board with a
  lighter wire contour, pieces a little darker with a contour in their colour.
- **Each member's options** (Saga → User, off by default): smooth edges (anti-aliasing) and contact shadows. They
  cost the most to draw.
- **Not in 3D** (the 2D map has them): labels, links' icons, paths and regions, the fog's look, pings' marks (pings
  still go out), routes' animation, the edit tools. Without WebGL the Set says so; the 2D map always works.

In code: `frontend/src/maps/tactical/` (`board.ts`: the board from a map, its colours, routes' steps, pure and tested;
`scene.ts`: the 3D objects, also built by `make gpu-check`; `TacticalView.tsx`: the view, loaded only when shown).
three.js (the dice's) on WebGL 2, drawing only when something changes.

## Map editor undo

Plan 75. One undo stack per map (the last 100 steps), shared by the location page's map editor and the full editor
opened from a map Set: ↶ ↷ in the editor's bar, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. A step is one tool use (a paint
stroke, walls, elevation, movement costs, regions, links, paths, labels, the grid, fog painted in the editor, the
pictures, the layers); the daytime and the weather aren't steps. Undo puts back tile by tile (the fog, the painting)
and edge by edge (walls) only where it's still as the step left it. Map edits are never in a Stage's stack; tokens
and fog changed from a map Set in play are (the Stage's: see `stages.md`, "Undo"), the map Set's other map tools
(paths, regions...) go in the map's.

## Auto camera

Plan 67. A map Set's **auto camera** (2D and 3D): each viewer's toggle by Ping, kept in their browser. On, the view
goes, about ten tiles around (the whole map when it's smaller), to what happens: a token someone else drags (where it
would land), a move someone else plans or makes (its route's end), a character an action runs on (its token, on the
map shown; the server tells every screen that sees the character, `action_focus`). Never one's own drags and plans
(the view would move under one's hand). The DM's Grab attention still works and anyone can pan and zoom away: the next
event takes the view again. In 2D the view **glides** there (as it does to a grab, a focus, a ping's notice), animated
in the browser: nothing is sent per frame.

## Pings

On a Map Set of the live Stage, players and the DM ping a tile (see `stages.md`, "Map Set"): it glows in their
colour, with a contour, a pin and their name, for 10 seconds, for everyone who sees the Set; a notice in the screen's
top right corner says who pinged, and clicking it centres the map on the tile.

## Icons and pictures (every resource)

Resources that can be shown can have an **icon** (small, round: in lists, pickers, on maps) and **several
pictures** (see `rulesets.md`, image attributes):

- **Characters**: portrait pictures and standee pictures, one of each in use, an icon, and the order their token
  takes them in (see `characters.md`, "Pictures and icon").
- **Locations**: an icon; their pictures are the map's.
- **Items** (pages to come): the icon wherever an item is linked, the picture when it's looked at in detail.

A picture has a **face crop** and a **fill colour** (drawn behind its transparent parts wherever it needs a
background); a character's also the side it looks to (see `characters.md`).

Each picture category has its limits (size, pixels and **how many per resource**), set by system admins;
**icons** are a category of their own (their size is the "icon image size").

## Universal tools

- **Resource picker**: a modal to pick resources: the kinds offered, favorites on top, search by name or tag.
- **Resource view**: any resource in a modal, as this member may see it: a character's view (its sheet, the
  informative template; an instance's own values from a Stage), a location's map (with a way back when going
  from map to map), anything else's pictures and values.

See `../implementation/08-locations-and-maps.md`.
