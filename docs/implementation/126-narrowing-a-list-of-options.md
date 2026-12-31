# 126 - Narrowing a long list of options

Status: Done
Requirements: RUL-90, SAGA-31
Depends on: 100 (building characters), 121 (packs), 124 (a category's facts)

## Goal

A wizard chooses spells from a list of about three hundred. The list had a search and "only what it can take";
finding "a 3rd-level evocation" meant knowing its name or scrolling. The list is now narrowed by what the options
are: for spells, their level, their school and their book.

## Design

### A category names what its list is narrowed by (RUL-90)

Nothing about spells is in the code. An archetype category says which of its archetypes' `data` a list of them can
be narrowed by:

```json
{"key": "dnd_spell", "name": "Spell",
 "filters": [{"key": "level", "name": "Level", "names": {"0": "Cantrip"}},
             {"key": "school", "name": "School"}, {"key": "book", "name": "Book"}]}
```

- `filters`: up to 4 `data` keys, each with the name it is offered under.
- `names`: for values that read better as words (level 0 is a cantrip), up to 30.

`domain/archetypes.parse` keeps them cleaned, like `facts`; the spells pack's category names level, school and book
(`backend/scripts/build_spell_pack.py`).

### The list (SAGA-31)

In the builder's list of a choice with more than 8 options (`saga/build/BuildTab.tsx`, `SlotPane`), beside the
search: one choice per filter named by the categories of the list's options (`optionFilters`).

- A choice offers the values the options have for that key: numbers in order and said with the filter's name
  ("Level 3"), words in alphabetical order, a named value by its name ("Cantrip"). Its first entry is "Any level".
- A filter all the options agree on is left out (a list of one book has no Book choice).
- Filters, the search and "only what it can take" narrow together; once narrowed, the list says how many are left
  ("7 of 296").

## Steps

1. `domain/archetypes.py`: `filters` on a category. `build_spell_pack.py`: the spells' filters; pack and D&D Basic
   rebuilt.
2. `api/types.ts`, `BuildTab.tsx` (`optionFilters`, the choices, the count), `styles.css`.
3. Tests: `tests/test_spellbook.py::test_a_category_names_what_its_list_is_narrowed_by`,
   `saga/build/optionFilters.test.ts`. Seen in the app: a wizard's spells narrowed to level 3 evocations.
4. `make.bat`: the `spells-check`, `spells-apply` and `spells-build` targets run their scripts.
