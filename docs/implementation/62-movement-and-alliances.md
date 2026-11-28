# 62 - Configurable movement on maps, group alliances

Status: Done
Requirements: TPL-24, LOC-102..LOC-114, CHR-26..CHR-29, STG-39
Depends on: 59-styles-player-view-tactical-moves (planned moves, tile costs), 60 (costs by halves), 61 (grid layer)

From the drafts `docs/drafts/movement_upgrades.md` (the movement spec: deleted once done) and
`docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## Goal

A system-agnostic movement calculator for map Sets: SagaCraft works out routes, what they cost, how far a token can
go and where it may stop, from spatial data the DM sets and rules in the Saga template. The DM still decides
everything gameplay (no actions, spells, conditions, falling, opportunity attacks). A token moves without any speed
or size set: what needs missing data is simply off.

## Design

### Rules: the Saga template (TPL-24)

The template's `movement` holds two rule sets, **world** and **local** (a map's painter kind picks one; local maps
stay off in the map settings until their art exists, but their rules can be set now). Template page: **Locations →
World map, Local map** tabs. A rule set (`domain/movement.py`, checked when the template is parsed):

| Part | Settings |
|------|----------|
| Diagonals (square grids) | uniform (1), alternating (1, 2, 1...; counted along the whole route), a multiplier, or forbidden |
| Corners | cutting past a blocked tile or a wall's corner allowed or not |
| Difficult terrain | how a tile's cost and temporary effects stack: the highest, added, multiplied; a big token's tiles: the highest or the average |
| Sizes | ordered categories: name, tiles (footprint), height, **elevation ignored** (plan's own addition: so much of each climb or drop doesn't count); the default one; the character variable naming a character's size |
| Other creatures | for allies (neutral counts as allied) and enemies: passing through smaller, equal, larger ones, the least size difference, the extra cost, ending there |
| Squeezing | allowed, by up to N sizes, extra cost, ending squeezed |
| Height | vertical distance ignored, added, uniform (the larger) or Euclidean; the elevation step; how far walking goes up or down in one step |
| Modes | walking, crawling, climbing, swimming, flying: allowed, the character variable for its own speed, the cost multiplier without that speed, whether terrain costs apply |

Mode behaviour is fixed per mode (spatial only): walking, crawling and swimming follow the ground within the walking
step; climbing follows it at any height; flying keeps its height, rising over higher ground and over blocked tiles of
a given height. DnD Lite 0.6.0 adds Speed (30) and Size (Medium) variables and rules using them.

### Map data (LOC-102..LOC-105)

- Per layer, painted with the DM's **Movement** tool, now with three kinds: **Costs** (as before), **Elevation** (a
  tile's ground height, in the map's units: 0 by default; a blocked tile's elevation is its height, 0 unbounded) and
  **Walls** (blocked edges between tiles, drawn along the grid's lines; **From the painting** copies the painted
  boundaries' edges). Terrain looks never decide movement.
- **Temporary effects**: a region (Regions tool) can change movement: a cost (1.5× to 10×) and On/Off; switching it off
  restores the map's own costs.
- Tokens: an **elevation** above their ground and **unblocking** (others move through them), in the token's menu (Select
  tool on a map Set).
- Players get elevations, walls and effects on tiles they know, like costs.

### The movement evaluator (LOC-106..LOC-110)

One evaluator, the same rules in `frontend/src/maps/movement.ts` (routes, A*, the reachable area) and
`backend/sagacraft/domain/movement.py` (the server checks a move). A step goes to a touching tile and says whether
it can be taken, what it costs and whether the token could stop there:

- footprints: a token covers its size's tiles; every one must be passable (or a smaller footprint, squeezed);
- blocked tiles, walls (and corners on diagonals), the walking step;
- other tokens whose footprint and height overlap: the passage rules by relation and size; unblocking ones never
  block;
- cost: the step's distance (diagonals; vertical by the policy, less the size's ignored elevation) × the terrain
  (tile cost and active effects, stacked; a big token's tiles aggregated) × the mode's multiplier (1 with its own
  speed), plus passing and squeezing costs.

Routes keep their state across clicks (alternating diagonals, a flyer's height). Allowance: the mode's speed (else
walking's), in the map's units; without one, routes still work, just without range or warnings.

### The planner (LOC-111..LOC-114)

- Its row: **mode** (the allowed ones), **ignore tokens** and **ignore temporary effects** (icon toggles, off), **Undo**
  (greyed out when there's nothing to undo: buttons never move), **Move**, then the hint or what's wrong.
- The label at the route's end: tiles, distance, vertical covered, what's left of the allowance or how far over, and
  two buttons: undo (the last point) and clear (all points, the token stays picked).
- The tiles the token can still reach with what's left are tinted; steps past the allowance are marked.
- The server checks a move with the same rules and the same toggles; a flyer's new height is kept.

### Groups' alliances (CHR-26..CHR-29)

- Character groups get **alliances** with other groups: **allies** or **enemies**; none set is **neutral**. Only direct
  ones count (an ally's enemy isn't yours); for movement neutral counts as allied.
- Defaults, written when a group becomes a player party (or is made): enemies with every other non-player group,
  allies with the other player parties. A migration writes them for existing Sagas.
- A token's side: its character's groups (a player character in none: the player parties), a group token's group.
- The group editor becomes a large window with tabs: **Group**, **Variables**, **Actions**, **Alliances** (a list,
  or a graph around the group with how many steps out).

### Small fixes

- **LOC-114**: information (a route's card, a dragged token's distance) is drawn over map labels and features: the
  overlay draws labels first, then costs, heights, walls, routes, tokens, and the route cards last.
- **STG-39**: on a Stage, clicking a map Set while the Set bar has nothing open opens its menu, and the map goes back
  to Select (`SetTypeUI.openOnClick`, the `SET_OPENED` event): a tool left open out of sight can't paint on a click.

## What was built and checked

- Server: `domain/movement.py` (rules, checks, the evaluator, `check_route`), the Ruleset's `movement`, the template's
  `movement.set` (deleting a variable clears its use), DnD Lite 0.6.0 (Speed, Size); maps' `elevation`, `walls`
  (`elevation.paint`, `walls.paint`, `walls.from_paint`), regions' `move_cost` and `move_on`, tokens' `elevation` and
  `unblocking`; the map's `movement` rules and tokens' size, height, elevation, unblocking, and for the ones the viewer
  may plan with, speeds and enemies; `character_group_alliances` (migration `f4b8d1e6a259` with the defaults),
  alliances in the groups' API; the move act checked by the evaluator. Tests: `test_movement.py` (10).
- Frontend: `maps/movement.ts` (the evaluator, `findPath`, `reachable`; tests), the template's
  `MovementRulesEditor` (tests), the Movement tool's three kinds, regions' Movement menu and On/Off, the overlay's walls,
  heights, reach and route cards, the planner's row and card in `MapSetView`, the token menu's Elevation and
  Unblocking, `GroupAlliances` (list and graph; tests) in the group editor's tabs. The old `findRoute` and
  `maps.route_cost` are gone (replaced).
- In the running app (Test Saga, restored after): the World map tab (every section); on the live hex map, with a
  wall, a raised patch and a muddy effect added: the DM's Plan (Anna, Large, around the wall and blocked tiles: "10
  tiles · 50 ft", "⚠ 20 ft too far (of 30 ft)", ↶ and ✕; ✕ cleared it and kept her picked, Undo greyed out, the
  reachable tiles tinted); the Movement tool's Elevation (▲10 on the tiles); the token menu's Elevation and
  Unblocking; a click on the map opening the Map's menu; the group editor's tabs, Alliances as a list and as a graph;
  the player Beta planning ("3 tiles · 15 ft", "15 ft left of 30 ft") and making the move, accepted by the server.

## Changes from the drafts

- **The alliance graph stays in the group editor** (List | Graph, with steps out), drawn by the relationships' own graph
  component: the relationships view is about resources and members' per-group knowledge, and groups are the DM's,
  not resources.
- **The toggles** sit right after the mode (the draft put them after the token's elevation, which moved to the
  token's menu, as the draft later says).
- **Unblocking** tokens are ignored by moves entirely (others pass and may stop there).
- **A character without a value** of the speed or size variable counts the variable's default (DnD Lite's 30 ft).
- **STG-39** also takes the map back to Select, so a tool left open out of sight can't act on that click.
- **Simplified from the spec, for now**: one surface per tile (no bridges over roads); a blocked tile's elevation is
  its obstacle's height; mode behaviour is fixed per mode (no custom profiles); alternating diagonals count along the
  whole move (no reset setting); the allowance is the speed (no manual allowance); no per-token footprint, height,
  cost or squeezing overrides; on hex grids a big token's walls are checked on its own tile's step.

## Steps

1. Rules: `domain/movement.py` (defaults, checks), the Ruleset, the template command, DnD Lite 0.6.0; tests.
2. Map data: elevation, walls, effects, token elevation and unblocking; commands; players' view; tests.
3. Alliances: table, migration with defaults, service, API; token sides, speeds, sizes, enemies in the map; tests.
4. Server check of moves with the evaluator; tests.
5. Frontend evaluator and pathfinding; tests.
6. Template tabs; Movement tool (Elevation, Walls), regions' effects, overlays.
7. Planner row and label, reachable area; token menu; open-on-click; labels under tooltips.
8. Group editor tabs and alliances.
9. Check in the running app; docs.
