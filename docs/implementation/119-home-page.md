# 119 - The home page

Status: Done
Requirements: SAGA-23, SAGA-24, SAGA-25, SAGA-26, UPL-16
Depends on: 42 (accounts), 44 (entering a Saga)

## Goal

The app is growing past Sagas: an account will get **tools** that need no Saga (someone in no Saga may still have
some). The home page is where an account picks what to do, so it becomes the app's front door:

1. A wide page of sections, each a grid of **cards** two to a row, banner-like.
2. Two sections: **Tools** first (an account's Sagas can grow without end), then **Your sagas**.
3. A Saga has a **cover**, the picture behind its card, and its card says who is in it.
4. A tool's card has a square **icon** at its left, nearly the card's height. Each tool says who gets it: **System
   administration** is a tool, the system admins'.

## Out of scope

- Tools other than System administration.
- Access to a tool granted per account: each tool decides from what the app knows of the account (`available`).

## Design

### The page (SAGA-23)

`pages/HomePage.tsx`: `.page.home-page` (the app's page width), a `.home-section` per section, a `.home-grid` of two
columns (one under 820 px), `.home-card` 176 px high (148 px on a phone).

- Tools isn't shown to an account that has none. Your sagas is always there; with no Saga it says so.
- Arriving (signing in, opening the app) with one Saga and nothing else to pick goes straight into it; coming back
  to the home page (the SagaCraft name at a Saga's top left) shows it, the one card included. The browser tab
  remembers that it arrived (`sessionStorage`), until sign-out.

### Saga cards (SAGA-24, SAGA-25)

The card is the Saga's cover, shaded from the bottom so the text reads on any picture. On it: the Saga's name, a line
about who is in it ("DM: Rafa · 4 players · 1 viewer"), the account's name there ("You: Sir Rafa"), and at the top
right its role and **Live now** while a Stage is live. A Saga with no cover gets colours made from its name
(`sagaHue`: the same Saga, the same colours).

`/api/me` gives each Saga `cover` (`{file_id, url, fill}` or none), `dms` (names), `players` and `viewers` (counts):
`services/access.me`, one query for all the account's Sagas (`_saga_people`). Names and numbers only, of Sagas the
account is in.

### The cover (SAGA-25, UPL-16)

Set on Saga → Settings, **Cover** (the Saga's admins): the picture uploader with a new upload category **Saga covers**
(2 MB, 1920 px) and a new crop ratio, **3:1**, picked from the start. Kept in `sagas.settings["cover"]`
(`{file_id, fill}`; the storage cleanup reads it there like any picture), set by `PUT /sagas/{id}/cover`
(`services/access.set_cover`: one of that Saga's uploads, or none). The Saga's overview carries it for the settings
card. `saga_settings` gives only the named settings, so the cover never mixes with them.

### Tools (SAGA-26)

`pages/home/tools.tsx`: a `HomeTool` is a key, a name, a one-line description, a square icon, where it goes, who gets
it (`available`: none means every account) and a tag (`badge`). `TOOLS` is the list (`toolsFor(me)`: an account's);
a new tool is one entry and its route, and its pages and routes check access themselves. System administration is
there, for system admins, tagged Root or Admin. Icons are square SVGs in the app's gold (`pages/home/icons.tsx`):
System administration's is a keep inside a cog.

## UX

- One click from signing in to a Saga; a live Saga is marked so nobody hunts for the game in progress.
- Cards are links: keyboard focus shows like hover.
- The cover is asked for at the card's size (`?w=1536`), with its fill colour behind it while it loads.

## Steps

1. Backend: cover (setting, route, serialization), who is in each Saga in `/api/me`, the upload category. Tests.
2. Frontend: the page, cards, the tools list, the icon, the Cover card in Settings, the 3:1 ratio. Tests.
3. Docs.

## Tests

- `tests/test_accounts.py`: the card's numbers, setting and removing a cover, who may, another Saga's picture.
- `pages/HomePage.test.tsx`: Saga cards (cover, people, live), the System administration tool and its icon, the sections' order, no Saga.
- In the running app: three Sagas (a cover, none, live), the system admin's page, Saga → Settings.
