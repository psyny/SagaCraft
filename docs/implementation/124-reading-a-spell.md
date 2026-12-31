# 124 - Reading a spell: its facts and its sigil

Status: Done
Requirements: RUL-89, DSP-62, SAGA-30
Depends on: 121 (packs), 122 (the sigil player), 123 (authored sigil vectors)

## Goal

Where a player reads a spell in a Saga (choosing spells while building a character, the character's features), they
got its text and nothing else: not its range, its duration or its components, and never its sigil, which was only
seen in the Spellbook tool and when the spell was cast. A spell is now read whole, with its sigil beside it.

## Design

### A category says what is shown of its archetypes' data (RUL-89)

An archetype may carry its own `data` (plan 121: a spell's level, school, range...). An archetype **category** now
says what of it is shown with the archetype's rules:

```json
{"key": "dnd_spell", "name": "Spell", "book": true, "sigil": "sigil",
 "facts": [{"key": "casting_time", "name": "Casting time"}, {"key": "range", "name": "Range"},
           {"key": "components", "name": "Components"}, {"key": "duration", "name": "Duration"},
           {"key": "book", "name": "Book"}]}
```

- `facts`: up to 8 `data` keys, each with the name it is shown under. Text and numbers are shown, lists joined;
  what an archetype doesn't have is left out.
- `sigil`: the `data` key holding what a sigil is drawn from.

Nothing in code names a spell's fields: the D&D spells pack declares them (`backend/scripts/build_spell_pack.py`),
and any template's category may do the same (`domain/archetypes.parse` cleans them).

### Shown with the rules (DSP-62)

`ArchetypeDetails` (`frontend/src/saga/build/BuildTab.tsx`), which draws an archetype's rules wherever they are read,
shows above the text: the sigil, the facts, and a line saying what the sigil is drawn from (its essences and intents,
reach and flow).

The sigil is `SigilView` (`frontend/src/spellbook/SigilView.tsx`): the sigil player in a frame, started and told the
spell; the sigil is drawn in once and stays. The player's version comes from `GET /api/spellbooks/versions` (no
sign-in, as the player itself: SAGA-30), asked once per visit.

### Searching by what a spell is

Plan 123's tags (`fire`, `protection`, `reach_touch`...) are searched by the build's "Search by name or tag".

## Tools

None new.

## Checks

- `tests/test_spellbook.py::test_a_spell_is_read_with_its_facts_and_sigil`: the pack's category and tags, a
  category's facts cleaned, a Saga's played ruleset carrying them, the versions route.
- `frontend/src/spellbook/SigilView.test.tsx`: what draws a sigil read from an archetype, the player started and
  told the spell, facts and sigil shown as the category says.
- Seen in the app: a wizard's Spells step searched for "fire", a spell opened: sigil, facts, text.
