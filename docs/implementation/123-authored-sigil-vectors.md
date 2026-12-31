# 123 - Authored sigil vectors

Status: Done
Requirements: TPL-48, TPL-49, TPL-50, TPL-51, TPL-52
Depends on: 121 (the D&D spells pack), 122 (the spellbook in the app)

## Goal

A spell's sigil is drawn from what the spell **is**: what it is made of (its essences), what it is for (its
intents), how far it acts (its reach) and how it spreads (its flow). Those were guessed by a small embedding model
from the words of the spell's text, and guessed poorly: a third of the spells came out as "Magic", half as "Burst",
and the vectors were nearly flat.

From now on they are **authored**: the most capable AI at hand reads each spell and says what it is. The app keeps
those answers, knows when one is out of date, and prepares the work for the AI when something needs authoring
again. A spell nobody authored a vector for is **estimated** from the authored ones; the embedding model stays as
the last fallback.

## Design

### What is authored, and what is worked out (TPL-48)

For each spell the author gives only the judgment:

| Field | Meaning | Values |
|-------|---------|--------|
| `essence` | how much of each essence the spell is made of | weights 1-10 for the essences that apply (the strongest is 10) |
| `intent` | what the spell is for | weights 1-10 for the intents that apply (the strongest is 10) |
| `reach` | how far it acts | touch, close, medium, far, unlimited |
| `flow` | how its effect spreads | point, projectile, line, cone, burst, wall, aura, chain |
| `note` | one line: why | text |

Everything else of a spell's `sigil_params` is worked out from those by code, the same for every spell
(`spellbook/lib/authored.py`, `derive`):

- **The vectors** over every symbol: each authored weight plus a small floor (0.25) under the symbols left out,
  summing to 1.
- **The symbols drawn** (`essence_top`, `intent_top`): the strongest, then those weighing at least half of it; at
  most 3 essences and 2 intents. The first fills the essence (or intent) places of the sigil, the others go to the
  large ornament places.
- **The noises** (how irregular the sigil's lines are): the school's base moved by the vectors, with the model's
  factors, scaled to three tenths (an authored vector is far more decided than the model's).
- **Statistics, random factors and colours**: the functions the model's vectors went through.

The settings (floor, shares, maxima, noise gain) can be changed in `database/spells/process_params.json` under
`"authored"`.

### The store, and knowing what is out of date (TPL-49)

`spellbook/database/spells/authored/vectors.json` keeps one entry per spell id, one spell a line. With each entry:
the **fingerprint** of the spell text it was made from (name, level, school, casting time, range, components,
duration, ritual, description; markup and spacing don't count), the fingerprint of the symbol definitions it was
made against, which AI authored it and when.

`backend/scripts/spell_vectors.py` (`make spells-check`, `spells-apply`, `spells-build`):

| Command | Does |
|---------|------|
| `check` | Reads the spell data again and compares it with the store: spells with no vector, spells whose text changed, vectors made against other symbol definitions, vectors whose spell is gone. Writes what needs authoring as work files (`authored/work/batch_NN.json`: the spells' text and the symbols to choose from). `--all` asks for every spell again. |
| `apply` | Checks the AI's answers (`work/answer_NN.json`) and keeps them: all of them or none. Unknown symbols, weights out of range, a spell answered twice or not in the catalogue are refused, each named. |
| `build` | Rebuilds the catalogue (`processed/spells.json`) and the spells pack (`packs/dnd_spells.json`). |
| `review` | Every vector on one line (`work/review.json`), for an AI to look over the whole for spells of one kind answered differently; it answers only what it corrects. |
| `show NAME` | A spell's entry, its estimate and what is drawn from it. |
| `measure` | How well the estimate does against the authored vectors. |

The work files are not kept in the repository.

### The instructions for the AI (TPL-50)

`spellbook/database/spells/authored/PROMPT.md` is what the authoring AI is given, whichever AI it is: the files,
the answer format, how to choose essences (what the spell is made of in play, the damage types, "Magic" only for
magic itself), intents (healing is Protection with Life), reach and flow, and the weights' meaning (half the
strongest or more is drawn), the conventions for the hard cases (spells whose element the caster picks, summons,
walls, pure wards...) and how to review the whole. A round is: `check`, have the AI answer each work file following the prompt, `apply`
(naming the AI), `build`.

### A spell nobody authored: the estimate (TPL-51)

`lib/learned.py` estimates the answer an author would give, from the authored spells themselves, with nothing to
install:

- **essence and intent**: the 20 authored spells whose text is most like the new one's (words and pairs of words;
  the name, the school and the damage types count more) vote with their weights, each by its likeness; the spells
  of each symbol as a whole add to it; a damage type named in the text counts for its essence;
- **reach**: read from the range line, and for a spell cast on oneself from the areas and distances it names;
- **flow**: the neighbours' vote, with the shape the text names counting for its own.

`spell_vectors.py measure` says how well it does, each authored spell estimated without itself and its other
editions. On the 932 spells: first essence 64 % (72 % one the author's sigil draws), first intent 73 % (83 %), reach
89 %, flow 83 %. The embedding model agreed on 50 %, 60 %, 83 % and 79 %. The more spells are authored, the better
the estimate.

### The catalogue build

`lib/catalog.py` fills each spell's sigil parameters, and says where they came from (`sigil_params.source`):

1. `authored`: its authored vector;
2. `estimated`: no vector, so the estimate from the authored spells;
3. `model`: nothing authored to compare with: the embedding model (`lib/sigil_params.py`, `SigilEmbedder`), where
   its environment is installed (it needs `sentence-transformers`, which the app's own environment doesn't have),
   else what the catalogue already had for the spell.

The estimate is what the spells users will make are to be drawn from; it and the embedding model are to be
improved.

### What a spell is, where spells are picked (TPL-52)

The spells pack tags each spell with what its sigil is drawn from: its essences and intents (`fire`, `protection`),
`reach_<reach>` and `flow_<flow>`. Wherever archetypes are searched by name or tag (building a character), "fire"
finds the fire spells and "reach_touch" the touch ones.

### Secondary symbols in frames with no large place

Abjuration and Divination frames have no large ornament place, where a spell's second essence or intent is drawn.
There they take three evenly spread medium places (`template/default/script.js`, `buildSigilPlacements`;
`composition_def.md` section 7).

## Tools

None new. `lib/sigil_params.py`'s vector maths is plain Python, so the catalogue builds in the app's environment.

## Steps

1. `lib/authored.py` (store, fingerprints, review, work files, answers, derive), `lib/catalog.py` (store first).
2. `backend/scripts/spell_vectors.py`, the make targets, `PROMPT.md`.
3. Every spell authored (932, by Claude Fable 5.2 on 2026-12-31), catalogue and pack rebuilt.
4. Tests: `tests/test_spell_vectors.py`.

## Checks

- `tests/test_spell_vectors.py`: fingerprints, answers refused and kept, what needs an author, an entry's sigil
  parameters, the catalogue taking authored vectors first and estimating the rest, the estimate's agreement with
  the authors, every shipped spell having a current vector.
- Seen: contact sheets of sigils (`backend/scripts/sigil_sheet.py`) before and after.
