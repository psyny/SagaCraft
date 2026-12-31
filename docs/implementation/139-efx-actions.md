# 139 - EFX - Actions, action kinds, casting Twilight spells, and the templates' names

Status: Done
Requirements: SET-154, RUL-93, DSP-64, TPL-58
Depends on: 122 (using abilities, the EFX Set), 136 (sigils on the sheet), 137 (the Twilight spells' sigils)

## Goal

From the owner (2026-12-31): the Set that shows spells shows everything that is done, each kind of action its own
way; actions say what they are like; Twilight spells are cast from the sheet like the others; the sheet's sigils and
its cast button look better; and the built-in templates are two, with new names.

## Design

### What an action is like (RUL-93)

An action of the template may say its **kind**: `spell` (spell-like), `ability` (ability-like), `common` (what
everyone does: a rest), `system` (bookkeeping the rests and the turns run). None said: common. It is edited with
the action (Template → Actions, "What it is like") and says only how a Stage shows the action being run. The
generators mark the built-in templates' actions (`backend/scripts/action_kinds.py`).

Using an archetype (a spell) is of the kind of the action it is used through when that action says one; else
spell-like for what draws a sigil and ability-like for the rest.

### EFX - Actions (SET-154)

The Set type `ability_efx` is named **EFX - Actions**. Besides a spell cast from a sheet, it is told every action
run on a character, one of its instances or a group (`services/actions._show_on_stage` → `services/abilities.tell`
→ `SetType.ability_used`, the event carrying its `kind`); an action only the DM is told about (`notify: dm`) is not
shown, and an action that pays for a spell is shown once, as the spell.

Its settings are one group per kind (`config.kinds[kind]`):

| Setting | Values |
|---------|--------|
| Display (`mode`) | Not shown, On the character (its card or standee in the Actors Scene; none on the Stage: the middle), Full screen (the middle of the Set) |
| Style (`style`, spells) | Sigil, or Info only (its name, who, and a short note of its own) |
| For a sigil | animated or still, the seconds its drawing takes (`draw`), lights around it, who and what in words under it |
| For all | how dark the film behind is, how long it stays, its size in the middle |

Starts: spells on the character as sigils, abilities on the character in words, common in the middle in words,
system not shown. A kind that isn't shown keeps nothing. **Test** is per kind, **Clear** takes away what is
showing, **Delete** removes the Set. A Set (or a template file) kept with one group of settings for everything has
them for its spells and abilities.

### Casting from the sheet (DSP-64)

An entry that can be used ends with a button across its card, **Cast** (what draws a sigil) or **Use**; the entry
read whole has the same button at its end. It opens the ways to use it, as before.

The Twilight Interview's spells are cast this way: their category is used from the sheet, a spell's level is its
rank (a cantrip: none), and "Cast a spell at rank N" is a way to cast the spells of that rank or lower (its cost in
blood is the action's).

### Sigils on the sheet and in the builder

Small sigils (the sheet's entries, the builder's list) have no background and no glow: their lines in the spell's
colour. On paper an entry's sigil is 135 px at the entry's top right and the entry's text goes around it.

### The built-in templates (TPL-58)

Two are offered: **Simple Example** (`dnd_lite`) and **DnD Basic** (`dnd_basic`). The Twilight Interview is DnD
Basic's module; the file the module is made from is kept, generated as before, in
`backend/sagacraft/rulesets/archive/dnd_twinterview_lite.json` (`make twinterview`, then `make dnd-basic`).

## Steps

1. `domain/actions` (kind), `services/actions` (shown on the Stage), `services/abilities.tell`, `set_types/ability_efx`.
2. The sigil player takes the drawing's seconds (`sc.cast` `draw`).
3. Frontend: the Set's view and settings, the action editor's kind, the sheet's button and sigils.
4. Generators: kinds, the Twilight spells' use, the names, the Twilight file's place.
5. Tests: `test_spellbook.py`, `test_twinterview_sigils.py`, `AbilityEfx.test.tsx`, `SheetUse.test.tsx`.
6. A look: a Twilight vampire's sheet (button, window, ways, paper), the builder's list, the Set's settings and Test.

## Not done

- The style **Simplified**: to be designed with the owner.
