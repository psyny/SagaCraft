# 96 - Actors Scene: takes and notes

Status: Done (2026-12-10)
Requirements: SET-116..SET-120
Depends on: 05-groups-and-encounters (the scene, instances), 36 (tabs' card styles), 63 (toolbars), 75 (undo), 76 (conditions' moments)

From the user's request: a "+" shortcut for adding creatures, a notes bar only the DM sees, and **takes**: "controls
the stage of the scene. The notes, characters, are all controlled by the take. Layout and options are not. The idea
is so the DM can prepare many different takes to switch between them."

## Goal

The DM prepares several takes of one scene (the tavern, the ambush, the bandits' camp), each with its own creatures,
their reveals and order, and its own notes, and switches the players from one to the next in one click, without
rebuilding the scene's tabs and layouts. Notes the players never see sit beside the scene: a list of titles, a
click opens one.

## Out of scope

- Notes in Markdown, pictures or links in notes: plain text (line breaks kept). Documents (Lore) hold the long ones.
- Notes on a tab, or shared by every take: a take's notes are its own (a copy of a take copies them).
- Moving a creature from one take to another (remove and add, or copy the take).
- Per-take EFX or environments (EFX-9 stays later).

## What a take holds

| The scene's (every take) | Each take's |
|--------------------------|-------------|
| name, visibility, templates per character type | its creatures (the **cast**: characters and instances, with their own values) |
| the tabs: names, order, layouts and settings (card styles, sizes, spacing, margins, turn controls, **order by**) | per tab: which creatures players see there and their free positions |
| the active tab (what players see: the live take's, in that tab) | per tab: its custom order of its creatures, the turn, highlight and spotlight, conditions' moments waiting for review |
| the toolbars' places | its **notes** (title, text): the DM's only |

"Order by" (custom, or a value such as initiative) is the tab's setting, the same in every take (the user's call):
dragging a card makes it custom for every take; each take keeps its own custom order of its creatures.

- One take is **live**: players get its creatures (in the active tab, the shown ones). The others are the DM's.
- A new scene has one take, **Take 1**; scenes from before keep everything as their Take 1.
- A non-instanceable character is at most once per take (it can be in several takes); instances are numbered per take.
- Deleting a take removes its creatures; a scene keeps at least one take.
- **New take**: empty, or a **copy** of the take shown (its creatures, instances with their own values, where they're
  shown, their order, highlight, notes); a copy's turns start over.

## UX

The DM, at the table (Play) or preparing (Build), any device.

**The scene's main toolbar** (the Set bar's menu row, after the eye, ⚙ and fold and their divider), left to right:

