# 75 - Undo: the Stage's and the map editor's

Status: Done (2026-11-29)
Requirements: STG-44..STG-53, LOC-159..LOC-161
Depends on: the Stage core (03), the Set contract, map commands (45), actions (30, 34)

From the draft `docs/drafts/undo.md` (deleted once built).

## Goal

The UX directive asks for undo instead of confirmations. The DM can take back any change made on a Stage (by anyone)
and any map edit, without losing what happened since.

## Design

- **Stacks, kept on the server**: per Stage, **Play** and **Build** (the last 50 steps each); per map, one (the last
  100). The DM's (Saga admins); players and viewers have none.
- **A step** is one command that changes things, with a label saying who did what ("Ana ran Second Wind on Thorin",
  "Goblin 2: HP 12 → 5", "Revealed 14 tiles · Crypt"). A new step clears Redo.
- **Which commands**: every change made from a Stage goes in its stack (the browser says which Stage, and Play or
  Build, with each request: `X-SagaCraft-Stage`): Set commands its type names as steps, players' acts (token moves),
  Sets added, moved, resized, deleted, their settings and eye, actors placed and removed, values on cards and sheets,
  counters, items used, actions run, the map's tokens and fog changed from the Set. Map edits (the editor's tools,
  the Set's map tools other than tokens and fog) go in the map's stack. Not steps: views, grab attention, pings, the
  highlight, the active tab or location, live, pause, dice.
- **How it's recorded** (generic: the Stage core and Set types don't write any undo code): while a step runs, every
  row it touches (Stages, Sets, actors, resources, character groups, maps) is kept as it was before and as it is
  after; the step keeps the rows that changed. Set types only say which of their commands are steps and their labels
  (`SetType.step_label`, `act_step_label`).
- **What undo puts back** (`domain/undo.py`, the draft's three rules): **numbers and counters** by the opposite of
  what actually changed, from what's there now (a counter's current within its min and max); **things added or
  removed** (rows, things with an id in a list: tokens, pieces, tabs, applied conditions) removed whatever happened
  since, or brought back as they were (unless one with the same id is there now); **everything else** put back only
  where it's still as the step left it, tile by tile for the fog and the painting, element by element for walls.
  What changed since is kept and named in the notice. Redo is the same, the other way.
- **Deleted things** are kept in the step (the rows as they were); an actor's temporary upload isn't deleted until
  its step leaves the stack. Steps also leave after the undo history's days (plan 95: 30 by default, set in System →
  Storage).
- **The DM's controls**: ↶ ↷ in the Set bar (with the Stage's own controls: Play's stack in Play, Build's in Build),
  Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (and Ctrl+Y); the tooltip names the step; a notice says what was undone (and kept),
  with Redo. The map editor has its own ↶ ↷ and shortcuts. Action notices and results carry their step: their
  **Undo** undoes that step, even with others after it.

## Steps

1. The merge rules (pure, tested); the steps' table (migration); recording (session events), undo, redo, trimming.
2. The routes: the Stage context, steps on every route listed, undo and redo routes, the stacks in the DM's Stage
   view; labels; temporary uploads kept.
3. The frontend: the Stage context header, ↶ ↷ and shortcuts, notices, the map editor's, action notices' Undo.
4. Tests, the running app, docs.

## What was built

- `domain/undo.py` (pure, tested): `take_back` (the rules: values, counters, things by id, per-tile strings, run-length
  channels, edge sets, the leaf rule; what was kept), `take_back_row`, `redo`, `rules_for` (which columns hold values:
  resources' and groups' attributes, instances' values, applied conditions; maps' fog, painting and walls).
- `services/undo.py`: `recording` (session events: rows snapshotted when they load and when the step starts, their
  after-state on each flush; the changed rows saved as a step, Redo cleared, the stack trimmed, temporary uploads of
  dropped steps deleted when nothing keeps them), `undo` and `redo` (a given step or the stack's last), `stack_view`,
  `affected` (what to push), labels (`describe`: "Thorin: HP 10 → 4", the template's names).
- `models.UndoStep` (migration `c3d9a1f7b582`). `api/deps.stage_context` (the header; players: the live Stage, Play)
  and `stage_step`. Steps on the routes: Set commands and acts (as their types name them), Sets added, changed,
  deleted, layers, the Stage's layout and controls, actors added and removed, card counters and values, resources'
  values, counters, items used, actions (their result and notices carry the step), groups' values, map commands
  (tokens and fog from a Stage: its Play stack; the rest and the editor's: the map's; not the ambience). Undo and
  redo routes for Stages and maps; the stacks in the DM's Stage view and in the map's.
- Frontend: `setStageContext` (the client sends the header), the Stage surface sets it; `UndoControl` (↶ ↷, shortcuts,
  the notice with Redo) in the Set bar; Undo on action notices and the DM's action results; the map editor's ↶ ↷ and
  shortcuts (its commands carry `scope: "map"`).

## Checked

- Tests: `test_undo_rules.py` (the draft's examples), `test_undo.py` (values by their change, a player's move undone by
  the DM, the map editor's stack tile by tile, Build with redo and Redo cleared, an action undone by its own step with
  another after it, a removed card back with its id); the whole backend suite; frontend tests and build.
- In the running app: Thorin's HP changed from a Stage; the Set bar's ↶ named it ("Undo: Thorin: hp 10 → 4", since
  named by the template: "HP"); Undo put it back, its notice offered Redo. The Saga's data and steps were cleaned
  afterwards.

## Changes from the draft

- **Recording is generic** (rows before and after), so Set types only name their steps and labels; "what undoes
  each" is the engine's.
- **The Stage a change comes from** is the browser's header: a sheet or an action is a Stage step only when made from a
  Stage (from the Characters page it isn't).
- **Kept things are named** simply (a token, a character's value, the fog), not by every detail.
- **The map Set's other map tools** (paths, regions, labels, links, costs from the Set's tool row) are map edits: the
  map's stack.
- **Numbered 75**: plans 69 to 74 were the map painter's, built alongside.

## Not checked

- Ctrl/Cmd+Z in the app (the buttons were); the map editor's buttons in the app (its stack is tested); several DMs at
  once; very long stacks' size on big maps (each step keeps the whole map row before and after).
