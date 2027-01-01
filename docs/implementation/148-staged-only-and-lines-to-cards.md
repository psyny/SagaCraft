# 148: Staged only, rolls of hidden characters, lines to cards

Status: **built** (2027-01-01).

Covers: RUL-103, SET-162, SET-163.

## What

- **Staged only.** The Stage's Actions control has a **Staged only** toggle before Run when a group (or All) is
  picked, on at first. On: the group's action reaches only the group's characters with a card on that Stage,
  hidden cards included. "On that Stage" is what the DM's screen has of it: in an Actors Scene, the take open
  there, never another take's creatures. An instanceable character: its instances there that came with the group
  or with none, never the character behind them. With All, a creature in two groups is reached once, and a group
  with nobody there is left alone. Off: everyone in the group. A group's
  action run from anywhere else reaches everyone, as before.
- **A hidden character rolls for the DM.** A roll of a character whose cards on the Stage are all hidden from
  players (an instance's roll: its own card) reaches only the DM, its dice and its row in the results; the
  character's own player still gets it. A character with no card on the Stage rolls in the open.
- **The spotlight ties a die to its character's card** when the card is on the Stage and Roll over the character is
  on, in every mode but Disabled: a line from the die to the card, in the roller's colour with its outline, stopped
  at the card's edge; no name is drawn for it. A die lying on its card has no line. In the Standee layout the
  roller's name is shown and tied to its dice, as for a roll with no card. Rolls with no card keep their
  name and its lines.

## Design

- `services/actions._World.only_stage`: `related(..., "group_characters")` keeps the characters with an actor on
  that Stage (`staged()`: the actors each Set says are in play, `SetType.in_play`, by what the asking screen shows;
  `_here`), and of an instanceable one the instances there. `run_on_group` / `run_on_groups` take
  `stage_id` (the request's; checked to be the Saga's).
- An action's roll on an instance carries its `actor_id` (`_dice_owner`), so its dice land by its own card.
- `set_types/dice._rolls_seen`: what a viewer gets of the Set's rolls, by the actors' visibility (the Actors Scene
  mirrors "shown to players" there) and the character's controllers.
- `Spotlight.tsx`: `cardOf(dieId)` gives the card's box each frame; carded dice are left out of the names, drawn
  to the card's middle, and the cards' boxes join the lines' mask.

## Tests

- `tests/test_display_and_action_upgrades.py`: kept to a Stage, a group's action reaches only what is there; an
  unknown Stage is refused.
- `tests/test_dice.py`: hidden cards' rolls reach the DM and the character's player only; shown again, everyone.
- In the running app: Roll Initiative on All with Staged only, six cards: each die by its card with its line.
