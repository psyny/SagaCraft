# 91 - Condition shapes and colours; the Stage's EFX list

Status: Done (2026-12-01)
Requirements: RUL-50, RUL-51, RUL-52, EFX-20
Depends on: 76 (conditions), 18 (EFX environments), 87 (map weathers)

From the draft `docs/drafts/next_steps.md` ("General fixes", "Conditions"; the user's standing draft).

## Goal

- A condition's icon is its **letter** (as before) or a **shape** from a library of 50 small glyphs, picked in a
  picker searched by name and tags. 40 cover any setting, 5 are modern and 5 futuristic.
- Each condition has **two colours**: its **background**, and its **details** (the shape and the border).
- The Stage's EFX control lists the Saga's **environments** only, not its map weathers.

## UX

- **Template › Conditions**, a condition's window, top row:
  - the icon as it shows (big);
  - **Icon**: Letter / Shape;
  - Letter: its letters (as before), or Shape: the shape's button (its glyph and name ▾), which opens the picker;
  - **Background** and **Details** colours.
- Picking **Shape** the first time takes the best match for the condition's name ("Poisoned": the flask; "Hunter's
  mark": the crosshair). With no match, it opens the picker. Back to Letter keeps the shape for later.
- **The picker**:
  - a search field (focused with a mouse) and the shapes in a grid, each drawn in the condition's colours;
  - the search reads names, tags and eras ("fire", "fear", "modern", "sci-fi");
  - the current one is marked; a click or Enter (the first found) picks.
- Everywhere conditions show (cards' and sheets' chips, the Conditions grid, tokens' edges), the icon is its letter
  or shape on its background, with its border in its details colour.
- The letter keeps its light text, dark on a light background.
- The Stage's EFX control (the Set bar) and the EFX Sets' inspector list the Stage environments only.

## Design

- `domain/conditions.py`: a condition gains:
  - `icon_kind` ("letter" | "shape", default letter);
  - `shape` (a key, `^[a-z0-9_]{1,40}$`; required for a shape; kept with a letter);
  - `background` (#rrggbb).
  - `color` stays the details colour. A missing background is the old look: `background_of(color)` (26% of the
    colour over #120f16, what the chips' CSS mixed). `new_condition` fills them.
  - `saga_template.CONDITION_FIELDS` takes the three. `services/conditions.chips` passes them (ad-hoc ones: a letter,
    the default colours).
- The library is frontend data (`saga/conditions/shapes.ts`): key, name, tags, era, parts. Parts are paths on a
  24 x 24 box, filled (even-odd) or stroked (`w`).
  - The server keeps only the key. A key the browser doesn't know draws the letter, so templates stay valid while the
    library grows.
  - Keys are never renamed.
- `ShapeGlyph.tsx` (an `<svg>`, or `ShapeParts` inside another SVG); `ShapePicker.tsx`; `conditions.ts`:
  `backgroundOf`, `letterColor` (contrast), `lookOf`.
- `ConditionChips.ChipIcon` and `MapTokens.TokenConditions` draw the look; `ConditionsTab` edits it.
- `services/environments.EfxBook.choices` (the Stage's EFX control) leaves out map weathers (`efx.WEATHER_KINDS`).
  The EFX Sets' inspector already asked for Stage environments only.

## Steps

- [x] The Stage's EFX list.
- [x] The conditions' look on the server (fields, defaults, chips); tests.
- [x] The library (50 shapes), checked drawn at 14 to 44 px.
- [x] Chips and tokens; the editor and the picker; tests.
- [x] The full suites, the app check, docs.

## Tests

- Backend:
  - a new condition's letter and old-look background;
  - wrong kinds, shapes and colours refused, and a shape needed for Shape;
  - the chips (the DM's and the players') carry the look;
  - the shape is kept with a letter;
  - an ad-hoc one's defaults;
  - the Stage's EFX list without the map weathers.
- Frontend:
  - the library (50, 5 + 5, keys the server takes, tags, path data);
  - search and suggestions;
  - `backgroundOf` matching the server's;
  - letter contrast;
  - chips and tokens drawing letters or shapes, with an unknown shape falling back to the letter;
  - the picker (search, Enter);
  - the editor (Shape suggests by name, the picker, colours, Save sends them).

## What was built

As designed. The shapes (40 any setting, 5 modern, 5 futuristic):

| Any setting | |
|---|---|
| Blinded (a closed eye), Charmed (heart), Deafened (muted speaker), Frightened (ghost), Grappled (hand), Incapacitated (pause), Invisible (eye struck through), Paralyzed (padlock), Petrified (rock), Poisoned (flask), Prone (lying figure), Restrained (chain), Stunned (star), Unconscious (Zz), Exhausted (chevrons down) | the SRD conditions |
| Burning (flame), Bleeding (drop), Blessed (sun), Cursed (moon), Hasted (fast forward), Slowed (hourglass), Concentrating (focus rings), Marked (crosshair), Inspired (notes), Raging (burst), Shielded (shield), Regenerating (cross), Frozen (snowflake), Wet (waves), Dying (skull), Shocked (bolt), Diseased (virus), Confused (?), Silenced (speech struck through), Weakened (arrow down), Empowered (arrow up), Flying (wing), Hidden (mask), Enchanted (sparkle), Dazed (spiral) | common ones |
| Modern | Handcuffed, Suppressed (bullet), Intoxicated (cocktail), Tracked (map pin), Sedated (syringe) |
| Futuristic | Hacked (chip), Irradiated (trefoil), Drained (battery), Zero-G (ringed planet), Jammed (signal struck through) |

## Checked

- Tests:
  - backend: the conditions' look and the Stage's EFX list; the whole suite;
  - frontend: the library, the chips, tokens, the picker and the editor; the whole suite, tsc, the build.
- The 50 shapes drawn on chips at 14, 22, 32 and 44 px in two colour sets (a page made for it and deleted): each reads
  at 14 px. Handcuffed and Flying were redrawn after that look.
- In the app (Saga 4):
  - Table view's EFX control lists its 7 environments, not its 28 map weathers.
  - Two throwaway conditions (a flame, a radiation trefoil) and an ad-hoc one were put on Thorin, with "Table view"
    live for the check:
    - his card's chips and his token's edge showed the shapes in their colours and the ad-hoc letter;
    - the condition's window showed Letter / Shape, the shape button, Background and Details;
    - the picker searched "fear" to Frightened and showed every shape in the condition's colours.
  - Then all of it was taken off and deleted, and Journey made live again. No undo steps were made (the check's
    calls ran outside a Stage).

## Changes from the draft

- **Letters keep their light text** (dark on a light background) rather than the details colour. The draft gives the
  details colour to the shape and the border, and the letters' look is the one the user likes.
- **Old conditions keep their look**: their background is the dark of their colour, as the chips mixed it before.
  The colour they had becomes the details colour.
- **Picking Shape suggests** the best match for the condition's name, so most conditions need no search.
- **The library lives in the frontend** (drawing data); the server checks only a key's form. An unknown key draws the
  letter.
- DnD Lite's built-in conditions keep their letters; each Saga picks shapes in its own template.

## Not checked

- Touch screens: the picker's grid and search with fingers.
- Firefox and Safari drawing the shapes' strokes at 14 px (Chrome only).
