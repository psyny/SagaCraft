# 107 - Dice roll requests and the spotlight

Status: Done (not yet looked at in the running app: see "Tests")
Requirements: SET-123, SET-124, SET-125, SET-126, SET-127
Depends on: 23 (Dice roller), 76 (conditions: effective values)

## Goal

On a Dice roller, the DM asks characters for a roll ("Stealth, the whole party"): each character's players get a
prompt, click it, and the server rolls and adds that character's bonus. The DM can roll any prompt for its player,
and can decide, unseen, what the dice will show. A flashlight on the tray lights the rolled dice on every screen, for
those who can't find them on a busy Stage.

## Out of scope

- Requests for instances (an encounter's "Goblin 2"): a request is for characters; the DM rolls a monster's dice on
  the tray.
- A formula typed on the spot: a request uses one of the Set's roll types.
- Targets to beat, successes and failures: the app shows the total, the table reads it (no rulings).
- Hiding a request's result from the other players: an answer is a row like any other, for whoever sees the Set.

## UX

The DM, mid-session, in Play (the players on the live Stage).

- **Ask** (the tray's speech-bubble button, by Roll): a small form. The roll (the first roll type at first), what's
  added (Nothing, or one of the characters' numbers, counters or calculated values), who (the character groups, then
  the player characters and those in a group, as chips; the active player party is picked at first), maybe a name
  (else the variable's, else the roll's), maybe what the dice land on. **Ask**. The form starts from what was asked
  last: the same again is two clicks (open, Ask); another skill for the party is three.
- **Prompts** wait at the top of the tray, also when it's minimized, and for players who don't roll on this tray:
  - a player gets one gold button per character they control: "Stealth · Thorin · 1d20 +3". One click rolls;
  - the DM gets every prompt, by request: the character's name with its bonus (a click rolls it for the player),
    "→ ?" (pick what its dice land on: a d20's numbers as buttons, more dice typed "3, 5"; shown "→ 17" once
    picked, to the DM only) and ✕ (call it off); "✕ all" calls the whole request off.
- **The answer** is thrown like any roll and stays as a row: "Ana · Thorin: Stealth", the total in its roll type's
  column with "12 +3" under it. Rolled by the DM for a player: in that player's dice and row, "(rolled by The DM)".
- **The spotlight** (the DM's flashlight in the tray, after Clear, Clear all and the eye): the whole Stage goes dark
  under the dice (they stay bright), with a ring of light around the rolled dice, until it's turned off (a new roll, Clear, Clear all and hiding or showing
  the rolled dice turn it off too). In each ring, the name of whoever rolled its dice, once per roller, by one of
  their dice and off the dice and the other names, in their colour (outlined white on a dark colour, black on a light
  one). The DM's click lights every screen that shows the Set (the
  live link's too); a click while it's on turns it off for everyone. Players have no button for it.
  Disabled with no rolled dice showing.

## Design

All in the Dice roller's Set type; the Stage core is as it was.

- **Config** (`set_types/dice.py`): `requests: [{id, label, roll (a copy of the roll type), variable, thing (its
  name), prompts: [{id, resource_id, forced}]}]`, `spotlight` (a number, or None). Neither goes in Saga templates.
- **Commands** (the DM): `request.create {type_id, variable, label, resource_ids, group_ids, values}`,
  `request.force {prompt_id, values}`, `request.dismiss {prompt_id | request_id}`. At most 8 requests, 30 prompts
  each.
- **Acts**: `request.roll {prompt_id}` (the character's controllers, `services/resources.controller_ids`, or the DM;
  not the tray's "who rolls": the DM asked; players are refused while the Stage is paused, as for every act);
  `spotlight {on}` (the DM).
- **The bonus** is read when the roll is made, and for each prompt shown: the character's effective values
  (`services/conditions.effective`) with its calculated ones; a counter adds its current value; rounded down.
- **The result**: the dice read by the roll type (its own modifier included) plus the bonus; the row's group carries
  `request: {character (the name players see), thing, natural, bonus, rolled_by?}`.
- **Visibility**: `render` gives a player only the prompts of characters they control, without `forced`; the DM gets
  all, with `forced`, and `ask` (the variables, groups and characters to ask from). A rolled row never says its
  dice were picked. Viewers and the live link get no prompts.
- **The spotlight** needs no message of its own: `spotlight` changes with the Set, every screen gets the Set again
  (the usual push) and lights up when the number is new to it (`Spotlight.tsx`: an SVG over the Stage's Sets and
  under its toolbars and Set bar: one dark sheet over everything, rings from the 3D dice's places on that screen, dice close together in one pool;
  it follows the dice and the Stage's view; `pointer-events: none`; a plain fade, the ring's slow pulse only without
  reduced motion). Names are placed by `placeNames` (pure): under a roller's lowest die in the pool, else over or
  beside one of their dice, else a little farther.
- **The tray's windows** (Ask for a roll, what dice land on) render in the tray's toolbar, over the Stage's Sets:
  the Dice roller lets clicks through while no dice wait on it, so a window inside the Set couldn't be clicked. They
  open over the tray, under it when there's no room above, and stay on the screen.
- **Undo**: none of it is a step (dice never are: STG-50).

## Tools chosen

None new.

## Steps

- [x] Server: requests, prompts, the roll with its bonus and picked values, per-viewer render, the spotlight.
- [x] Tray: Ask form, prompts, the preset picker, the answer's row.
- [x] Spotlight: dice places from the 3D scene, the overlay, the tray's button.
- [x] Tests, docs.

## Tests

- `tests/test_dice.py`: `test_roll_requests` (who asks, what's checked, a group and characters, each player's own
  prompt, the pick honoured and never in a player's content, paused, the DM rolling for a player, effective values, a
  counter, dismissing, no bonus, "who rolls" not applying), `test_the_spotlight` (the DM only, everyone gets it, the
  live link too, off, nothing to light; off after a roll, a clear, clear all and hiding the dice).
- `DiceSetView.test.tsx`: a player's prompt and the answer's row, the DM's prompts, the Ask form's defaults and its
  second time, the typed values, the pools, the names' places, no spotlight button for a player.
- Not checked in the running app: the spotlight and the tray's windows on an interface-layout Stage and on a zoomed
  canvas, and the tray docked at the top (its windows opening under it).

## Changes from plan

- A player's flashlight lights their own screen (the request was for the DM's): whoever can't find the dice doesn't
  have to ask.
- The DM's request commands are Set commands; rolling a prompt and the spotlight are acts, with the tray's others.
