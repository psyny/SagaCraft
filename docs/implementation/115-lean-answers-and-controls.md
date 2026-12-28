# 115 - Lean answers, controls that show at once

Status: Done
Requirements: NFR-19, NFR-20, NFR-21, NFR-22, UX-16
Depends on: 31-performance-overhaul, 111-lean-traffic, 113-takes-layout-pause-desktops, 114-drags-scatter-float

## Goal

On the deployed app a change of take took over two seconds, and editing the template was slow. Find where the
time goes, and make every answer do only the work its screen needs:

1. An answer holds **only the part being looked at**: one take of an Actors Scene, one desktop of a Desktop Set.
2. An answer **reads the database few times**, whatever the number of creatures, groups or Sets.
3. **Template edits are fast**, the big templates included.
4. A change to a Stage nobody is shown **doesn't make everyone's live Stage again**.
5. **Controls show what the user set at once** (tick boxes, dropdowns, option rows, sliders), as drags do.

## Out of scope

- The live Stage sent to players: it already holds only the live take and the live desktop.
- An answer with only the Set that changed. A change still answers with its Stage.
- More than one API replica.

## What was found

Measured with the `Server-Timing` header (plan 111) and a recording of every request of the backend suite
(statements, time, size per route).

| Finding | Where |
|---------|-------|
| The DM's Stage held **every take's** scene and **every desktop's** content, rendered and sent on each change | `set_types/actors_scene.py`, `set_types/desktop.py` |
| One read **per creature** for its resource | `services/stages.render_stage` |
| The same rows (the Saga, the Stage, its Sets) read up to six times in one answer: the session forgot a row as soon as nothing held it | `db/session.py` |
| Display templates read three times, members of character groups once per group, the undo stacks four times | `services/displays.py`, `services/characters.py`, `services/undo.py` |
| FastAPI's own encoder took about a third of a big answer's time | `api/` |
| A template edit copied the whole document (420 KB and more) with `copy.deepcopy` many times and parsed the ruleset three times | `domain/saga_template.py`, `services/saga_templates.py` |
| A change to any Stage made the live Stage again for every connected member; a turn pushed twice | `services/realtime.py`, `api/stages.py` |
| Sliders and tick boxes went back to the old value until the answer came; two sliders sent a change on every tick | frontend |

## Design

### Only the shown part (NFR-19)

- The browser says what it shows in a request header, `X-SagaCraft-Shown`: `{"<set id>": {"take": id, "desk": id}}`
  (`api/client.ts` `setShown`, called where the DM picks a take or a desktop to prepare).
- The server keeps it for the request (`services/realtime.shown`), gives it to the render as `RenderContext.shown`,
  read with `ctx.shown_of(set_id, key)`. Only `services/stages.stage_view` (the DM's own Stage) uses it; pushes and
  players' views never do.
- An Actors Scene's `takes` list each take with its `count`; a take's `scene` comes only for the take named. The
  live take's content is the Set's own, as before. A Desktop's desks come with their `view` only for the desk named.
- When the browser shows a part it doesn't have (`sceneOf` and `deskShown` say `pending`), it reads the Stage once
  with the new header (`stage/shownPart.ts` `useShownPart`) and shows "Loading…" meanwhile.

### Few reads per answer (NFR-20)

- `render_stage` reads every actor's resource in one query.
- The session keeps the rows it read for the whole request (`db/session.py`: strong references in
  `session.info["kept"]`, not for stored files). After each flush, the lists a kept row had loaded are read again
  when next used, so a list never misses what the request just added.
- `memo(db, key, classes, make)`: a value worked out once per request, forgotten when a row of one of the named
  classes changes (flush, bulk change, rollback). Used for the default groups and a member's groups.
- `DisplayBook` reads the display templates once and the groups (with their members, one query) when first asked.
- `services/undo.stack_views` reads both stacks in one query.
- Big answers go out with `api/fast.fast_json` (the standard `json`, the FastAPI encoder only for what it can't
  write).
- `tests/test_stage_answer_cost.py`: the number of statements of a Stage's answer doesn't grow with its creatures.

### Template edits (NFR-21)

- `domain/clone.clone` (a JSON round trip, `deepcopy` when a value isn't JSON) replaces `copy.deepcopy` on template
  documents.
- A template command parses the ruleset once: the parsed ruleset of the saved document is kept
  (`services/resources.keep_ruleset`) and the answer is made from it.
- Formulas are parsed once per text (`domain/calculated._parsed`, an LRU cache); a ruleset's `to_dict()` is made
  once.
- The DM's own re-read of the ruleset after a template change waits for the edits to settle (800 ms), as players'
  does (4 s).

### Pushes only when the live Stage changed (NFR-22)

`hub.notify` with named Stages, none of them the live one, and no Saga change: admins get `stage_updated`, and no
live Stage is made or sent (one small read to know which Stage is live). A turn pushes once, for every Stage.

### Controls show at once (UX-16)

- `components/echo.ts` `useEcho(value)` gives the value to show and a setter: what the user set shows until the
  server's value says the same, or six seconds pass (the change was refused: the server's value shows again).
- `EchoCheck` and `EchoSelect` (`components/EchoControls.tsx`) are a tick box and a dropdown on it; `Segmented`
  uses it too. Server-backed tick boxes and dropdowns of the Stage, the Sets' inspectors and menus, and the map
  tools use them.
- `useEchoSlider(value, onSave)` for sliders: the thumb follows the hand, nothing is sent while it moves, one save
  when it is let go, and the value stays while it is saved. Used by the map tools' sliders and ranges, the fog
  presets, the Dice roller's speed and size, the Desktop's space between pieces and a Set's place on the screen.
  Sliders that preview into the Stage itself (a layout's sizes, a card's shadow, the grid) keep their own draft:
  their value is already the one shown.

## Measured (local, Docker Postgres or SQLite)

| Request | Before | After |
|---------|--------|-------|
| A scene command, 40 creatures in 3 takes | 80 ms | 43 ms with the one read and the encoder alone; less with one take |
| A scene command, small scene | 41 statements, 53 ms | 17 statements, 28 ms |
| A template command, DnD Twinterview Lite | 313 ms | 125 ms |
| The ruleset read | 86 to 222 ms | 45 ms |
| A push after a change to a Stage that isn't live | the live Stage made for every member | 2 statements |

On the deployed app each statement is a trip to the database, so fewer statements count more there than here.

## Steps

1. [x] Measure: statements and time per request, a profile of the slow ones.
2. [x] One read for the actors' resources; `fast_json`.
3. [x] Only the shown take and desktop, with the header and the browser's re-read.
4. [x] Rows kept for the request, `memo`, the lazy `DisplayBook`, one undo read.
5. [x] Template edits: `clone`, one parse, cached formulas.
6. [x] Pushes only when the live Stage changed.
7. [x] `useEcho`, `EchoCheck`, `EchoSelect`, `useEchoSlider`, applied.
8. [x] Tests, both suites, the build, a look in the running app.

## Changes from the plan

None.
