# 131 - Spells that draw alike

Status: Done
Requirements: TPL-55
Depends on: 123 (authored sigil vectors), 127 (doubts)

## Goal

A sigil shows what its spell is: the school and level give the frame, the vector gives the symbols drawn, the reach
and the flow. Two different spells whose vectors draw the same are told apart only by chance (the random factors),
so a player can't learn to read one from the other. Some spells are the same kind of thing and should draw alike;
others only look alike because a second nature was recorded as a trace, or left out. A check finds the groups, and
the author decides.

## Design

`spellbook/lib/alike.py` (pure):

- `drawing(spell, entry)`: the school, the level, the essences and intents drawn (`authored.top`), the reach and the
  flow.
- `groups(spells, vectors)`: every drawing shared by spells of two names or more. Editions of one spell (the same
  name) are one spell.
- `open_groups` leaves out the groups whose every entry lists `alike` in `kept`; `keep` marks the open ones.

The round, like the doubts':

1. `spell_vectors.py alike` (`make spells-alike`) prints the open groups and writes `authored/work/alike.json`: each
   group with its spells' texts and entries.
2. The author reads them (`PROMPT.md`, "Alike") and answers the entries to change in `work/answer_alike.json`;
   `apply` keeps them. Only what the spell's own words give tells it apart: no difference is invented.
3. `doubts` again (a new answer has no `kept`), then `alike --keep` marks the groups left as looked at.

A kept group comes back when a spell nobody looked at draws like it.

The first run found 28 groups (61 spells). Nine spells were authored apart, in every edition of them: Ceremony
(Transformation drawn), Contingency (Creation), Comprehend Languages (Sound), Arcane Eye (Creation), Legend Lore
(Time), Compelled Duel (Movement), Geas (Burst), Darkvision (Shadow), Awaken (Life, Influence). The 21 groups left
are spells of the same kind (Magic Missile and Jim's Magic Missile, Jump and Longstrider, Teleport and Plane Shift)
and were kept. A test holds the store to it: no shipped group is left open.

## Steps

1. `lib/alike.py`; `spell_vectors.py alike [--keep]`; `make spells-alike` in both make files.
2. `PROMPT.md`: the "Alike" section and the round trip.
3. The store answered and kept; catalogue and pack rebuilt.
4. Tests: `tests/test_spell_vectors.py` (the groups, keeping, the shipped store).
