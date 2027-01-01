# 147: Dice land by their character, lines to the names, no film on standees

Status: **built** (2027-01-01).

Covers: SET-159, SET-160, SET-161, EFX-25, RUL-102.

## What

- **A character's dice land by it.** With the Dice roller's setting **Roll over the character** on (it is at
  first), the dice of a roll made as a character are thrown at that character's card in an Actors Scene on the
  Stage and stay by it: a roll from the tray, an answer to a roll request, and the dice of an action run on the
  character (a party's Roll initiative: each character's die by its own card).
- **Beside the card first.** The zone goes under the card when the scene has room there (inside the Actors Scene,
  on no other card); else over it, else on its left, else on its right; with no room beside it, on the card itself
  (a standee: in one row with the other standees' dice, over the tallest one's head (or as high as the scene goes), and only with no room there about the middle of its picture).
- **The zone grows with the dice.** It is the card's size for a few dice and grows, keeping the card's shape (lying
  down when only that fits), until a large pool has room. Dice are never made smaller.
- **An action's dice read as a table** in the tray: who (the character; the player when there is none), the result,
  then what made it (the action, its formula, the dice). The tray shows every row; "Only the latest" folds it.
- **What an action did is told as a summary**, both to whoever ran it (under the Stage's Actions control, in a
  character's actions) and to the others (their notice): the action and how many changes and rolls, with three
  buttons at its top right: Undo, More (what it did, line by line) and Close.
- **Otherwise, the throw as it was**: a roll with no character, a character with no card on the Stage, or a card
  outside the Dice roller.
- **The spotlight ties each die to its name with a line**, in every mode that shows names: from the die's middle to
  the name's, 1px in the roller's colour with its 1px outline (the name's own rule). It is not drawn over a die nor
  over a name, so it reads as passing under them.
- **EFX - Actions draws no film on a standee**: a standee is a cutout, with nothing behind it to darken. Cards and
  the middle of the Stage keep the film.

## Design

- The server keeps only the setting (`over_character`, in the Set's config, its content and a template's settings).
  Where the dice land is each screen's own work, as the whole throw already is: only the faces are the server's.
- `dice/physics.ts`: `landingZone(card, count, w, d)` (pure) makes the zone: the card, grown about its middle
  keeping its shape until `count` dice fit (`ZONE_ROOM` times their footprint), never larger than the throw's box
  and moved inside it; null when the card's middle is outside. `simulate(..., zone)`: the dice are aimed so their
  first flight ends most of the way to a place in the zone; a die on the floor outside it rolls towards it; once
  in, the zone's edges are walls for it; a die rests only in its zone.
- `dice/DiceScene.tsx`: `landBy(rollId)` gives the card's box in the Set's px when the roll is placed; it is turned
  into the throw's frame (`unturn`, the tray's edge, the field's shift). The dice already resting in the zone count
  towards its size.
- `stage/sets/dice/DiceSetView.tsx`: the card is the Actors Scene's `[data-card-resource]` slot of the roll's
  character, read where it is going (`data-card-at`: a roll that changes the order moves the cards), with its
  scene's box and its other cards. `physics.besideCard` (pure) picks the side. The rolls already on the Set when
  the Stage opens wait for the cards to stop sliding in, then rest by them.
- An action's roll carries its character (`services/actions._dice_owner` → `action_rolled`'s `resource_id`).
- `ResultRow`: groups that aren't one of the tray's roll types are lines (`.dice-tray-lines`) across the roll
  types' columns. `saga/ActionsPanel.tsx` `ResultNote` (the runner's) and `saga/ActionNotices.tsx` (the others'): the
  summary and its buttons.
- `stage/sets/dice/Spotlight.tsx`: the lines are in the names' SVG, under the names, inside a mask that is black
  in a circle over each die (the die's own size as drawn: `Spot`'s `body`) and in a box over each name (its
  measured width).
- `stage/sets/abilityEfx/AbilityEfxView.tsx`: an effect shown on a character whose slot holds a standee sets its
  film to nothing.

## Tests

- `dice/dice.test.ts`: dice land and rest in their zone wherever it is, for 1, 4 and 12 dice; the zone is the
  card, grows for more dice, stays in the box, and is none for a card off the Set.
- `dice/dice.test.ts`: the zone goes under the card, else over, left, right, lying down when it must, else nowhere.
- `saga/ActionNotices.test.tsx`: the summary, its three buttons, the details on demand.
- `tests/test_dice.py`: the setting is on at first, can be turned off, and refuses what isn't a yes or a no.
  `tests/test_display_and_action_upgrades.py`: an action's roll names its character.
- In the running app: six characters in a row of cards and as standees, rolls of 1 to 8 dice each, on opening the
  Stage and thrown live; a roll with no character; a rest's effect on a standee.
