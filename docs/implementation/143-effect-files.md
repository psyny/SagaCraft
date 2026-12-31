# 143: Effect files (export and import one effect)

Status: **built** (2026-12-31).

Covers: EFX-23.

## What

One effect travels between Sagas as a small file, without a whole Saga template:

- **Export**, on an open effect (beside Duplicate): EFX → Environments, EFX → Map weather (world and local), EFX →
  Action effects, and Locations → Fog presets (the selected preset).
- **Import…**, on each of those lists (beside ＋ New and From an example): picks a file and makes a new effect from
  it, opened or selected at once.

A file says what it is (an environment, a world or local map weather, an action effect, a fog preset); a list
takes only its own kind and says so otherwise ("This file is a fog preset, not an action effect"). Importing never
replaces anything: it adds one more, under the file's name.

What stays in the Saga: an environment's uploaded pictures (the setting comes empty), and what an action effect
plays for (the template's keys are the Saga's own: attach it again where it lands).

## Design

- No new routes. The browser makes the file from what the page holds (`frontend/src/saga/efx/effectFile.ts`:
  `effectFile`, `withoutPictures`, `parseEffectFile`, `download`) and imports through each list's ordinary "new"
  request with the file's data, so the server checks an imported effect like anything typed in (limits, settings,
  pictures that are not the Saga's refused).
- The file: `{"sagacraft": "effect", "version": 1, "type": "environment" | "action_effect" | "fog_preset", "kind"?,
  "name", "data"}`; `data` is the layers (`far`, `near`, `fore`), the effect (`seconds`, `level`, `layers`) or the
  fog's look. Named `<name>.<type>.json`.
- `saga/efx/EffectImport.tsx`: the Import… button (a hidden file input), shared by the four lists.

## Tests

`saga/efx/effectFile.test.ts` (types and kinds, pictures left out), `saga/efx/ActionEffects.test.tsx` (import, a
wrong file refused), `tests/test_efx.py` and `tests/test_action_effects.py` (a new one sent whole).
