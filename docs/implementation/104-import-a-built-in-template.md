# 104 - Import a built-in template

Status: Done
Requirements: TPL-33
Depends on: 99

## Goal

A Saga's DM takes parts of a built-in template (DnD Lite, DnD Twinterview Lite) into the Saga's own: to switch
system, to add another template's archetypes and actions, or to bring the Saga up to its built-in's newer version.

## UX

Template page, beside Import: **Import a built-in…**, a dropdown of the built-in templates with their versions.
Picking one opens the import window (plan 99) as a picked file does: what each part holds, Skip / Add / Replace per
part, why a choice wouldn't work. One pick, then Import.

## Design

- `GET /template/builtins` (the DM): key, name, version, description.
- `POST /template/import/preview` and `POST /template/import` take `{"builtin": key, "modes"}` in place of
  `{"file", "modes"}` (`services/saga_templates.source_of`). Everything after is the file import: the same merge,
  checks and refusals (a type or an archetype the Saga's characters use must stay).
- Frontend: `ImportWindow` takes a source (a file or a built-in's key).

## Steps

- [x] The routes and `source_of`.
- [x] The dropdown; the window's source.
- [x] Tests: `tests/test_template_parts.py`, `TemplateFileWindows.test.tsx`.

## Changes from plan

None.
