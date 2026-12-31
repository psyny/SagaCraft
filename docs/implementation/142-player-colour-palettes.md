# 142: Player colour palettes

Status: **built** (2026-12-31).

Covers: SAGA-37 (and SAGA-20's limit).

## What

On Saga → Members, the Player colours card has **Create a palette…** under "Add this colour". It opens a window
with three counts and replaces the Saga's swatches with the palette they make:

- **Hues** (2 and up): spread evenly round the colour wheel, from red.
- **Saturation layers** and **Brightness layers** (1 to 8 each): a layer count of 1 is full only; 2 is full, then
  half; more step down evenly (layer `i` of `n` is `1 - i/n`), never reaching none, so no colour is white or
  black (the DMs').
- Order: every hue at full saturation and brightness first, then every hue of the next saturation layer, and so on
  through each brightness layer. 10 hues with 2 saturation layers: ten full colours, then the same ten at half
  saturation.

The window shows the palette as it will be (a row per layer) and how many colours it has; **Replace the colours**
saves it. A Saga holds up to **100** swatches. Everyone keeps the colour they have until they pick another, as
with any change of the swatches (plan 108).

## Design

- `frontend/src/saga/palette.ts` (pure): `palette({hues, saturations, values})` gives the colours in order.
- `saga/PlayerColors.tsx`: `PaletteModal`; saving is the card's own `updatePlayerColors({swatches})`, so the server
  checks the result like any other list of swatches (`services/access._clean_swatches`, `MAX_SWATCHES = 100`).
- Nothing new on the server but the limit.

## Tests

`saga/PlayerColors.test.tsx` (the palette's colours and order; the window replacing the swatches; too many
refused), `tests/test_player_colors.py` (the limit).
