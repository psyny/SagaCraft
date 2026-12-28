# 111 - Lean traffic

Status: Done
Requirements: NFR-17, NFR-18
Depends on: 31-performance-overhaul

## Goal

A small action (a die added to the tray, a colour changed) costs a small exchange with the server, and shows at once
for whoever made it, on a deployed server too, where every database read and every round trip is slower than on a
developer's machine.

## Out of scope

Showing changes other than a die added before the server answers. Sending only what changed of a Stage instead of
the whole Stage.

## What was measured

On a Saga with the DnD Twinterview Lite template, in the browser and on the server (database reads counted):

| What | Before | After |
|------|--------|-------|
| A member's colour changed: template downloads (533 KB each) | 2 | 0 |
| A page opening in development: each read sent | twice | once |
| A die's textures for a new colour | 280 ms | 30 ms |
| A push to 7 members: database reads | 107 | 21 |
| A die added: who waits for the other members' Stages to be made | everyone | nobody (the one who added it gets theirs first) |
| A die added, the server 250 ms away: until it shows | the whole exchange | 12 ms |

## Design

- **The template is read when it changed.** The Saga's overview carries `template_version`; `SagaContext.refreshSaga`
  reads the template again only when it differs (or after 30 minutes: its pictures' signed links). Refreshes asked
  for while one runs become one more. A player's screen reads a changed template once it has stopped changing for 4
  seconds (the DM editing it changes it at every click); the DM's own reads it at once.
- **Reads asked for at the same moment go out once** (`api/client.ts`): the same GET asked again before the browser's
  next task shares the first one's answer, each caller parsing its own copy. A read asked later is always a new
  request, so it never gets an answer older than what it asks about.
- **One push, one reading of the Saga** (`services/stages.live_views`): the render context's books (template, display
  templates, groups, members, maps, events) belong to no viewer, so one context serves every member's render; what
  each may see is still worked out per member. Members' groups come in two reads for all (`access.viewers_for`).
- **Whoever acted first** (`hub.notify(..., first=member_id)`): a Set's act pushes its member's screens before the
  other members' Stages are made.
- **A screen isn't sent the Stage it has** (`Connection.live`): the hub keeps a digest of the live Stage each
  connection last got (the one sent on connect too) and skips a `live_stage` that is the same.
- **A change's push names its request**: the browser gives every change an id (`X-SagaCraft-Request`), kept for the
  pushes made while it's answered (`realtime.RequestOrigin`, a context variable) and sent in `stage_updated`
  (`request`). The Stages page doesn't read its Stage again when the change was its own and its answer was that Stage
  (`client.stageAnswered`).
- **Preflights are remembered for a day** (CORS `max_age`): with the app and the API on two addresses, the browser
  asks once per route whether it may call it.
- **A die added shows at once** (`DiceSetView`): the click draws the roll type's dice in the member's colour and
  style and counts them, ahead of the server; they give way to the server's dice in the render that brings them (never both on the screen), at the latest with the first content that comes
  after their request was answered (the 3D scene keeps a die that takes the place of one just gone, the same shape,
  from dropping in again), and go if the server refuses. The dice added in a row go to the server in one request
  (`tray.add` with `type_ids`), a second after the last one or with the member's next click on the tray (Roll, Clear,
  the Set leaving the screen); one less of a die not sent yet never reaches the server. A member's clicks on the tray
  reach the server one after the other, in order, so a Roll clicked right after a die never gets there first.
- **What an answer cost is in the answer**: every response carries `Server-Timing` (the whole answer, and the
  database's part with its number of statements: the browser's Network panel shows it), and every push logs how long
  it took, its database time and statements (`push saga=... after=...ms db=...ms statements=...`). On a deployed
  server these say whether a slow action is the database, the server's own work or the network.
- A die's normal map is made from a plain array of heights, with no call per pixel read (`dice/styles.ts`).

## Tests

- `tests/test_push.py`: every member's Stage made together is what they'd get alone; more members cost no more
  reads; whoever acted gets theirs, an unchanged screen nothing, and the push names the request.
- `tests/test_archetypes.py`: the overview's `template_version` changes with the template only.
- `DiceSetView.test.tsx`: dice added are counted before anything is sent, go in one request with the next click
  (the roll after its answer) or a second after the last one, and the server's dice take their place without a die
  counted twice. `tests/test_dice.py`: several roll types in one request, in order, all or none.
- `src/api/client.test.ts`: reads at the same moment go out once with a copy each, later ones and changes always go;
  changes carry an id and remember a Stage answer.
- Not checked: the gain on the deployed server (measured locally only).
