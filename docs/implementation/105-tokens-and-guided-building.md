# 105 - Tokens and guided building

Status: Done
Requirements: CHR-31 to CHR-36, RUL-67 to RUL-69, TPL-34
Depends on: 100, 102

## Goal

Players make and level their own characters, when and to the level the DM decides, without the DM approving each
one; and they build in a guided sequence that never shows them variables or rules definitions.

## UX

- **Characters → Tokens…** (the DM): "⬆ Level up <party>" at the top; then each player with their unused character
  tokens (✕ takes one back) and **＋ Character token** (its level, starting at the party's; a character type when the
  template has several); under each player their characters with **⬆ Level up**, **↺ Reset** and **＋ pick…** (one more pick in a choice of the
  creation). What's open on a character is a chip; its ✕ takes it back. Every button acts at once but Reset: it
  clears the character down to its name, pictures and players, so it first shows what goes, the level it will be
  built again to (the one it had, to change) and a tick to also roll new scores, and waits for "Reset <name>".
- Shortcuts: **⬆ Level up** in a character's editor header and on a player party's group card. Members lists each
  player's tokens and characters in a line, read only.
- A player with a character token sees **＋ New character (level N)** on Characters: one click makes the character
  (theirs, seen by them and the DM) and opens it to build. Their characters show **Finish building**, **Level up
  available** or **Rebuild available**.
- The DM is told (a notice) when a token is used and when a player presses Done. Nothing waits for approval: a build
  the rules allow is legal.
- The editor has two views of a character that is built. **Guided**: steps on the left, one at a time: Name and
  pictures, (the DM: Who and where,) Theme (plan 109), Scores, each choice, the shared choices, Review. **Back** and
  **Next** are in the bottom bar; on the last step Next is **Done** (once nothing is wrong or left to choose: it
  locks the build). **Save for later** keeps what's chosen. It is written for someone who never built a character:
  - Next waits for the step's choices and says what's missing; optional steps never wait.
  - Ten seconds without activity: a red arrow at what to do next (`saga/build/IdleHint.tsx`).
  - Options: a box to tick, or "Level − n ＋" always showing; **?** opens the rules; a preview of the text in the row;
    options with a picture are tall rows.
  - A category the template and archetypes both give picks of (skills) is one step, last: a row per option, a column
    per source (`build.ts: sharedCategories`, read from the template so the steps keep their order).
  - Taking a class while a token is open starts it at the token's level.
  - The theme step says it's optional; the scores step explains scores and each way of generating them. The
  other view is the tabs: the DM's **Advanced** (everything, archetypes by hand included), a player's **Sheet**
  (values, inventory, actions, relationships, documents). The DM gets Guided for player characters and Advanced for
  the rest until they pick; the pick is remembered per kind. What the DM gave by hand shows in the Review as
  "Given by the DM".

## Design

- **A character's level** is the template's to say: `creation.level = {"slots": [keys of the creation's choices]}`,
  the levels picked in those choices, added up (DnD Twinterview Lite: its class). None: the game has no levels;
  character tokens carry none and level-ups are refused; "＋ pick" still works.
- **Character token**: table `character_tokens` (Saga, member, level, type). Spending it
  (`POST /tokens/{id}/spend`) creates the character (the player in control, visibility its owners) and deletes the
  token.
- **Building session**, kept on the character's build by the server (never taken from a request):
  `open` (`create`, `level`, `reset`), `allowed` (the level it may be built to), `floor` (its picks when a level-up
  opened: they stay), `extra` (picks or points added to a choice, by path), `rolls` (plan 106).
  `domain/build.session_problem` says why a player's build isn't what the token opened: nothing open, a level over
  `allowed`, something taken back during a level-up. A level-up keeps the scores as generated.
- A player's save goes through `_set_build(strict)`: the session's rule, then no errors; `done` also needs nothing
  left to choose, and closes the session. The DM's saves are never limited. A character's players always get its
  build (to read it); they change it only in a session.
- `services/tokens.py`, `api/tokens.py`: `GET /tokens` (the DM: all; a player: theirs), give, take back, spend,
  `POST /tokens/level-up` (characters or a group's player characters), `/tokens/characters/{id}/reset|points|close`.
  Everyone refetches on a `tokens` message.
- Frontend: `saga/TokensWindow.tsx`, `CharactersPage.tsx`, `CharacterForm.tsx` (the two views), `BuildTab.tsx`
  (`guided`, its own steps before and after the build's), Template → Creation: "What a level is".

## Steps

- [x] The level rule, sessions and their checks (`domain/build.py`); `done` on saving.
- [x] Tokens: table, migration `d2f8a6c41e07`, service, routes, notices.
- [x] The Tokens window, the player's buttons and badges, the shortcuts, the Members line.
- [x] Guided and Advanced / Sheet views.
- [x] Tests: `tests/test_tokens.py`, `tests/test_build.py`, `saga/build/guidance.test.ts`.

## Changes from plan

None.
