# 106 - Rolled scores

Status: Done
Requirements: RUL-70, RUL-71
Depends on: 105

## Goal

A template says how scores are rolled, and players roll them in the app, once, with every die on record.

## Design

- A score method of kind `roll`: `dice` of `sides`, the highest `keep` added, plus `add`; `sets` rolled to pick one
  from; `order` `free` (placed where the player wants) or `rolled` (as they fell); `min_total`: a set under it is
  rolled again. Template → Creation edits them.
- `POST /tokens/characters/{id}/roll {method}`: the server rolls (`domain/build.roll_sets`, the system's random
  source) and keeps the sets on the build (`rolls`: each score's dice, the ones kept, the total). A player rolls
  once per token, while creating or reset; a reset keeps the dice, to be placed again, unless the DM asks for new ones. The DM rolls
  any time, and for a character not saved yet (`POST /build/roll`, the sets sent back with its build).
- The build's scores name the set picked (`scores.set`); placed freely, each total is used once (as a set to place);
  in order, the server writes the values.
- The Scores step shows each set: every score's total with its dice, the dropped ones struck through, and the set's
  total. The DM sees the same on the character.
- DnD Twinterview Lite: Rolling is 4d6, the highest three, one set, placed freely; "Rolled at the table" stays for
  scores typed in.

## In the builder

Rolling throws the dice in a small tray (`saga/build/RollTray.tsx`, the Dice roller's scene): each set in its own
colour, the first in the member's, every die landing on what the server rolled. Scores typed in (a `manual` method)
are the DM's where the template has another way: players don't see it and the server refuses it from them. DnD Twinterview Lite rolls two sets.

## Steps

- [x] The method, the rolls, their checks.
- [x] The route, the Scores step, the Creation editor.
- [x] Tests: `tests/test_tokens.py` (`test_rolled_scores`), `guidance.test.ts`.

## Changes from plan

None.
