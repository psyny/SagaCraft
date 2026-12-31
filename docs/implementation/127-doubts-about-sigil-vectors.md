# 127 - Doubts about sigil vectors

Status: Done
Requirements: TPL-54
Depends on: 123 (authored sigil vectors)

## Goal

A spell's sigil vector is an AI's reading of the spell (plan 123). Nothing checked a reading against the spell
itself: an entry that breaks a convention of the authoring prompt was found only by someone reading all 932. Plain
checks now ask about the entries a spell's own words disagree with, and the author answers.

## Design

`spellbook/lib/doubts.py` (pure): `doubts(spell, entry)` gives short sentences, each starting with its kind.

| Kind | Asked when |
|------|-----------|
| essence | the text rolls exactly one kind of damage (dice before it: "8d6 fire damage") and its essence is not one the sigil draws |
| essence | the first essence is a thing (fire, cold, lightning, thunder, acid, poison, water, plant, stone, metal) and neither the name nor the text has a word of it |
| essence | the text offers five kinds of damage or more to choose from and the sigil doesn't draw Magic alone |
| reach | the range line (read as `lib/learned.reach_of` does, a Self spell with its area) is two classes or more from the entry's reach; not asked of Touch spells, nor of a Self spell that carries the caster or their senses away |
| flow | the range says a cone or a line, or the name a wall, and the entry another flow |

A doubt is a question. The conventions allow most of what is asked in some case (a teleport's mishap damage, Gate's
60 feet), so nothing is changed by the checks themselves:

1. `spell_vectors.py doubts` (`make spells-doubts`) prints the open doubts and writes `authored/work/doubts.json`:
   each spell in doubt with its text, its entry and what is asked.
2. The author reads them (`PROMPT.md`, "Doubts"), answers the entries to change in `work/answer_doubts.json`, and
   `apply` keeps them.
3. `doubts --keep` marks what is left as looked at: the entry lists the kinds it was kept through
   (`"kept": ["reach"]`). An entry authored anew has no `kept`, so it is asked again.

The first run asked about 53 entries: three were changed to Magic by the "five kinds or more" convention (Elemental
Weapon in both editions, Songal's Elemental Suffusion), the others kept. A test holds the store to it: no shipped
vector is left in doubt.

## Steps

1. `lib/doubts.py`; `spell_vectors.py doubts [--keep]`; `make spells-doubts` in both make files.
2. `PROMPT.md`: the "Doubts" section and the round trip.
3. The store answered and kept; catalogue and pack rebuilt.
4. Tests: `tests/test_spell_vectors.py` (the checks, keeping, the shipped store).
