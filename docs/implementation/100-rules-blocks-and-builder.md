# 100 - Building characters: archetype rules and the builder

Status: Done
Requirements: RUL-53 to RUL-62, RUL-66
Depends on: 33 (archetypes), 99

## Goal

A template can describe a whole character of its system: what each archetype says, needs, adds, brings and lets
choose, and what every character chooses when it's made. A character is built choice by choice in its editor; the app
says what's left to choose and what isn't allowed, and works out its numbers.

## Out of scope

- Code in templates: rules are made of the blocks below. A rule they can't say is its archetype's text, and the DM
  gives or changes things by hand.
- Art for classes and the like in templates (files stay small).
- Equipment as choices, spell preparation, multiclass rules of their own.

## UX

The player or the DM, during prep and at a level-up. The editor's **Build** tab: the steps on the left (each choice
with how it stands: to choose, not allowed, done), the choice picked on the right (its options with their text,
requirements and cost; the ones not allowed say why). A change is checked by the server at once and shows what
numbers change. Levelling up is raising the class's level: the new choices appear as steps. The DM may save a
character that breaks rules (the table decides); a player may not. **By hand** gives an archetype outside any choice.
The sheet's ☰ and the editor's Features tab list what the character can do, by archetype and level.

## Design

### An archetype's rules (`domain/build.py`, pure)

| Field | What it is |
|-------|------------|
| `text`, `tags`, `cost`, `activation` | Its rules text (Markdown), tags choices can ask for, points a level costs, how it's used ("Bonus Action": a label) |
| `features` | `{level, name, text, activation}`: what it gives by level, in words |
| `requires` | `{kind: has (key, level) / any (keys) / value (variable, at_least), from_level}` |
| `bonuses` | `{variable, amount: number or {"formula"}, from_level}`: added to a number, or to a counter's maximum; a formula reads the character's numbers and `level` |
| `grants` | `{level, key, at}`: another archetype that comes with it |
| `slots` | Choices: `{key, name, text, level, mode: count / points, amount, by_level, from: {categories, tags, keys}, stack, upgrade, max_each, optional}` |

A category may be `hidden`: its archetypes are off the sheet's archetype list (skills, score increases).

### Creation

The template's `creation`: `{players, slots, scores: {variables, base, methods}}`. `slots` are the choices every
character makes; `scores.methods` are an array to place, points to spend or typed in; `base` is what the variables
hold before (a generated score takes its place); `players`: players build their own.

### A character's build

`resources.build`: `{picks: {"<owner>:<slot>": [{key, level}]}, scores: {method, values}, manual, baked}` ("*": the
creation's choices). `evaluate` works it out: the archetypes it gives (stored as before in `resources.archetypes`),
its open choices with every option and why one is blocked, and its issues, each an **error** or a **todo**. In a
choice that counts picks, a pick counts once whatever its level; in one that spends points, each level costs.
Bonuses are **baked** into the stored values, so values stay editable and conditions, actions and displays read plain
numbers. The build keeps what it added (`baked`); working it out again takes that off (`unbake`), applies the
archetypes' levels, adds the bonuses whole (`bake`) and moves each counter's current value as much as its maximum
moved (`settle`). A character that has archetypes and no build (from before) has them as its build's by-hand ones.

### API and frontend

- `POST /resources/{id}/build` and `POST /resources/build/check`: a build worked out, nothing saved.
- `build` on creating and updating a resource; a player's is refused on errors and unless `creation.players`.
- Template commands: `archetype.update` (the fields above), `archetype_category.update` (`hidden`), `creation.set`.
- `saga/build/`: `BuildTab.tsx`, `FeaturesPanel.tsx`, `RuleText.tsx`, `build.ts`; `saga/template/BuildEditors.tsx`
  (an archetype's Rules tab, the Creation tab).

## Steps

- [x] `domain/build.py`, the ruleset's parsing, `resources.build` (migration `c7a4e9d1b352`).
- [x] Checking and baking in `services/resources.py`; the routes.
- [x] The Build tab, features, the template editors.
- [x] Tests: `tests/test_build.py`, `build.test.ts`.

## Tests

Requirements, counts and points, grants, upgrades and stacks, scores by each method, bonuses baked and taken back,
a player refused on an error and the DM not, by-level choices at a level-up.

## Changes from plan

- A choice names several categories (`from.categories`): the book's gift points buy gifts, spells and Dominion ranks.
- `scores.base` was added: without it a generated 15 landed on the variable's default 10.
- Baking became "take off, then add whole" (plan 103): adding only the difference lost or doubled bonuses when an
  archetype's level set the same variable, or when the archetype left and returned.
