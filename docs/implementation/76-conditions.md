# 76 - Conditions: the app proposes, the DM confirms

Status: Done (2026-11-29)
Requirements: RUL-36..RUL-49, STG-54..STG-61, DSP-44..DSP-46, SAGA-18
Depends on: 75 (undo), 30 and 34 (actions, notices), 05 (the Actors Scene's turns), 59 (display elements)

From the draft `docs/drafts/conditions.md` (deleted once built). It replaces the parked RUL-29 / RUL-30
(`concepts/rulesets.md`).

## Design

- **Template › Conditions** (`conditions` in the template; `domain/conditions.py` checks them): name, icon (an emoji
  or a few letters), colour, description, who sees it (players or the DM), unique (not, per character: the default,
  per source, globally), levels (1 to 10, unique ones), parameters (numbers or texts with a default), on a defeated
  creature (paused: the default, fires, keeps its turn); **while on** (modifiers: a variable, add / multiply / at least /
  at most / set, an amount fixed or a formula of its parameters and level, from a level); **effects** (a cue: put on,
  the bearer's or the source's turn start or end, each round's start or end, it ends; a reminder, a change on the
  bearer or the source, or an action run); **ends** (N rounds on the source's turns, N of the bearer's turns, the
  source's next turn start or end, ask at a cue, the fight's end; none: until taken off). Commands
  `condition.add`, `condition.update`, `condition.delete`. DnD Lite 0.7.0 ships the 15 SRD conditions, Dying,
  Concentrating, and its Long rest takes an Exhaustion level off. Template › Settings: **rounding** (down, nearest,
  up).
- **Applied conditions** live on the creature: a character's own (`resources.conditions`), an instance's in its
  card (`actor.config["instance"]["conditions"]`): the condition, its source (a creature, kept by name if it goes),
  level, parameters, time left, a note, hidden. Ad-hoc ones (a name, a time, a note) have no definition; their menu
  can add them to the template. Unique rules on apply (refresh, a level more, moved from the same source's other
  bearer, moved from anyone else for global ones). Commands `condition.apply`, `condition.remove`,
  `condition.adjust` (a Stage step each: undo covers them).
- **Modifier layers** (`domain/conditions.effective`): adds, multiplies, at least / at most, sets (the latest wins),
  rounded once at the end (whole bases by the template's rounding, decimals to 2 places); counters' max (the current
  shown no higher). Everything that shows or reads values takes them: cards, sheets, tokens (the display renderer),
  calculated variables, turn order, the map's movement allowance, defeated checks; the editor keeps the base. A
  modified value is tinted up or down, its hover gives the breakdown ("30 · Exhausted ×½ → 15").
- **@conditions** (a system element): icons (chips with a level or time badge), names, or a list (sheets); tokens show
  icons on their edge. A chip's tray: description, source, parameters, time left; the DM's ✕, −/+ time, −/+ level.
  Players never get DM-only or hidden ones. DnD Lite's display templates show them.
- **Applying**: the DM's **Conditions** grid (the template's icons, recent first, a search, the ad-hoc field; ⋯ for
  time, parameters, level, source, hidden) from a card's menu, a token's menu, a sheet. Actions get a **Conditions**
  line (apply, remove, a level more or less) on itself, its party or **picked creatures** (the Action control asks
  "On whom?": the live Stage's creatures the runner sees). Actions run on instances (their cards' and sheets'
  Actions).
- **Cues from the turn controls**: Start (the fight, round 1, the first turn start), Next (the turn's end, the round's
  end and the next's start, the next turn's start, passing defeated ones as below), End (the turn's end, the round's,
  the fight's); Previous fires nothing and Next after it doesn't fire again. Put on and ends fire when they happen.
  Defeated creatures: time runs; paused conditions fire nothing; *fires* holds the turn on it (its turn start's
  moment; on Confirm it plays on or passes); *keeps its turn* isn't skipped.
- **The review**: each moment that does something lists its lines (changes with their dice already rolled, editable,
  ½; ends, ticked; asks: Stays / Ends; reminders). Only reminders: a notice. A pill on the Turns toolbar ("⚑ 2") opens
  it; moments pile up, oldest first, Confirm all. Confirm applies a moment's ticked lines at once (one undo step, its
  dice thrown on the live dice roller, notices to players with what they may see); Ignore drops it. Kept on the tab.
  Players get their character's turn reminders. Saga → Settings → Conditions: **Review effects** (off: applied at
  once, asks still wait), **Throw effects' dice**.

