# 120 - A roll is a character's

Status: Done
Requirements: SET-147, SET-148, SET-149, SET-150, SAGA-27
Depends on: 107 (roll requests), 112 (named rolls), 118 (sheet blocks)

## Goal

Rolls belong to characters: a player may control several, a roll's bonus is a character's, and the table reads
"Thorin rolled 17", not "Ana rolled 17".

1. Whoever rolls on a Dice roller says which character they **roll as**; the first one they control by default.
2. The app keeps, for each member, the list of the characters they control.
3. A roll is named after its character everywhere a roll shows who made it.
4. On a sheet, any value with rolls is clicked to roll it; a block's name offers every roll of its values.
5. The DM, on a player's character, gets each way to roll twice: to roll it, and to ask the player for it.

## Design

### A member's characters (SAGA-27)

`SagaMember.characters`: the ids of the characters the member controls, oldest first. Control comes from several
places (a character's players in control, who can edit it, member groups, roles); the list is that answer, stored.
`services/controlled.py` keeps it with the session: a flush that adds, deletes or changes a character's values, who
can edit it, its owners or type, a member's role or a member group's members marks the Saga, and its lists are worked
out again before the commit. No other code writes the list. The DM controls every character and keeps an empty list.
A Saga whose lists were never worked out gets them the first time one is read (`controlled`).

### Roll as (SET-147)

The tray has **as** next to Roll: a player's characters (the first picked; with none, they roll as themself), and for
the DM "Myself" (picked) and the characters a roll can be asked of. The pick is kept in the browser, per Saga. The
act `roll` takes `as`, a character the member controls (the DM: any). The Set's content gives a player their
characters (`roll_as`).

### Named after the character (SET-148)

A roll's row has `by` (the character, by the name players see; the member when they roll as themself), `player`
(who threw it) and `resource_id`. Tray rolls, a roll request's answer, a roll from a sheet and an action's dice all
say it the same way. The tray's rows, the spotlight's names and the row's tooltip ("Rolled by Ana") read them. The
dice keep their player's colour and style.

### Rolling from the sheet (SET-149, SET-150)

A sheet says whether its values are the viewer's to roll (`rolls`: the DM, its players in control). On a Stage with
a Dice roller:

- a value with named rolls is clicked to roll it; one that can also be changed opens its editor with the rolls under
  it;
- a block's name is a button when one of its values has rolls: it lists them all ("Strength: Check", "Strength:
  Save");
- for the DM on a character a player controls (`has_player`), the list comes twice: **Roll** (the DM rolls it) and
  **Ask the player to roll**, a roll request for that character, that variable and that named roll
  (`request.create` with `roll`), which waits in the tray like any other.

## Steps

1. `SagaMember.characters`, its migration, `services/controlled.py`.
2. The Dice roller: `as`, `roll_as`, `by` / `player`, a request for one named roll.
3. The sheet's `rolls` and `has_player`; clicks on values and block names.
4. Tests: `test_dice.py`, `DiceSetView.test.tsx`, `SheetRolls.test.tsx`.
