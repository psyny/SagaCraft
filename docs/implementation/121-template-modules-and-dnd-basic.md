# 121 - Template modules, packs and D&D Basic

Status: Done
Requirements: TPL-42, TPL-43, TPL-44, TPL-45, TPL-47, RUL-84, RUL-85, RUL-86
Depends on: 99 (template parts), 100 (building characters), 101 (actions of archetypes), 102 (DnD Twinterview Lite)

## Goal

One template can hold more than one table plays with. The Saga's admin picks which **modules** of the template stay
on, and big shared lists (every spell of a book) are kept once for the app instead of in each Saga's copy.

1. A template names its modules; what belongs to one is there only while it's on.
2. A module may ask for a declaration (owning the book whose content it brings) before it goes on.
3. Packs: lists of archetypes kept by the app, read by templates, loaded by browsers once per version.
4. A new built-in template, **D&D Basic**: the light D&D chassis, the twelve classes as resource trackers, the spell
   books as modules, and Twilight Interview as a module.

## Design

### Modules (TPL-42, TPL-43)

`modules` in the template's rules part: `{key, name, description, group, on, requires, declaration, declared}`.
Archetype categories, archetypes, actions, conditions, the creation's slots and guidance themes may carry
`"module": key`; what has none is the template's core. `domain/modules.py` (pure):

- `active(doc, packs)` gives the document as it's played: entries of modules that are off taken out, with the
  archetypes of a category taken out, the categories that are gone removed from the choices of the creation and of
  archetypes (a choice left with none goes), and the triggers to actions taken out removed.
- `switch` turns one on or off: on needs the modules it requires and its declaration; off turns off those that
  require it.

Saving a template (`services/saga_templates._save`) keeps the **whole** document as checked: it is read with every
module on, and each action, condition, creation choice and guidance theme keeps its module.

Importing a template into a Saga (TPL-47) turns on the file's modules that hold archetypes the Saga's characters
have (with the modules those require), and the import window says which; a module that needs a declaration goes on
only if the Saga had already made it.

`Ruleset` parses the played document, so every reader of a Saga's ruleset sees only what is on. The Saga's stored
template keeps everything (`Ruleset.data` is the whole document: what a new Saga copies): a module turned back on
brings its content back as it was. Display templates keep the elements that show the variables of modules that are
off (`Ruleset.dormant_variables`), and a sheet leaves out the lists of archetype categories the Saga doesn't play
with.

Template › **Modules** lists them by group with a tick each. One that asks for a declaration shows its text and goes
on with "I declare it: turn on". Command `module.set {key, on, declared}` (the Saga's admins).

### Packs (TPL-44)

`backend/sagacraft/packs/<key>.json` (`sagacraft.pack`): `{key, name, version, categories, modules, entries}`,
entries being archetypes tagged with the pack's modules. A template lists the packs it reads (`packs`) and repeats
the pack's modules among its own; entries of modules that are on join its archetypes. A Saga's copy never holds
them. `/ruleset` sends a pack's archetypes as `{key, pack}` and names the packs in use with their versions; the
browser reads `/api/packs/{key}?v=<version>` once (kept by the browser, signed-in accounts only) and fills them in
(`frontend/src/api/packs.ts`). An archetype may carry `data` (its own facts: a spell's level, school, range).

### The spell pack (RUL-84)

`dnd_spells`, built by `backend/scripts/build_spell_pack.py` from the spell data in `backend/sagacraft/spellbook/`:
one archetype per spell in category `dnd_spell` (a book category), tagged with its classes, level and school; one
module per book, each with the declaration "I own <book> and use its spells here for my own table."

### D&D Basic (RUL-85, RUL-86)

`rulesets/dnd_basic.json`, built by `backend/scripts/build_dnd_basic_template.py` from the generated DnD Twinterview
Lite file:

- **Core**: abilities, saves, skills, Hit Points, Hit Point Dice, the creation (class, skills, increases, scores),
  the rests and initiative.
- **D&D classes** (on): barbarian to wizard. Each gives Hit Points, saving throws, its Hit Point Die button, its
  ability score improvements and its own counters (rages, ki, channel divinity, sorcery points...) with a button to
  spend one. Casters get, from their tables, spell slots by level, spell save DC, spell attack, cantrips and spells
  known or prepared, kept in two hidden archetypes the classes give (`dnd_spellcasting`, `dnd_spell_slots`), so one
  set of **Cast with a Nth-level slot** buttons serves all; a warlock has pact slots. A class opens an optional
  **Spells** choice from the spell books that are on, filtered by its class. Short and Long Rest bring back what
  each returns, through hidden actions.
- **Spell books** (off, each needs D&D classes and its declaration).
- **Twilight Interview** (off): everything DnD Twinterview Lite adds.

DnD Twinterview Lite stays a template of its own.

## Tools

None new.

## Steps

1. `domain/modules.py`, `domain/packs.py`, `Ruleset` reading the played document, `module.set`, `/api/packs`.
2. The spell data and its scripts in `backend/sagacraft/spellbook/`; `build_spell_pack.py`.
3. `build_dnd_basic_template.py` and the template.
4. Template › Modules; packs filled in by the browser.
5. `make spells-pack`, `make dnd-basic`.

## Changes from the plan

None.
