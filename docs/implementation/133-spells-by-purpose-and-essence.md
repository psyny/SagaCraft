# 133 - Spells by purpose and essence

Status: Done
Requirements: RUL-92 (and RUL-90, changed)
Depends on: 123 (authored sigil vectors), 126 (narrowing a list of options)

## Goal

A player choosing spells thinks "I want something that heals" or "a fire spell" before thinking of a school. Every
spell already carries that reading: its sigil vector says what it is for (its intents) and what it is made of (its
essences). The builder's list could be searched by those words as tags, which nobody would guess. They are now two
choices beside Level, School and Book.

## Design

- A filter's data may be a **list**: the filter offers each value the options have, and an option is kept when the
  chosen value is among its own (`BuildTab.tsx`: `filterValues`, used by `optionFilters` and by the list). Words are
  ordered by the name they are shown with.
- A category may name up to 6 filters (`domain/archetypes.MAX_FILTERS`).
- The spells pack (`backend/scripts/build_spell_pack.py`): each spell's `data` has `purpose` (the intents its sigil
  draws) and `essence` (the essences it draws); the category's filters are Level, School, Purpose, Essence, Book.
  The purposes are named in a player's words (`PURPOSES`: Burst is "Damage", Protection is "Protection and healing",
  Creation is "Creation and summoning", Transformation is "Change").

Nothing here is the app's knowledge of D&D: the pack names the filters and the words, the builder reads them.

## Steps

1. `filterValues`; `optionFilters` and the list read lists; names order words.
2. `MAX_FILTERS` 6; the pack's data and filters; pack and D&D Basic rebuilt.
3. Tests: `optionFilters.test.ts`, `tests/test_spellbook.py`.
4. A look: Damage + Fire among a wizard's spells.
