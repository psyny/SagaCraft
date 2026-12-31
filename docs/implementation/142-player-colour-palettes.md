# 142: Player colour palettes

Status: **built** (2026-12-31).

Covers: SAGA-37 (and SAGA-20's limit).

## What

On Saga → Members, the Player colours card has **Create a palette…** under "Add this colour". It opens a window
with three counts and replaces the Saga's swatches with the palette they make:

- **Hues** (2 and up): spread evenly round the colour wheel, from red.
- The hues at full saturation and brightness are the first layer of both.
- **Saturation layers** (1 to 8): more than 1 adds the same hues paler, at full brightness. **Brightness layers**
  (1 to 8): more than 1 adds the same hues darker, at full saturation. Each steps down evenly from the full hues
  (layer `i` of `n` is `1 - i/n`: 2 is full, then half), never reaching none, so no colour is white or black (the
  DMs'). Saturation and brightness are never lowered together: that makes many colours that sit badly together.
- To tell the layers further apart, every other added layer (the 2nd, the 4th...) sits **between** the hues: one
  colour between each two neighbouring hues, so one fewer than the hues (10 hues: 9); the layers in between (the
  3rd, the 5th...) are on the hues again.
- Order: the full hues, then the paler layers, then the darker ones. 10 hues, 2 saturation layers and 2 brightness
  layers: 10 + 9 + 9 = 28 colours.

The window shows the palette as it will be (a row per layer) and how many colours it has; **Replace the colours**
saves it. A Saga holds up to **100** swatches. **Reset players' colours** (beside it, on by default) starts every
player and viewer again on one of the new colours, as if they had just joined (each player the first nobody has),
so they pick anew; off, everyone keeps the colour they have until they pick another, as with any change of the
swatches (plan 108).

## Design

- `frontend/src/saga/palette.ts` (pure): `palette({hues, saturations, values})` gives the colours in order.
- `saga/PlayerColors.tsx`: `PaletteModal`; saving is the card's own `updatePlayerColors({swatches})`, so the server
  checks the result like any other list of swatches (`services/access._clean_swatches`, `MAX_SWATCHES = 100`).
- The server: the limit, and `reset: true` on `PATCH /sagas/{id}/player-colors` (`services/access.update_player_colors`).

## Tests

`saga/PlayerColors.test.tsx` (the palette's colours and order; the window replacing the swatches; too many
refused; the reset sent unless unticked), `tests/test_player_colors.py` (the limit, the reset).
