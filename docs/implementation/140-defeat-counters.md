# 140 - Which counter means defeat

Status: Done
Requirements: RUL-94
Depends on: 76 (defeated creatures and turns), 40 (counters)

## Goal

From the owner (2026-12-31): a creature is shown defeated (a skull on its card, its turn skipped) when its Hit
Points reach 0, and not when another counter does: a wizard out of spell slots is not defeated.

## Design

A character counter of the template may say `defeat: true`: at 0, the creature is defeated. It is edited with the
variable (Template → character variables, "At 0, the creature is defeated"). The built-in templates mark Hit Points.

`set_types/actors_scene.py`: `defeat_counters(type_def)` gives the marked counters, or the type's first counter when
none is marked (a Saga whose template has no mark keeps its skull on Hit Points); `is_defeated` reads only those.
Everything that asks whether a creature is defeated (the card, the turn controls, conditions) goes through it.

## Steps

1. `domain/ruleset.py` (`AttributeDef.defeat`, counters only), `domain/saga_template.py` (the edit).
2. `set_types/actors_scene.py` (`defeat_counters`, `is_defeated`).
3. The Template page's checkbox; `rulesets/dnd_lite.json` marks `hp`; the generated templates rebuilt.
4. Test: `tests/test_encounters.py` (a counter at 0 that is not marked leaves the creature standing).
