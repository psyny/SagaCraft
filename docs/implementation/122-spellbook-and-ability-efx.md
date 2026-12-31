# 122 - The Spellbook tool, casting from the sheet, and EFX: abilities and spells

Status: Done
Requirements: SAGA-28, SAGA-29, RUL-87, RUL-88, DSP-61, SET-151, SET-152, SET-153, TPL-46
Depends on: 119 (home page tools), 120 (a roll is a character's), 121 (modules, the D&D spells pack, D&D Basic)

## Goal

The owner's spellbook program becomes part of SagaCraft, whole, in two places:

1. A **tool** on the home page: each account keeps several spellbooks, one per character of theirs, with everything
   the spellbook does (spells by class and book, the character's sheet and slots, casting, sigils, options).
2. In a Saga: a character **casts a spell from its sheet**, and a new Set type, **EFX: abilities and spells**, shows
   it on the live Stage to everyone, as the DM building the Stage set it up.

Nothing is run apart from the app: the spellbook's source and the scripts that prepare its data live in the
repository, and the server makes the spellbook's page itself.

## Design

### The spellbook's page (TPL-46)

`backend/sagacraft/spellbook/` holds the spellbook: its page (`template/default/`: HTML, CSS, script), its data
(`database/`: spells, classes, rules, sigil art) and its scripts. `services/spellbook_page.py` builds two documents
from it when first asked, each one file with everything inside, kept for the life of the process and named by a
version (a hash of its content):

- **book**: the whole spellbook. It holds the spells' text: `GET /api/spellbooks/page` needs a signed-in account.
- **sigil**: only what draws a sigil (no spell). `GET /api/spellbooks/sigil` needs no sign-in: the live link's
  screen shows it too.

The page's script is not rewritten. The server wraps it in a function that takes the storage to use, so the page
keeps nothing in the browser itself: its host owns its storage. They talk by messages
(`frontend/src/spellbook/frame.ts`):

| From | Message | Meaning |
|------|---------|---------|
| page | `sc.ready` | Loaded; waiting to be started. |
| host | `sc.boot {mode, state}` | Start as `book` or `sigil`, with this storage. |
| page | `sc.state {state}` | (book) What it keeps changed: all of it, text by key. Told at once when the page leaves. |
| page | `sc.player` | (sigil) Ready to draw. |
| host | `sc.cast {id, spell, level, animate, particles, seconds}` | Draw this spell's sigil, hold it, fade it. |
| host | `sc.clear` | Take away what is showing. |
| page | `sc.done {id}` | That sigil has gone. |

Both run in sandboxed frames (`sandbox="allow-scripts"`; the book also downloads its state file and asks its own
confirmations): the page has no origin, so it reads neither the app's storage nor its token. The sigil player sizes
each sigil so that what is drawn fills its frame, whatever the spell's level.

### The Spellbook tool (SAGA-28, SAGA-29)

A tool every account gets (`pages/home/tools.tsx`), at `/tools/spellbook`:

- The account's spellbooks (table `spellbooks`: user, name, data, dates; at most 40, 400 KB each): **New** (a name;
  the first one asks to declare that the books whose spells are used are owned), open, rename, duplicate, delete.
- One open (`/tools/spellbook/:id`): the book page fills the window under a thin bar (back, its name, Saved /
  Saving…). What the page keeps is saved to the account a moment after each change, and when leaving. The server
  never reads a spellbook's data: it is the page's own.

Tools that every account has don't stop a one-Saga account from going straight into its Saga when it signs in.

### Using an ability (RUL-87, RUL-88, DSP-61)

Generic, read from the template: nothing in the code knows spells or slots.

- An action may say what it is a way to use: `uses: {"category", "level"}`, the level a number or
  `{"variable": key}` (the character's value: a warlock's pact slot level). D&D Basic's **Cast with a Nth-level
  slot** and **Cast with a pact slot** carry it.
- An archetype's own level is its `data.level` (none: 0); `data.ritual` marks one that may go without paying.
- `GET /sagas/{id}/resources/{id}/uses/{archetype}` gives the ways: `free` (level 0, a ritual, nothing in the
  template pays for its category, or the DM) and the actions that use its category at its level or higher, each with
  whether it can be paid now.
- `POST /sagas/{id}/resources/{id}/use {archetype, action?}` (`services/abilities.py`): the action runs as any action
  (its costs, its undo step, its notices), then the live Stage's Sets are told through the new Set hook
  `SetType.ability_used(ctx, set, event)`. Who may: the DM, and the players in control of the character; refused
  while the game is paused.
- On the sheet, entries of categories that come from a pack carry `use`, and whoever rolls for the character gets a
  **✦** on each: a small list of the ways (a way that can't be paid is off). Used from a Stage, the sheet closes so
  the Stage shows it.

### EFX: abilities and spells (SET-151, SET-152, SET-153)

Set type `ability_efx` (`set_types/ability_efx.py`, `stage/sets/abilityEfx/`): full screen, transparent, near the
front, and it never catches clicks. It keeps the last six uses with when they happened; browsers play the ones that
just happened, one at a time (what was there when a browser arrived is not replayed). The DM's settings:

| Setting | Default | |
|---------|---------|---|
| The spell's sigil | on | Off: the ability's name only. |
| Animated | on | The sigil is drawn stroke by stroke and glows; off: it appears, still. |
| Lights drifting around it | on | |
| Who used it and what, in words | on | |
| Where | the caster's card | **On the caster's card** or standee in the Actors Scene: the sigil inside the card, over a dark film. A caster with no card on the Stage shows at the centre. **Centre of the screen**: the middle of the Set. |
| Size at the centre | 60% | Of the Set's smaller side. |
| Dark film behind | 80% | |
| Stays for | 3 s | Once drawn. |

**Test** shows one with the current settings (a spell of the Saga's that has a sigil, if any); **Clear** takes away
what is showing. The settings go in template files (`template_settings`); the uses don't.

The sigil is drawn by the sigil player in a frame the view keeps loaded while the Set is on the Stage, so a sigil
starts at once. An ability with no sigil shows by its name.

## Tools

None new.

## Steps

1. The spellbook's source in the app package; `services/spellbook_page.py`; the `spellbooks` table and routes.
2. `uses` on actions, `services/abilities.py`, the Set hook, the `ability_efx` Set type.
3. The Spellbook tool's pages; the Set's view and settings; the sheet's ✦.
4. D&D Basic's cast actions carry `uses`.

## Changes from the plan

None.
