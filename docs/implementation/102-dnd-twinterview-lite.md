# 102 - DnD Twinterview Lite

Status: Done
Requirements: TPL-32
Depends on: 99, 100, 101

## Goal

A built-in template for the user's own book, *Twilight Interview* (`HomeBrewery/books/twilight-interview`): a
character of its four classes is built whole and legally, and its resources are tracked in play. "Lite": the app
helps with resources (stamina, blood, supplies, analysis, Hit Dice, rests); it doesn't run the fight.

## Design

- **Generated**, never edited: `backend/scripts/build_twinterview_template.py` reads the book's data
  (`data/*.yaml`) and its players' text (`output/players.md`) and writes
  `backend/sagacraft/rulesets/dnd_twinterview_lite.json` on DnD Lite's game, display and starting content. Run it
  again when the book changes (`--book <folder>` for another place).
- **Rules**: the six abilities with modifiers, saves and the 18 skills (proficiency as a number: 0, 1, expertise 2),
  proficiency bonus, AC, Hit Dice. Categories: class, lineage and its traits, background, node, gene, maneuver, gift,
  Dominion, spell, talent, Discipline, art, secret; skills and score increases are hidden ones. Creation: class,
  background, two skills, three score points; scores by standard array, point buy or rolled.
- **Classes** (20 levels): Hit Points, Hit Dice and saves as bonuses; their tables as variables by level (stamina,
  shapeshifts, blood, spell cost, supplies, vigilance, analysis...); their features as text; their choices as slots
  (genes by points, a lineage and its traits, a Dominion's free rank and gift points, a Discipline and talent points,
  secrets, nodes at 3, 11 and 17, improvements at 4, 8, 12, 16 and 19).
- **Game**: each class's resource actions (Shapeshift, Enter a Frenzy, Feed, Cast a spell at rank I to V, Use an Art,
  Subvert...), an action for each pick that spends a resource, rests per class, Stamina recovery proposed at a
  werewolf's turn start, Forethought at a fight's start; conditions Frenzy, Beast Form, Starving, On Watch.
- What the blocks don't say stays text for the table: a half-blood's and a dhampir's limits on trait slots, no score
  above 20, a vampire resting at 0 blood.

## Steps

- [x] The generator and the file.
- [x] Tests: `tests/test_twinterview.py` (the file loads; a character of each class builds with the book's numbers;
  a Saga plays it through the API).

## Changes from plan

None.