## Steps

1. The domain: the template's conditions, applied ones and their rules, effective values, cues and moments (pure,
   tested); DnD Lite 0.7.0.
2. The server: the template's commands, the column (migration), applying and removing (Stage steps), effective values
   where values are read, @conditions, the turn controls' cues and the review, actions' Conditions lines and actions
   on instances, the settings.
3. The frontend: Template › Conditions, @conditions and chips, the Conditions grid, the review, the action line and
   "On whom?", the settings, modified values' tint.
4. Tests, the running app, docs.

## What was built

- `domain/conditions.py` (pure, tested): the template's conditions checked (`clean_conditions`), applied ones
  (`new_applied`, `apply_on` by uniqueness, `adjust`, `visible`), effective values in layers (`effective`,
  `breakdown`), the cues a turn control fires (`turn_cues`) and what they do (`fire`: time passing, ends, asks,
  reminders, changes with dice rolled, action runs). `domain/ruleset.py` reads `conditions` and `rounding`;
  `domain/saga_template.py` has `condition.add/update/delete` (delete refused while an action uses it); actions'
  Conditions lines are checked in `domain/actions.py`.
- `resources.conditions` (migration `e7a4c2b9d613`); an instance's in its card's config.
- `services/conditions.py`: creatures by ref, applying (unique across the Saga: moved off other creatures), taking
  off, adjusting, an ad-hoc one into the template, the live Stage's creatures ("On whom?"), effective values and chips
  per viewer, the turn cues' moments (`fire_turn`; the Next-after-Previous mark on the tab), Confirm (`confirm`: one
  change, dice on the live dice roller by `conditions_dice`), notices per member.
- Effective values in the display renderer (cards, sheets, tokens; `item.mod` with the breakdown, none for players
  when only hidden conditions change it), calculated variables, turn order, defeated checks, the map's movement
  allowance, action formulas. `@conditions` (icons, names, list), and where it shows when a template doesn't place it.
- The Actors Scene: defeated creatures' turns (kept, held), moments on the tab, `review.confirm`, `review.ignore`,
  `review.line` (Stage steps); notices to members after a turn or a Confirm.
- Routes: `/conditions/apply`, `/remove`, `/change`, `/to-template`, `/creatures` (Stage steps with labels:
  "Weakened on Thorin"); actions' `targets`; `/actors/{id}/actions` (an instance's, run on its own values).
- Saga settings `conditions_review`, `conditions_dice`. DnD Lite 0.7.0 (17 conditions, Long rest's Exhaustion line,
  @conditions in its display templates).
- Frontend: `saga/conditions/` (`ConditionChips` with the tray, `ConditionsGrid`, `PickCreatures`, helpers);
  Template › Conditions (`saga/template/ConditionsTab.tsx`, cards and the editor window, the rounding); the action
  editor's Conditions lines; `Review.tsx` and the Turns toolbar's pill; the card menu's Conditions… and Actions…;
  the token menu's Conditions… and tokens' edge icons; the sheet's ✦ Conditions and an instance's ⚡ Actions; the
  Action control's "On whom?"; Saga → Settings → Conditions; notices' lines; the modified values' tint and arrow.

## Checked

