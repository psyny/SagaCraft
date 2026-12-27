# 109 - Guidance while building

Status: Done
Requirements: RUL-72 to RUL-75, TPL-35
Depends on: 100, 105

## Goal

Whoever builds a character is helped to the kind of character they want: themes to pick from, options that fit
shown first with the reason, and a ready-made build one click away. All of it is template data anyone can write by
hand and export.

## UX

- The guided editor's **Theme** step: "I want to be…", cards (name, what it starts as, how hard it is, its pitch,
  its main tags), a search and a playstyle filter. The picked one shows its text, what its plan takes next and
  **★ Fill in from its plan**. No theme is fine; the theme can change any time.
- In every choice, with a theme: its plan's picks first ("★ Pack Alpha takes it: <why>"), then what shares its tags
  ("Fits Pack Alpha: Support, Howl"), then the rest. Scores: **★ Use Pack Alpha's scores**.
- **Template → Guidance** (the DM): themes (name, pitch, text, how hard, the tags it likes with a weight of 1 to 3,
  its plan: archetypes in order, each to a level and with a why; the scores it suggests) and the words for tags.
  Archetypes get their tags in their Rules.

## Design

- `guidance` in the template's rules part: `{"tags": [{key, name, text}], "themes": [{key, name, pitch, text,
  difficulty, tags: {tag: weight}, plan: [{key, level, note}], scores: {variable: value}, picture}]}`
  (`domain/guidance.py`, checked with the template; command `guidance.set`). Importing with Add brings the themes
  and tag words the Saga lacks. A deleted archetype leaves the plans.
- An archetype fits a theme by the tags they share (its rules' `tags`). The frontend reads fit and order
  (`saga/build/guidance.ts`); nothing in guidance decides what's allowed.
- **Fill** (`fill: <theme>` on the build check routes): `domain/guidance.take_plan` takes the plan's picks one at a
  time, a level at a time, each kept only if nothing more is wrong with the build than before; what was chosen
  stays; the choices that make the level stop at the level the token opened; scores become the theme's when there
  are none. The result comes back unsaved, like any check.
- A character keeps its theme (`build.theme`).
- DnD Twinterview Lite's guidance is generated (`backend/scripts/twinterview_guidance.py`) from the owner's files in
  `backend/scripts/twinterview_guidance_data/`: 31 themes, each with a plan to level 11 and scores, and tags on the
  archetypes. What the template has no archetype for (general feats, the human lineage) is left out.

## Steps

- [x] The section, its checks, the command, the parts.
- [x] The Theme step, fit in choices, the scores button, Fill.
- [x] The Guidance tab.
- [x] The generator; every plan filled at levels 1, 5 and 11 in `tests/test_twinterview.py`; `tests/test_guidance.py`.

## Changes from plan

None.
