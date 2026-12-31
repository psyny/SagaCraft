# 108 - Player colours

Status: Done
Requirements: SAGA-19, SAGA-20, SAGA-21, SAGA-22 (and SAGA-10)
Depends on: 42

## Goal

The DM decides how the Saga's players get their colour: from a set of **swatches** the DM keeps (one each, or shared),
or any colour (**custom**). Players pick on Saga → User, where they pick their dice. Black and white are the DMs', who may always pick any other colour too.

## Out of scope

- A DM setting another member's colour (they add or remove swatches; each member picks).
- These settings in a Saga template file: they are about a table's people, like the Saga's other settings and its
  members, and stay with the Saga.

## UX

- **Saga → Members, "Player colours"** (the DM, prep): Swatches / Custom. In Swatches: each swatch with who has it
  (or "Free") and a ✕, the DMs' white and black (dashed, not removable) with which DM has each, a colour input with
  **＋ Add this colour**, and **Players may share a colour**. Members on a colour that isn't one of these show under
  it as "custom colour". Every change saves at once.
- **Saga → User, "Your colour"** (everyone): in Swatches a player sees the Saga's swatches; one another player has is
  dimmed with their name and can't be picked (with sharing on it can, the name still shows); a DM sees white and
  black; a viewer picks any swatch. One click picks. In Custom: the free picker.

## Design

- **Data**: `sagas.settings["player_colors"]` = `{mode: "swatches" | "custom", swatches: [hex], repeat: bool}`;
  missing parts at their defaults (`services/access.player_colors`): swatches, the ten of `PLAYER_SWATCHES`, no
  sharing. No migration: a member's colour stays `saga_members.color`.
- **Defaults**: `#e5484d` red, `#f28c38` orange, `#e6c42c` yellow, `#9fd13f` lime, `#3fae6a` green, `#2fc1c4` teal,
  `#4a8fe8` blue, `#8f6ff0` violet, `#e667b5` pink, `#a9744f` brown: hues apart, mid lightness (they read as token
  borders and dice on dark and light maps). `DM_COLORS`: white, black.
- **Rules** (`services/access.py`, checked on every path that sets a member's colour):
  - *Picking* (`update_my_member` → `_refuse_color`), in Swatches: a player or viewer picks a swatch (else 400); a
    player can't pick one another player shows with unless sharing is on (409, "Ana already has this colour");
    only players hold a colour; a DM picks white or black (400 otherwise). The colour a member has is always theirs
    to keep. In Custom nothing is checked.
  - *Joining* (`_add_member`: Members → Add someone, a new Saga's DM, System → a Saga's DM), in Swatches: a DM
    starts white, a player or viewer on the first swatch no player has (all taken: the one the fewest have). In
    Custom: no colour of their own (they show with one of the member palette, `PALETTE`, until they pick).
  - *Role change* (`update_member` → `_refit_color`), in Swatches: a colour the new role couldn't pick becomes that
    role's starting colour.
  - *Keeping*: changing the swatches, the mode or sharing never changes anyone's colour. A member on a removed swatch,
    or on a colour picked in Custom, keeps it until they pick another.
  - Swatches: 1 to 100 colours, `#rrggbb`, never black or white.
- **API**: `PATCH /sagas/{id}/player-colors` (admins; any of `mode`, `swatches`, `repeat`) returns the Saga overview
  and notifies everyone. The overview carries `player_colors` (with `dm`) for every member: the swatches and who has
  them are no secret (members' colours already show).
- **Frontend**: `saga/PlayerColors.tsx` (the Members card and `ColorChoice` for the User page), `api.updatePlayerColors`.
- Saga scoping: the settings are the Saga's row; the route takes the caller's membership.

## Steps

- [x] Rules, defaults and the route (`services/access.py`, `api/access.py`).
- [x] The Members card and the User page's pick.
- [x] Tests: `tests/test_player_colors.py`, `saga/PlayerColors.test.tsx`.
- [x] Docs.

## Tests

API: starting colours per role, picks (outside the swatches, taken, shared, the DM's two, viewers), the DM's
changes and their checks, members keeping their colour, Custom, role changes, another Saga's DM refused (404).
Frontend: who holds what, the card's remove / add / sharing / mode, the pick for a player, a viewer and a DM.

## Changes from plan

- The settings have their own route and their own key in `sagas.settings` (not entries of `SAGA_SETTINGS`, which
  are on/off switches read by `saga_settings`).
- New DMs start white: a colour that can't be taken for a player's swatch.
