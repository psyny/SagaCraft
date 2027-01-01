# 147: Dice land by their character, lines to the names, no film on standees

Status: **built** (2027-01-01).

Covers: SET-159, SET-160, EFX-25.

## What

- **A character's dice land by it.** With the Dice roller's setting **Roll over the character** on (it is at
  first), the dice of a roll made as a character are thrown at that character's card in an Actors Scene on the
  Stage and stay by it. In the Standee layout they land about the middle of the standee's picture.
- **The zone grows with the dice.** One die or a few land on the card; a large pool lands in a zone about the card's
  middle, the card's shape, large enough for them. Dice are never made smaller.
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
  character (a standee: a square about the middle of its `.standee-clip`). The rolls already on the Set when the
  Stage opens wait for the cards to stop sliding in, then rest by them.
- `stage/sets/dice/Spotlight.tsx`: the lines are in the names' SVG, under the names, inside a mask that is black
  in a circle over each die (the die's own size as drawn: `Spot`'s `body`) and in a box over each name (its
  measured width).
- `stage/sets/abilityEfx/AbilityEfxView.tsx`: an effect shown on a character whose slot holds a standee sets its
  film to nothing.

## Tests

- `dice/dice.test.ts`: dice land and rest in their zone wherever it is, for 1, 4 and 12 dice; the zone is the
  card, grows for more dice, stays in the box, and is none for a card off the Set.
- `tests/test_dice.py`: the setting is on at first, can be turned off, and refuses what isn't a yes or a no.
- In the running app: six characters in a row of cards and as standees, rolls of 1 to 8 dice each, on opening the
  Stage and thrown live; a roll with no character; a rest's effect on a standee.
