# 145: All groups in one run, and one outline for coloured text

Status: **built** (2026-12-31).

Covers: RUL-96, RUL-97, SET-157, DSP-65.

## What

- **All runs once.** The Action control's **All** is one run of the action on every group it covers: one result,
  one undo step, and the live Stage is told once, so every group's characters show what they did together, with
  no wait between groups.
- **All covers the groups on the Stage.** It offers the actions of the groups that have a character on the Stage
  the control is on (one of their characters has a card or a token there, or an instance there came with them),
  and runs only on those. With no such group, All is not listed. Each group stays in the list and runs alone as
  before.
- **A group's action never falls back to the middle.** Where a kind shows **on the character**, what a group's
  action made characters do shows only on the characters that are on the Stage. With none of them there, nothing
  shows. A character's own action still shows in the middle when it has no card.
- **One outline for text in a colour of the Saga's.** Text drawn in a player's, a character's or a template's
  colour always has an outline outside its letters, in that colour with its brightness moved by half the scale:
  darker around a bright colour, brighter around a dark one. It is one function, used by a card's and a standee's
  name, the name under thrown dice, a ping's name on a map, and the words of EFX - Actions.

## Design

- `services/actions.run_on_groups` (route `POST /sagas/{id}/actions/groups/{key}`, body `group_ids`, `targets`):
  runs each group as `run_on_group` does (each checked the same way), keeps what each would tell the Stage, then
  tells it once (`_show_groups`: one `tell` per character action, with the characters of every group). The route
  opens one undo step.
- `services/actions.groups_on_stage`; `actors(db, member, stage_id)` gives each group `on_stage` when asked from a
  Stage (`GET /actions/actors?stage_id=`).
- `services/abilities.tell(..., grouped=True)` marks what came from a group's action. `set_types/ability_efx.py`
  keeps no use for it when its kind shows on the character and no doer has an actor on the Stage; the browser does
  the same when none of them has a card (`AbilityEfxView.tsx`).
- `stage/StageControls.tsx`: `groupsHere`, `allGroups`; All calls `api.runGroupsAction`.
- `color/theory.ts` `nameOutline` (and `nameOutlineShadow`) is the rule. `components/ownerColor.ts` gives
  `--owner-outline`; EFX - Actions gives `--use-outline`; SVG names (`Spotlight.tsx`, `MapTokens.tsx`) take it as
  their stroke, drawn under the fill.

## Tests

`tests/test_action_effects.py` (groups on a Stage, a group with nobody there shows nothing, several groups told
once), `stage/ActionControl.test.tsx` (All: one run, only the groups on the Stage), `AbilityEfx.test.tsx` (nothing
in the middle for a group's action, the outline of the words), `color/theory.test.ts` (the outline).
