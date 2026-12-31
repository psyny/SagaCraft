# 129 - Lists in their category's order

Status: Done
Requirements: RUL-91
Depends on: 117 (the sheet), 124 and 126 (what a category says of its archetypes' data)

## Goal

A character's spells were listed in the order they were picked or by name: a 3rd-level spell between two
cantrips. Every spell list a player knows goes cantrips first, then level by level. Lists of a category are now in
the order the category names.

## Design

An archetype category may carry `order`: the `data` key its lists are ordered by (`"order": "level"` for the
spells pack's category). `domain/archetypes.parse` keeps it when it is a key.

- **The sheet** (`services/displays.in_order`, used by `archetype_entries` for a list of one category): the
  character's picks by that value, numbers before words, then by name.
- **The builder** (`saga/build/BuildTab.tsx`, `inCategoryOrder`): the options of a choice the same way, before a
  theme's own ordering (what fits the theme still comes first). Options of a category that names no order, or of
  different categories, keep their places among themselves.

## Steps

1. `domain/archetypes.py` (`order`), `build_spell_pack.py`; pack and D&D Basic rebuilt.
2. `services/displays.py` (`in_order`); `api/types.ts`, `BuildTab.tsx` (`inCategoryOrder`).
3. Tests: `tests/test_sheet_pages.py::test_a_list_is_in_its_categorys_order`, `tests/test_spellbook.py` (the
   category), `saga/build/optionFilters.test.ts`. Seen in the app: a wizard's options from cantrips to 9th level,
   its sheet's spells by level.
