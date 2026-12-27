# 99 - Template parts

Status: Done
Requirements: TPL-9, TPL-10, TPL-11, TPL-28, TPL-29, TPL-30, TPL-31
Depends on: 41 (templates carry what a Saga set up), 76 (conditions)

## Goal

A Saga template is four parts, and a file can carry any of them: **rules** (what things are), **game** (what happens
in play and who may), **display** (how things look) and **starting content** (what a new Saga starts with). Importing
a file, the DM says what each part does: skipped, added to what the Saga has, or taking its place.

## Out of scope

- Templates that hold only one archetype or one action (a part is the smallest piece).
- A library of templates on the server: files go from hand to hand.

## UX

The DM, during prep. Export: one window, the four parts ticked, Download. Import: pick the file; one window says what
each part holds in numbers ("77 variables, 1 type, 408 archetypes") with Skip / Add / Replace beside it, already set to
what suits most (rules and game replace, display and starting content add). A choice that wouldn't work says why before
anything changes (an action that needs a variable the Saga wouldn't have); Import is off meanwhile. No confirmation
dialog. The Template page's tabs are grouped under Rules, Game and Starting; the display part is Characters' and
Items' Display templates.

## Design

- **A Saga keeps its template as one flat document** (`sagas.template`), as before: nothing in the app reads parts.
- **A file** (format version 3) holds the parts apart:
  `{"format", "format_version": 3, "key", "name", "version", "description", "parts": {"rules", "game", "display", "starting"}}`.
  Flat files (versions 1 and 2) are still read.
- `domain/template_parts.py` (pure): `split` (flat → file), `flat` (a file of any version → flat), `only` (some
  parts), `merge` (a file's parts into a Saga's, by mode), `summary` (a part's numbers), `clean_modes`.
- What each part holds:

  | Part | Keys of the flat document |
  |------|---------------------------|
  | rules | `kinds` (variables and types, without who sees and edits), `group_attributes`, `archetype_categories`, `archetypes`, `creation`, `rounding` |
  | game | `actions`, `conditions`, `movement`, and `access`: who sees and edits each variable |
  | display | `display_templates` |
  | starting | `starting`, `maps`, `fog_presets`, `environments`, `stages` |

- **Modes**: *skip* leaves the Saga's; *add* keeps what the Saga has and takes what it lacks (by key; display and
  starting content by name); *replace* puts the file's in its place. The merged document is checked whole, as any
  template change is: the import is refused with the reason when it wouldn't parse, or when it lacks a type in use.
- API: `GET /template/export?parts=rules,game`; `POST /template/import/preview` and `POST /template/import`, both
  `{"file", "modes"}`. A new Saga from a file takes all its parts.
- The built-in templates (`rulesets/*.json`) are files in parts.
- Frontend: `saga/template/TemplateFileWindows.tsx` (`ImportWindow`, `ExportWindow`); the Template page's tab groups.

## Steps

- [x] `domain/template_parts.py`, with the export, preview and import in `services/saga_templates.py`.
- [x] DnD Lite as a file in parts.
- [x] The import and export windows; tab groups.
- [x] Tests: `tests/test_template_parts.py`, `TemplateFileWindows.test.tsx`.

## Tests

Splitting and joining give the same document; each mode on each part; a preview's numbers and problem; a file with
only some parts; flat files still import; the windows' choices reach the server.

## Changes from plan

- Who sees and edits a variable went to the game part (`access`), not the rules: the same rules can be played with
  other table habits (a DM who hides HP).
