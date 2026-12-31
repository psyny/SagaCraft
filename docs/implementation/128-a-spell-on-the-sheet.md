# 128 - A spell on the sheet

Status: Done
Requirements: DSP-63
Depends on: 117 (the sheet), 122 (spells used from the sheet), 124 (a category's facts and sigil)

## Goal

At the table, a player reads spells from the character sheet far more often than from the builder: "how far does
it reach, how long does it last". The sheet's list showed a spell's name, its activation and its text; the range
and the duration were in no place, and the sigil was never seen. The sheet now shows a spell as the builder does.

## Design

- **The entry carries the facts.** `services/displays.archetype_entries` adds `facts` (`[{name, value}]`) to an
  archetype's entry: what its category shows of its `data` (plan 124), read as text by `archetype_facts` (text and
  numbers, lists joined, the rest left out). Nothing names spells: a category with `facts` gets them.
- **On the sheet** (`saga/sheet/SheetPages.tsx`, `Entry`): a line of facts under the entry's head, wherever the
  list shows more than names. It is part of the entry's unit, so the screen and the paper both have it.
- **Read whole** (`EntryReader`): the facts as a list and the spell's sigil beside them (`SigilView`), as in the
  builder. The sigil comes from the Saga's template, which the sheet's host has (`EntrySigilContext`, given by
  `CharacterSheet.tsx`: the entry's archetype, its category's `sigil` key); a sheet shown without the template
  shows the facts alone. An entry that is used (a spell) can be read whole even when the list shows it in full.

Entries stay light: the facts are a few short strings, and the sigil's data is not sent with the sheet.

## Steps

1. `services/displays.py`: `archetype_facts`, `facts` on entries.
2. `api/types.ts`, `SheetPages.tsx` (the line, the reader, `EntrySigilContext`), `CharacterSheet.tsx`, `styles.css`.
3. Tests: `tests/test_sheet_pages.py::test_an_entry_carries_the_facts_its_category_shows`,
   `tests/test_spellbook.py` (a cast spell's entry), `saga/sheet/SheetFacts.test.tsx`. Seen in the app: a wizard's
   sheet, its spells page, Fireball read with its sigil.