1. **＋**: Add creatures (Play and Build), into the take shown.
2. **Notes** (an icon with the count): shows or hides the Notes toolbar on the Stage. Per person and per scene, kept in
   this browser (like folding a Set's controls): a view choice, not a Stage change (no undo step).
3. **The take dropdown**: the takes (the live one marked ●), and last "＋ New take…".
   - Play: picking a take makes it **live** (players follow), one click.
   - Build: picking one **prepares** it: the Stage shows it, players don't follow (like a tab being built); a note says
     "Preparing “Ambush”: players see “Tavern”". The side panel's Takes section makes it live.
   - "＋ New take…": a small popup: its name (default "Take N"), **Empty** or **Copy “Tavern”**. In Play the new take
     goes live (improvising: copy the take, add the bandits, reveal them); in Build it's the one prepared.
4. A divider, then the **tabs** as today (and in Build the "Building …" note). The old "＋ Add creatures" button after
   the tabs goes: the ＋ replaces it.

**The Notes toolbar** (a toolbar of the scene, placed like the others: Build's Controls; default outside, on the
right, down): the take's name and **＋**, then the notes' **titles**. A click on a title opens it in place (the whole
text, line breaks kept; one open at a time), with ✎ edit, ▲▼ and ✕. Editing: the title and a text box, Save
(Ctrl+Enter) or Cancel. No notes: "No notes for this take" and ＋. In Play and Build (the take shown), the DM only:
players never get notes, and never get the toolbar.

**Managing takes**: Build's side panel → **Takes** (as Tabs): prepare one (click), rename (✎ or double-click), ▲▼,
✕ (confirm: "its creatures go with it"), "＋ Take", "Make “X” live". Play's ⚙ menu: **Take** chips (players see),
next to the tab chips.

## Design

### Data (no migration: read through `normalize`)

`stage_sets.config` of an Actors Scene:

```
templates, active_tab, next_tab,
tabs: [{id, name, shape, flow, ..., turn_controls}]          # layout and settings only
take: <live take id>, next_take, next_note,
takes: [{id, name, notes: [{id, title, text}],
         tabs: {"<tab id>": {order, turn, highlight_actor_id, spotlight, moments, holding}}}]
```

`actor.config["take"]`: the take a creature is in (missing: take 1, as before plan 96; take ids are never reused,
so that stays true). A config without `takes` (before plan 96, or made by `default_config`/`initial_config`/templates)
becomes one take, **Take 1**, with the tabs' state; `normalize` is idempotent.

Inside the set type, a take's **scene** is the tabs merged with that take's state (`_scene`), so the turn, order,
review and layout code is unchanged; `_keep` splits it back (layout to the tabs, state to the take). A tab added
gets a fresh state in every take; a tab deleted leaves every take.

### Commands (`SetType.command`)

- Every scene command takes an optional `take_id` (default: the live take): tabs, cards, order, turns, review,
  highlight act on that take. `tab.switch` stays the scene's (shared active tab).
- `take.switch {take_id}`: makes it live (not an undo step, like `tab.switch`).
- `take.add {name, copy: bool, from: take_id, live: bool}`, `take.rename`, `take.move {take_id, to}`,
  `take.delete` (its creatures go: `CommandResult.delete_actor_ids`): undo steps.
- `note.add {take_id, title, text}`, `note.update {note_id, title?, text?}`, `note.move {note_id, by}`,
  `note.delete {note_id}`: undo steps. Title up to 80 characters (empty: "Note"), text up to 5000; 50 notes per take,
  20 takes per scene.
- Adding creatures (`POST /sets/{id}/actors`) takes `take_id` (`ActorsIn.take_id`, passed to `place_actors`).

### Render (per viewer, `render`)

- Players: as today, from the live take only. No `take`, `takes` or notes.
- The DM: the live take's scene at the top level (as today: `active_tab`, `tab`, `tabs`, `cards`), plus `take` (live id)
  and `takes: [{id, name, notes, scene?}]`, where `scene` is a prepared take's own `{active_tab, tab, tabs, cards}`.
- `after_change`: a creature is visible to everyone only when it's in the live take and shown in the active tab.
- Other readers of the scene go through the live take: `locations.turn_characters` (SET-99's "on its turn"),
  `conditions.creatures_seen` (the DM's "On whom?" lists the live take's creatures).
- `forget_actor` and `copy_config` (Stage duplicate) cover every take.
- Saga templates keep the tabs' settings as before. Takes and notes are content:
  never in a template.

### Frontend (`stage/sets/actorsScene/`)

- `types.ts`: `SceneTake`, `SceneNote`; `sceneOf(content, takeId)` gives a take's content in today's shape, so the
  view, side panel, menus and trays keep working on "the content".
- `viewedTab.ts`: the take being prepared (Build), per scene; the Notes toolbar shown or not (`localStorage`).
- `commands.ts`: `sceneCommands(editor, setId, takeId)` adds `take_id`; take and note commands.
- `Takes.tsx`: the take dropdown and the New take popup; `Notes.tsx`: the Notes toolbar's list.
- `registry.ts`: a third toolbar, `notes` (anchor right, outside, vertical).
- The view, side panel (`Takes` section), Play menu (take chips) and Add creatures use the take shown.

## Steps

- [x] Plan, requirements (SET-116..SET-120)
- [x] Backend: takes in the config, commands, render, visibility, readers, add creatures' `take_id`
- [x] Backend tests (`tests/test_takes.py`)
- [x] Frontend: types and `sceneOf`, commands, toolbar items, take dropdown, Notes toolbar, side panel, Play menu
- [x] Frontend tests
- [x] Full suites, build, check in the running app
- [x] Docs: `concepts/stages.md`, glossary, roadmap, open questions

## Tests

- Old configs become Take 1 (state moved, idempotent); actors without a take are in take 1.
- Players get only the live take's creatures (and never notes, never `takes`); switching the take changes what they
  get and the creatures' visibility.
- Commands on a prepared take don't touch the live one; tabs added or deleted reach every take.
- New take empty and copied (instances' values, shown, order, notes; new actor ids remapped; turns reset); deleting a
  take removes its creatures; the last one can't go.
- Non-instanceable at most once per take; instance numbers per take.
- Notes: add, edit, move, delete, limits; admins only.
- Duplicate Stage remaps every take; templates export no take or note.
- Frontend: `sceneOf`; the toolbar's order (＋, notes, dropdown, tabs); the Notes list opens a note.

## Open points

None.

## Changes from plan

- **"Order by" is the tab's, not the take's** (the user, after the first build): the plan had it go with the take,
  since dragging makes the order custom; it's a setting like the layouts, the same in every take. Each take keeps its
  own custom order.

Details settled while building:

- Conditions keep a `cue_mark` on the tab while turns run: it goes with the take like the rest of a tab's state
  (everything in a tab that isn't layout is the take's, so a future state key follows on its own).
- `forget_actor` and a copied Stage also clear or remap a turn held on a creature (`holding`), which they didn't before.
- Play's ⚙ menu shows the Take chips once a scene has two takes; Add creatures names the take when there are several.
- Checked in the running app (a temporary Saga, deleted after): the menu row's order, the Notes toolbar opening a
  note, switching the live take, the New take popup, Build preparing a take while another is live.

