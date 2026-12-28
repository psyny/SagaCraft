# 113 - Order by group, a take's own layout, a frozen pause, building per type, a list of desktops

Status: Done
Requirements: SET-132, SET-133, SET-134, SET-135, SET-136, SET-137, STG-65, STG-66, STG-67, RUL-82, RUL-83, TPL-41
Depends on: 96-takes, 58-token-moves-pause-sheet-edits, 100-building-characters, 22-desktop-set

## Goal

Five things the DM asked for at the table:

1. Cards ordered **by group**: the character group's name, then the character's.
2. A take with **its own layout and order** for a tab.
3. A **paused game frozen** for the players: they see nothing the DM changes until the game is resumed.
4. A template says **which character types are built**: an NPC isn't built like a player's character.
5. A Desktop Set holds **a list of desktops**, each with its own pieces and arrangement.

Two changes of look came with them: the scene menu's layouts in a grid, and one mark for what's hidden from
players.

## Out of scope

- The pause freezes the live Stage only. Pages outside it (a character's page, lore) show values as they are.
- An NPC's own variables and sheet in DnD Twinterview Lite: its NPCs keep the template's shared variables.
- A take's own card size, card styles, spacing, margins and turn controls: those stay the tab's.
- Copying a desktop; moving a piece from one desktop to another.

## UX

- **Order** (the scene's ⚙ and the order tray): "By group, then by name" right under "My order". A creature in
  several groups goes under its first group by name among those with another creature of the take; one with no such
  group goes last. Cards aren't dragged while it's on (as with a value's order).
- **Use tab options** (a tick right under Layout, with more than one take; ticked as a take starts): unticked, the
  take shown has its own layout type and layout settings for the tab; ticked, it follows the tab's again.
- **Only in this take** (a tick under Order, with more than one take): ticked, the take shown keeps its own order;
  unticked, it follows the tab's again.
- **Pause**: nothing to do. The pause button's tooltip says players see the game as it was. Another Stage made live
  during a pause waits, paused, until the DM resumes.
- **Template → Creation → "Who is built this way"**: one chip per character type. A type left out has no Build tab:
  its values are typed and its archetypes given by hand.
- **Desktop**: a dropdown first in its main toolbar (● marks the players'), ending in "＋ New desktop". In Play picking
  one switches the players to it; in Build it prepares it, and "Show to players" switches them. Its settings list the
  desktops: show (○ / ●), rename in place, ▲▼, ✕.

- **Layouts in a grid**: the scene's ⚙ shows the seven layouts four to a row, the label above, so the menu fits the
  screen.
- **Hidden from players**: what players don't see and the DM does is drawn whole, never faded (the DM still works on
  it), with a 5 px dashed yellow outline and a "Hidden" tag in the same dashed yellow: a hidden card, a hidden or
  put-away Set, a hidden desk piece; smaller, a hidden condition, a card value players don't get, a hidden creature's
  row in the settings. The colour is `--hidden-line` (`styles.css`): use it for anything new that is hidden from
  players. Hidden things on maps (links, tokens' conditions) keep their own look.

## Design

### Order by group (`set_types/actors_scene.py`)

`order_by` takes `@group` (`BY_GROUP`) besides `custom` and a sortable value's key. `ordered()` reads the character
groups of the render context (`ctx.displays.groups`): a card's group is its first by name among those that hold
another card of the same cast. Sort key: no group last, group name, character name (case ignored).

### A take's own layout and order

A take's state for a tab may hold `own`: the tab's layout (`OWN_LAYOUT`: its type and every layout setting, all
together) and its `order_by`. `_scene` puts those over the tab's and keeps the tab's aside (`_base`); `_keep`
writes the tab's back to the scene and the take's to the take. Command `tab.own {tab_id, key, own}` (an undo step;
key `layout` or `order_by`): own true copies the values in effect, false returns to the tab's. `tab.set`,
`order.set` and `order.move` change whichever is in effect. The DM's tab carries `own` (`layout`, `order_by`).

### A frozen pause (`services/stages.py`, table `live_freezes`)

When the live Stage is paused, `freeze` stores the live Stage as each player, viewer and the live link's guest sees
it (`LiveFreeze`: `saga_id`, `member_id` or none for the guest, `view`). While it's paused, `live_view`, `live_views`
and `live_link.guest_view` give them that view, so reloads and pushes change nothing on their screens (an unchanged
view isn't sent again). A member with none yet (they joined during the pause) keeps what they first see. Resuming
deletes the views (`thaw`) and the push shows the Stage as it is.

The pause follows the live Stage: making another Stage live while the live one is paused moves the pause to it
(the old one is no longer paused) and keeps the frozen views; a paused Stage made live from an unpaused one is frozen
as it is then; no live Stage ends it.

### Building per type (`domain/build.py`, `domain/ruleset.py`)

`creation.types`: the character types built with the creation (none: every type; all named: stored as none).
`Ruleset.creation_for(type)` gives the creation or an empty one; `services/resources.py` uses it wherever a build is
worked out. Frontend: `builtType(ruleset, type)` decides the Build tab in `CharacterForm`. DnD Twinterview Lite 0.3.0
names `pc`.

### A list of desktops (`set_types/desktop.py`)

Config `{desks: [{id, name, layout, gap, background, focus_id, next_z}], desk, next_desk}`; a piece's
`actor.config["desk"]`. A config from before becomes "Desktop 1" when read (`normalize`), its pieces on it. Commands:
`desk.add {name, show}`, `desk.switch {desk_id}` (not an undo step), `desk.rename`, `desk.move {desk_id, to}`,
`desk.delete` (its pieces go, pictures included, through `CommandResult.delete_actor_ids`; at least one stays).
Piece commands act on the piece's desktop; `pieces.place`, `image.add`, the settings (`desk_id` in the config change)
and new pieces (`desk_id` on the add-actors request) on the one named, else the players'. Players get the active
desktop only, and only its shown pieces are visible to them; the DM gets it at the top plus `desk` and `desks` (each
other one's content in `view`). At most 20 desktops, 60 pieces on each. A Saga template keeps the list.

Frontend: `stage/sets/desktop/shownDesk.ts` (the desktop prepared in Build, shared by the view and the settings).

## Steps

- [x] Order by group, a take's own layout: backend, menus, tests (`tests/test_takes.py`, `TakeLayout.test.tsx`)
- [x] Frozen pause: table and migration, views, the pause following the live Stage, tests (`tests/test_token_moves.py`)
- [x] Building per type: creation, ruleset, resources, the template's Creation tab, the generator, tests
- [x] Desktops: backend, picker, settings, tests (`tests/test_desktop.py`, `shownDesk.test.ts`)
- [x] Docs

## Changes from plan

- The template's Creation tab read choices a generated template leaves defaults out of (it went blank on a new DnD
  Twinterview Lite Saga): the choices editor fills them (`fullSlot`).
