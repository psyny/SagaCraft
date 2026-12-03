# 94 - DnD Lite 0.8.0 from the Test Saga; new maps' defaults; examples, fog and moon

Status: Done (2026-12-03)
Requirements: TPL-26, TPL-27, LOC-194, EFX-32, EFX-33, EFX-34 (LOC-21, TPL-23 reworded)
Depends on: 41-dnd-lite-from-the-adventure (template extras), 76-conditions, 87-map-weather-layers-and-two-grids,
67 (tactical looks)

From the user's standing draft `docs/drafts/next_steps.md`: "turn the current saga into the default DnD Lite
template". Its rule for each item: what a template already carries goes in it; what it doesn't, it starts carrying
(no item was starred, the "app default" case). As in plan 41, the current Saga is the **Test Saga**.

## Goal

A new Saga from DnD Lite starts as the Test Saga is set up today (its 20 conditions, display templates, actions,
variables, types, groups, Stages, EFX environments, map weathers, fog preset), never with its content. New maps start
with the draft's grid lines and tactical look, from the template. The Test Saga's Stage environments become built-in
examples, its fog preset the app's default; the moon gets a look that fits the other effects.

## Out of scope

- A "use this map's look for new maps" button in the map editor (the Template page edits the defaults).
- New maps' defaults per map kind (world or local): one set for both.
- Content: characters, items, documents, locations and their maps never go in a template (as before).

## UX

- **Template › Locations › New maps** (DM, prep): the grid's two looks, as the map editor's grid tool shows them
  (On top of the map / Over the terrain: show, colour, opacity, line width, style, glow), and the tactical map's look
  and height scale. Each change saved at once. A new location's map starts with them; existing maps keep theirs.
- **EFX › Environments › From an example…** lists five more: Abstract Night, Aurora Night, Cold Night, Desert, Other
  Planet.
- A new Saga's **map weathers** are its template's (DnD Lite: the Test Saga's 13 world and 15 local ones), listed once
  each; a template without weathers still starts with the app's presets.
- The **moon**: a flat, painted disc (a soft rim, a few round, flat craters, a clean shadow for its phase) instead of
  a photographic one.

## Design

- **New maps' defaults** (`maps` in the template: `{"grid": {top look, "top", "terrain": {terrain look, "on"}},
  "tactical": {"style", "height_scale"}}`): `domain/maps.clean_map_defaults` (the grid tool's own checks, `_set_look`,
  `normalize_tactical`), `default_map(defaults)`. `Ruleset.map_defaults` reads them; `saga_template.set_map_defaults`
  (command `maps.set`) and `check` validate them; `services/locations.map_row` makes a new map with them. The
  Template page's view carries `maps`. An export carries it (it's part of the template document).
- **Map weathers in a template**: `template_extras.apply_environments` takes names per kind (a world and a local
  "Clear" both go), and a kind the file brings counts as seeded (`map_weather_seeded`, `local_weather_seeded`): the
  app's presets don't come on top.
- **Examples**: the Test Saga's Stage environments as data (`domain/efx_examples.json`: name, far, near, fore
  effects), added to `efx.examples()` after the code ones.
- **Fog**: `domain/fog.DEFAULT_LOOK` is the Test Saga's White mist.
- **Moon**: `frontend/src/efx/effects/sky.ts`, the moon branch only (no new loops or texture reads).
- **DnD Lite 0.8.0** (`rulesets/dnd_lite.json`): the Test Saga's export, as plan 41 did, keeping what it predates:
  Speed and Size (plan 62) and the movement rules naming them (world and local), the template's rounding, Long rest's
  Exhaustion line (plan 76); its conditions' speed effects as modifiers again (Grappled, Restrained, Paralyzed,
  Stunned, Unconscious: speed 0; Exhaustion: ½ from 2, 0 from 5). `maps`: the draft's values. Stages Exploration and
  Encounter; the stale `tactical` key dropped (plan 67 made the look each map's own).

## Steps

- [x] New maps' defaults: domain, template command, ruleset, new maps; Template › Locations › New maps.
- [x] Map weathers from a template; the examples; the fog default; the moon.
- [x] DnD Lite 0.8.0 from the Test Saga.
- [x] Tests, the app, docs; `next_steps.md` cleared.

## Tests

- Backend (350 passed):
  - `test_template_extras.py`: the shipped DnD Lite makes a Saga with its Stages, each kind of environment once (no
    presets on top of its weathers), its new maps' looks on a new location's map; Template → New maps (`maps.set`:
    saved over the current ones, checked as a map's own, numbers kept in range; a new map gets them, one that exists
    keeps its own; an export carries them, a Saga made from it starts with them); the examples (the Test Saga's five
    clean as environments, the app's own still there) and the default fog.
- Frontend (446 passed): `NewMapsEditor.test.tsx` (the top look, the terrain's, the tactical look; sliders saved
  once released); the typecheck.
- Shaders (`gpu-check.html` in Chrome, by hand: no Node on this machine for `make gpu-check`): all 99 build under
  Metal and SwiftShader; OpenGL isn't available here.

## Checked

- In the running app, a Saga made from the built-in DnD Lite (deleted afterwards, with its account): template 0.8.0
  (20 conditions, Speed and Size), New maps' looks, Stages Exploration and Encounter, 5 Stage environments, 13 world
  and 15 local weathers with no duplicates, White mist (intensity 0.15, motion 2), groups Player Party and Enemy, both
  character display templates showing @conditions; a new location's map: crosshairs at 25%, the terrain's solid grid
  at 20%, the board at ×0.2.
- The moon, old and new side by side (full and half), drawn by the sky effect in Chrome.

## Changes from the draft

- **The current Saga** is the Test Saga, as in plan 41 (where the 20 conditions were added to become this template).
- **Kept from DnD Lite 0.7.0** what the Test Saga predates (it got its copy at 0.4.0): Speed and Size, the movement
  rules naming them (world and local), rounding, Long rest's Exhaustion line. With Speed back, the conditions' speed
  reminders became modifiers again. Without this, movement allowances and token sizes would have lost their
  variables.
- **Stages**: Exploration and Encounter ("Enconter" fixed, as in plan 41); the "p61 grid check" Stage (a check made
  for plan 61) left out. **"Auroa Night"** became Aurora Night.
- **Map weathers**: a template already carried them, but a new Saga got only one of each name across world and local
  ones, and the app's presets came on top the first time the list opened; both fixed.
- **New maps' settings** are one set for both map kinds, edited on the Template page (not "use this map's look").
- **The fog preset** went in the template (it was) and became the app's default (`fog.DEFAULT_LOOK`, the frontend's
  `DEFAULT_FOG_LOOK`); existing Sagas keep theirs.
- The template's stale `tactical` key (plan 65's look per map kind, unused since plan 67) isn't in the file.

## Not checked

- The Template → Locations → New maps tab and the EFX page's new examples in a browser (their API and component
  tests pass).
- Shaders under Direct3D (Windows) and OpenGL; `make gpu-check` itself.
