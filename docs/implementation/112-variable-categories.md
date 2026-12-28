# 112 - Variable categories and named rolls

Status: Done
Requirements: RUL-77, RUL-78, RUL-79, RUL-80, RUL-81, TPL-40, SET-128, SET-129, SET-130, SET-131
Depends on: 30-actions-and-calculated-variables, 100-building-characters, 107-dice-roll-requests

## Goal

A template writes what repeats once. D&D's eighteen skills are one list of members (Perception on Wisdom, Stealth on
Dexterity...) and two categories on it: the proficiency mark a character has in each, and the modifier worked out
from it, with one formula for all. A category's variables are rolled by name (Normal, Advantage, Disadvantage):
whoever rolls picks which, on their sheet and on the DM's roll request.

With it come three fixes on the Stage: the spotlight's dark under the dice, a die added shown once, a dragged card
moved once.

## Out of scope

- Categories of items, groups and other kinds: characters only.
- Bounds on a number category (a mark kept from 0 to 2), and names for its values ("Proficient", "Expertise").
- One display element for a whole category: sheets and cards list a category's variables one by one.
- A roll from an encounter instance's sheet (its values are its card's; the roller reads the character's).
- A list of members or a category renamed keeps its key: variables' keys never change.

## UX

- **The DM asking** (play): the ask form's "what's added" groups the variables by category; picking one that has
  named rolls sets the roll to "Their pick". Naming a roll type instead still works.
- **A player answering** (play): the prompt shows the request and one gold button per named roll, each with its dice
  and what's added. One click rolls.
- **From a sheet** (play): on a Stage with a Dice roller, a value with named rolls shows a small die mark; a click
  opens its rolls, a pick rolls and closes the sheet (the dice are behind it).
- **The template's author** (prep): Template › Characters › Categories: the lists of members, then the categories.
  Everything is edited in place.

## Design

- **Data** (`sagas.template`, `kinds.character`): `lists` (`{key, name, members: [{key, name, base}]}`) and
  `categories` (`{key, name, list, type: number | calculated, label, default | formula, view, edit, rolls:
  [{key, name, roll, add}]}`). In a template file they are in the rules part, with the kinds.
- **Expansion** (`domain/variable_categories.py`, pure): `Ruleset` turns them into ordinary shared character
  variables keyed `<category>.<member>` when it reads the template, each knowing its category, member and named
  rolls (`AttributeDef.of_category`, `member`, `rolls`). Nothing else changes shape: values are kept under that key,
  sheets, bonuses, conditions and roll requests read them like any variable. A category's key can't be a variable's.
- **Formulas**: a category's formula is written out per member (`base` is the member's base variable, another
  category's key of the same list its variable of the same member). `domain/calculated.py` reads dotted names
  (`skill.perception`), in every formula of the app.
- **Template command** `categories.set` (`{lists?, categories?}`, each replaced whole, checked by parsing the
  template; new things get their keys from their names). Import in "add" mode adds the lists and categories the Saga
  doesn't have.
- **Dice roller** (`set_types/dice.py`): a named roll is usable where the Set has its roll type.
  `request.create` without `type_id`, for a variable with named rolls, makes a request with `choices`;
  `request.roll` takes `roll` (the named roll's key; the first when absent). The DM's pick of what the dice land on
  repeats over the dice of whichever named roll is thrown. New act `variable.roll` (`resource_id`, `variable`,
  `roll`): the character's players in control or the DM, whoever may roll on the Set; refused while paused like
  every act. The answer's row says the named roll ("Perception (Advantage)"); a named roll that doesn't add shows no
  bonus.
- **Frontend**: `RollRequests.tsx` (`byCategory`, `THEIR_PICK`, the choice buttons), `stage/StageRolls.ts` (the
  Stage's Dice roller for what isn't the roller: its Set and roll types, from `StageCanvas`),
  `CharacterSheet.tsx` (`namedRollsOf`, the roll popover), `saga/template/CategoriesEditor.tsx`.
- **DnD Twinterview Lite 0.2.0** (the generator): lists Abilities and Skills; categories Ability check
  (`check.strength`), Save proficiency and Save (`save.wisdom`, `save_modifier.wisdom`), Skill proficiency and Skill
  (`skill.perception`, `skill_modifier.perception`), the calculated ones with Normal, Advantage and Disadvantage.
  Classes and skills grant the marks. Its sheet lists saves and skills.
- **The spotlight** (`Spotlight.tsx`): the dark is its own layer just under the Dice roller's Set, lifted over the
  other Sets while the spotlight is on (its panel and title unseen then); rings and names stay on top.
- **A die added** (`DiceSetView.tsx`): which dice shown ahead the server's tray already holds is worked out in the
  render that brings them (the member's dice against what they were when the batch went, plus the batch), so the two
  are never on the screen together.
- **A dragged card** (`ActorsSceneView.tsx`, Free layout and the custom order): the card stays where it was dropped,
  without animating, until the command's answer is in.

## Tools chosen

| Need | Choice | Why |
|------|--------|-----|
| Formula placeholders | Text substitution on whole names, then the existing parser | The written-out formula is an ordinary one: checked and worked out by the code that exists |

## Steps

- [x] Lists, categories, their expansion; dotted names in formulas
- [x] The template command, import, the Categories editor
- [x] Named rolls on requests and from sheets
- [x] DnD Twinterview Lite regenerated
- [x] The spotlight's dark, the die added, the dragged card

## Tests

- `tests/test_variable_categories.py`: cleaning and expansion, dotted names, a Saga's categories through the
  command, a mark changing its modifier, the ask options, a request with choices (a wrong one refused, the DM's pick
  on every die), `variable.roll` (someone else's character refused, a variable without rolls refused, a roll that
  doesn't add).
- `tests/test_twinterview.py`: the new keys, marks granted by classes and skills.
- `NamedRolls.test.tsx`: the ask form's categories and "Their pick", the choice buttons for a player and the DM, the
  Stage's roller for sheets, a sheet's rolls, the editor (formula written out, lists and rolls saved whole).
- `DiceSetView.test.tsx`: the server's dice take the place of the ones shown ahead, none counted twice.
- In the app: a request answered with Advantage by a player, a roll from a sheet, the Categories editor on DnD
  Twinterview Lite, the spotlight over rolled dice.

## Open points

- A Saga made from DnD Twinterview Lite 0.1.0 keeps its own template (its skills are single variables): the new
  shape comes only with a new Saga or an import that replaces the rules.
- Not looked at in the app: the dragged card; the spotlight on an interface-layout Stage or with a Set over the Dice
  roller.

## Changes from plan

- A category's variables are ordinary variables made when the template is read, not a new kind of value: sheets,
  bonuses and conditions needed no change.
- Ability checks became a category too (`check.<ability>`), so they roll like saves and skills.
