# 101 - Actions that come with archetypes, and cues

Status: Done
Requirements: RUL-28, RUL-29, RUL-63, RUL-64, RUL-65
Depends on: 37 (actions), 76 (conditions and the DM's review), 100

## Goal

An action can belong to archetypes: only characters that have one of them (at a level) get its button. An action says
how it's used (a label) and can be proposed by the turn controls. This is what resource tracking for a class needs:
"Feed", "Cast at rank II", "Stamina recovery at the start of its turn".

## Out of scope

Running the game: attacks, saves, targets' reactions, action economy. The label is a label; nothing counts actions.

## UX

A character's Actions list holds only what it can do; its label ("Bonus Action") is a chip beside the name; past
eight actions a search appears. A cue's action shows in the DM's review with the conditions' lines, ticked: the app
proposes, the DM confirms.

## Design

An action's new fields (`domain/actions.py`), all optional:

| Field | What it is |
|-------|------------|
| `archetypes` | Only characters with one of these (none: every character of its types) |
| `min_level` | ... at this level at least |
| `activation` | How it's used: a label |
| `cues` | `fight_start`, `round_start`, `turn_start`, `turn_end`, `fight_end`: proposed then, on whoever has it (turn cues: whose turn it is) |
| `listed` | Off: no button (only triggered or proposed) |

`services/actions.py` filters a character's offers by its archetypes; `services/conditions._cue_actions` adds the
cues' actions to the moment the turn controls make, as change lines worked out by the same code as a condition's
action effect. Template → Actions edits the fields.

## Steps

- [x] The fields, their check, the filter.
- [x] Cue lines in the review.
- [x] The action editor's fields; the chip and the search in the Actions list.
- [x] Tests: `tests/test_action_cues.py`.

## Changes from plan

None.
