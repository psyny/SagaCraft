# 144: Group actions on the Stage

Status: **built** (2026-12-31).

Covers: SET-156, RUL-96.

## What

- **A group's action shows nothing itself** on EFX - Actions. What is shown is always a character's action: when a
  group's action triggers an action on its characters (a party's rest triggers each character's rest), that
  character action is shown, as its own kind is set up on the Stage (not shown, on the character, full screen;
  sigil, simplified, words). It is shown **once** for all the characters it ran on: on each one's card together,
  or once in the middle. A group action with no such trigger (rolling initiative for a group) shows nothing: its
  dice are on the Dice roller already.
- **All**, first among the groups in the Stage's Action control: it offers every action some group has; Run runs it
  on each group that has it, one after the other, and gives one result for all.

## Design

- `domain/actions.run` records each action it runs (`ran`: its key, the thing, the thing whose action triggered
  it).
- `services/actions._show_on_stage`: a character's (or instance's) own action is told as before; for a group's,
  the character actions it triggered directly are told, one `tell` per action with all its characters.
- `services/abilities.tell(db, member, what, doers)`: `doers` are (character, its instance or none); several:
  nobody is named, each is a target.
- `stage/sets/abilityEfx/AbilityEfxView.tsx`: in words, on the character, with several targets: a box on each
  card. Simplified already played on every target's card.
- `stage/StageControls.tsx`: `allGroups` (the entry), `together` (several results as one); the runs are the
  ordinary group runs, so each is checked and undone as any other.

## Tests

`tests/test_action_effects.py` (a party's rest: only the characters' rest is shown), `stage/ActionControl.test.tsx`
(All: first, runs on each group that has the action), `stage/sets/abilityEfx/AbilityEfx.test.tsx` (words on each
card).
