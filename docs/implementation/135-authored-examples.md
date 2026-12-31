# 135 - Authored examples, and a better estimate

Status: Done
Requirements: TPL-56 (and TPL-51, improved)
Depends on: 123 (authored sigil vectors)

## Goal

Two things make the next spell's vector as good as the 932 already authored: an author who has seen how the others
were judged, and, where no author comes, an estimate that agrees with them more often.

## Design

### Examples for the next author

`spellbook/lib/examples.py` renders `authored/EXAMPLES.md` from the store: under every essence, intent, reach and
flow, up to four spells that have it first (the simplest readings first: few symbols listed, low levels; one per
spell name), each with its whole answer and note, and how many spells have it; then the spells of two natures (a
second symbol at 7 or more). `spell_vectors.py build` writes it, so it follows the store. `PROMPT.md` has the author
read it before the first spell. A test holds the shipped file to the store.

### The estimate (`lib/learned.py`)

Measured by leaving each authored spell (and its other editions) out and estimating it from the rest:

| | before | now |
|---|---|---|
| first essence | 64.6 % | 71.9 % |
| first essence is one the author's sigil draws | 72.4 % | 80.3 % |
| first intent | 74.7 % | 80.8 % |
| first intent is one the author's sigil draws | 83.4 % | 91.7 % |
| reach | 88.4 % | 88.4 % |
| flow | 81.5 % | 81.5 % |

What changed:

- More neighbours vote for the essences and the intents (50, each by its likeness), and the spells of a symbol as a
  whole count more; the flow is still voted by the 20 nearest.
- **Cues**: the words the authoring conventions tie to a symbol count for it (`CUES`: "teleport", "plane" for Space;
  "regains hit points" for Life; "teleport", "speed", "push" for Movement...). They are the conventions' own words,
  not fitted to the store.
- **Burst without dice**: most spells name damage (a ward resists it); only one that rolls it deals it. Burst's
  votes count a quarter for a text with no damage dice. This alone took the first intent from 74.7 to 79 %.

Tried and left out: counting a symbol's votes against how common it is (no gain), a naive Bayes reading of the words
(no better than the neighbours).

## Steps

1. `lib/examples.py`, written by `build`; `PROMPT.md` points to it; a test on the shipped file.
2. `lib/learned.py`: the settings, the cues, Burst without dice; the measure's thresholds in the tests raised.