- Tests: `test_conditions_rules.py` (the template's checks, uniqueness, layers and rounding, cues passing time and
  making the review, a missing source's rounds, the turn cues), `test_conditions.py` (the template's commands and
  rounding; applying with effective values, a DM-only one moving the turn order unseen by players, hidden ones, a
  global one moving; per source, ad-hoc ones into the template, the tray's changes; turns making moments, an edited
  and halved line confirmed with its notice, reminders told at once, Previous then Next firing nothing, asks and ends;
  the review off, Dying keeping its turn, a condition that fires holding the turn; an action's line on picked
  creatures and a level more on itself; an instance's actions; an apply undone and redone). The whole backend suite
  (266 passed); the frontend's (345, with chips, the helpers and the review) and its build.
- In the running app (a test Saga, its data restored afterwards): conditions put on from the API showed as chips on
  cards and the sheet's list, as icons round tokens on the map; Thorin's HP halved by Weakened 2 with its breakdown;
  Next made Burning's moment (1d4 rolled), the "⚑ 1" pill opened the review, Confirm took Aldric's HP 10 → 8 with a
  notice and an undo step; a chip's tray (description, source, time, DM-only, the DM's controls); the Conditions grid
  from a card's menu; Template › Conditions and the editor window; an action's Conditions line in the action editor;
  the Action control asking "On whom?" and putting Hunter's mark on Thorin. A player saw everything but the DM-only
  condition (nowhere in the page), the breakdown included.

## Changes from the draft

- **Rounding** is on Template › Conditions (where it matters), not a Template › Settings tab of its own.
- **Several targets at once** ("pick them first", the grid's "On…") isn't built: one creature from its card, token or
  sheet (the route takes several; actions' "On whom?" does pick several).
- **The grid's ⋯** is one panel for the next condition picked (time, level, parameters, source, hidden), not a ⋯ on
  each icon.
- **A chip's tray** opens on a click (cards and sheets); tokens' edge icons only show (their menu's Conditions… and
  the sheet do the rest), with no hover trays of their own.
- **Hidden and DM-only chips** are dimmed for the DM rather than marked with an eye-off.
- **The review** doesn't fold moments or mark the cards they touch; its notices give what applied ("Aldric: HP 10 → 8
  · Burning"), not the dice's arithmetic. Effects' dice are thrown in the dice of the player of the creature they
  changed (as actions'), not the source's.
- **An effect that runs an action** brings its changes into the review; that action's own Conditions lines don't run
  there.
- **Players' reminders**: players get the reminder lines on creatures they see (their characters' and others'), not
  only at their character's turn start.
- **Review off**: what applied is told in a notice; its Undo is the turn's own step (the Set bar's Undo), not one on
  the notice.
- **A unique condition moved** off another creature updates every Stage; the DM isn't told in a notice.
- **Template › Conditions' filters**: a search only.
- **Fixed after (2026-12-03)**: "N of its bearer's turns" and "its source's next turn end" count only turns begun
  since the condition was put on (the clock's `bearer_began` / `source_began`; a new source starts over). Put on
  during the source's or the bearer's own turn, they ended at that turn's end. Clocks from before count as they did.
- **Fixed after (2026-12-03)**: the display template editor offers **Conditions** (character templates: icons,
  names, list; no colour or name options), and a template that doesn't place @conditions no longer shows them anyway.
  New character templates place them (`display.with_conditions`, `CONDITIONS_PLACES`); migration `d4b8f2a6c915`
  placed them in existing ones where they showed (a mode a template lacked, as it read); template files are format 2,
  and an older file's character templates get them on import. An element with no chips the viewer sees isn't sent.

## Not checked

- Several DMs reviewing at once; a long fight's pile of moments (30 kept); a condition that fires on a defeated
  creature in the app (tested on the server); the review off and the dice setting in the app (tested on the server);
  Touch and small screens for the grid and the review; DnD Lite 0.7.0 in a new Saga in the app (its file loads and
  is checked).

