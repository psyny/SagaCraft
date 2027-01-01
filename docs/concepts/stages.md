# Stages and Sets

The Stage is SagaCraft's core feature. This doc holds the model as discussed so far; Set types will be
detailed one by one.

## Model

```
Saga
└── Stage (many; one may be live)
    ├── layout        canvas | interface
    └── Set (many)
        ├── type          image | map | grid | graph | ...
        ├── position      x, y on the Stage canvas (canvas layout)
        ├── size          width, height (canvas layout)
        ├── screen        anchor, width %, height %, offset % (interface layout)
        ├── layer         z-order (higher draws on top)
        ├── visibility    groups and/or members (default: admins only)
        ├── config        type-specific settings (grid size, background file...)
        └── Actor (many, depending on the type)
            ├── position inside the Set (cell, coordinates or node)
            ├── visibility
            ├── link to a Saga resource (character, location, item, document) or free-form
            └── instance values (instances of instanceable characters: their own current values)
```

- **Stage**: a canvas the DM prepares. Any number per Saga.
- **Live Stage**: the one the players see. Zero or one at a time; the DM switches it at will.
- **Set**: a rectangular component placed on the Stage canvas. A Set can be **transparent**: no
  background, border or title bar for players, so Sets can be composed over a background image; the DM
  still sees the title bar in the Build view and on hover in the Play view. Sets can overlap; `layer` decides
  which is on top. Many Sets of any type can share one Stage.
- **Actor**: something placed inside a Set. What an Actor is depends on the Set type (a creature on a
  grid, a node on a relationship graph, a pin on a map). An Actor of an **instanceable** character is an
  **instance**: it keeps its own current values, and changing them doesn't change the character (see
  `characters.md`).

## Layouts: canvas and interface

A Stage has one of two layouts (Build, the Stage's panel: **Layout**):

- **Canvas**: Sets sit on a big world; they can be anywhere, and viewers pan and zoom. Grab
  attention glides the camera to its target. The world is a GPU layer only while it moves; once panning or zooming
  stops it is redrawn at the new scale, so text and lines stay sharp (pictures as sharp as their upload).
- **Interface** (new Stages start with it; duplicates keep their Stage's): Sets are fixed to the screen, whatever its size, so every piece stays in view all the time. Each
  Set has an **anchor** (a corner, the middle of an edge, or the centre), a **width and height in % of the
  screen** and an **offset in %** from its anchor. A Map can fill the screen with an Actors Scene over
  its bottom (initiative at a glance), or take the left half with the scene on the right. The Set's panel has
  the anchor grid, sizes, offsets and presets (Full screen, Left half, Right half, Bottom strip); in Build,
  dragging a Set's title nudges it and its corner resizes it (in %). Nothing to pan; grab attention makes the
  target pulse. Each Set lays out for the size it gets on that screen.

**Layers** work the same in both: Build's side panel always lists the Stage's Sets from the top layer down;
click one to pick it, ↑ ↓ to move it up or down a layer (command: the Sets' order, bottom to top).

## Set controls (toolbars)

A Set's controls (the DM's, and some for everyone, like a map's zoom) are grouped in **toolbars**, and the
person building the Stage decides where each one sits, so they never cover each other or what they control.

- **The Set bar** (the DM, in Play and Build; on the Stage tab beside its corner): one bar across the top of the
  Stage with the **Stages selector** first (on the bar itself), then the Stage's own **controls** (Actions; EFX when the
  Stage has an EFX layer: see below), then a button per Set, its type's **icon** (`SetTypeUI.icon`; EFX layers aren't on it), its
  name as a tooltip. Clicking one **opens** it: its name shows beside the icon (the button widens) and a **menu row**
  opens under the bar, from its left edge: the **eye**, **⚙**, in Play **fold** (unless its type has nothing to fold:
  `SetTypeUI.foldable`), then the Set's **main options** (its *main toolbar*: what its view puts in `<Toolbar id="main">`).
  Under it, the **tool row** (plan 45): what its view puts in `<Toolbar id="sub">` (the tools of what the main options
  picked; the Map's tools), shown only when it has something. One Set open at a time; clicking it again closes it.
  - **Icons** (plan 45): every control on the Stage has a coloured icon with soft gradients and a thin outline
    (`components/GlossIcon.tsx`), the same on every platform (no emoji).
  - The **eye** **puts the Set away**: it is drawn for no one (players aren't even sent it); its button in the bar
    stays, faded with a crossed eye, to bring it back. In Build a put-away Set shows faded, and Build's Set list has
    the same eye.
  - **⚙**: in Play, the Set's **Play menu** (a popup), or for a type without one its **settings in a window** over the
    Stage (its Inspector: no trip to Build); in Build, the Set's settings in the side panel. The Set's title opens
    nothing.
  - **Fold** (Play): the Set's other toolbars on the Stage fold away, and back; per Set and per browser
    (`localStorage`).
  - Main options per type: **Actors Scene** ＋ (Add creatures), the notes button, the take dropdown, then the tabs
    (plan 96); **Map** ✎ the full editor, the
    shown location (a picker) and layer, then in Play ◎ grab attention and the map tools (their tools in the tool row;
    see "Map"); **Relationship graph** and **Timeline** "What it shows…" (their settings in a window); **Desktop** ＋
    Character / Item / Document / Picture and Auto / Free; **Dice roller** none (its tray holds everything).
  - **The Stage's controls** (plan 33; Build's Stage panel turns each on or off): **Stages**: on the bar itself (plan
    45), which Stage is live (a picker, "Nothing live" too; a red dot when one is) and "● Make this one live"; picking
    one makes it live (on the Stages page it opens too). With nothing live, the Stage tab's dark screen keeps the DM's
    bar with only the selector; **EFX** (the DM's, when the Stage has
    an EFX layer Set): the environment (a dropdown), the layers' eyes (Far, Near, Front) and "Environments →";
    **Actions**: the Action control (what kind of thing, which one, the action, ⚡ Run; the result under it, as a
    summary with Undo, More and Close; for a group, **Staged only** before Run, on at first (plan 148): only the
    group's characters with a card on this Stage, hidden ones too; the
    groups start with **All** (plans 144, 145): every action some group with a character on this Stage has, run
    at once on each of them that has it, as one step). Players
    get the Action control too, as a ⚡ Actions button first in their bar (plan 59; it was at the bottom left) on their live Stage (their characters, their
    items and groups; not viewers or the live link).
  - Players and viewers have no Set bar: main toolbars hold only the DM's controls.
- A type's **other toolbars** sit on the Stage where the DM places them: **Actors Scene** *Turns* (the turn controls,
  in Play when the tab has them) and *Notes* (the take's notes, the DM's; plan 96); **Map** *Zoom* (− Fit ＋, Ping, for everyone; its tools are in the Set bar); **Dice
  roller** *Tray* (everyone who rolls).
- **Where a toolbar sits** (Build, the Set's panel → **Controls**; one row per toolbar, unfolded on click):
  an **anchor** (a corner or the middle of an edge), **across or down** (a vertical toolbar for the sides), a
  **distance** from the anchor in px (on an edge's middle, a shift along it), a **size** (S, M, L: larger for
  touch screens at the table), **shown** or hidden, and "Back to its default place".
- **What it's placed on**: on a **canvas** Stage, the **Set**: **inside** it (over its content, under its
  title) or **outside** it (above or below it for top and bottom anchors and corners, beside it for left and
  right). On an **interface** Stage, the **screen**: every Set's toolbars share the screen's edges.
- **Toolbars at the same spot line up** (stack) instead of overlapping, the first nearest the edge; on an
  interface Stage, by layer. Toolbars are always above the Sets.
- The toolbars float: **the DM's Play view lays the Set out exactly like the players'** (no strips taking
  room), so what the DM sees is what players see, and grab attention targets are the same.
- In Build, toolbars show where they'll be (one that's empty there, like *Turns*, shows its name; a hidden
  one, dimmed).
- Defaults: *Turns* outside the bottom (the screen's bottom middle); *Zoom* inside the
  bottom right; the dice *Tray* inside the bottom left. On the Stage tab, the screen's top-right toolbars sit under its
  corner (✕, Full screen); on an interface Stage, toolbars at the screen's top edge start under the Set bar.

A Set type's view puts its controls in a toolbar with `<Toolbar id="...">` (`stage/Toolbar.tsx`) and declares
it (`SetTypeUI.toolbars`: key, name, default place); the Stage core places it. The Set keeps only what the DM
changed (`stage_sets.toolbars`, checked by `domain/stage_layout.py`).

## The Stage tab

The live Stage takes the **whole browser window**: no top bar, only a corner with the connection dot, **Full
screen** (the browser's), the DM's **✎ Build** link and **✕**, which goes back to the page the member was on
before (players are brought here by grab attention).

## Build and Play views

Building a Stage and using it are separate (see `ux.md`):

- **Build view** (DM): put Sets on the Stage, move and resize them. Clicking selects one thing (the Stage, a
  Set or a card) and the side panel shows **only its settings**: who sees what, names, pictures, how each
  value is shown to players and to the DM.
- **Play view** (DM): the Stage as players see it, with no fixed panel. Clicking acts through popups:
  a value opens the value editor, a card opens its menu (highlight, spotlight, grab attention,
  reveal/hide), a Set's **⚙** (in the Set bar) opens the Set's menu (e.g. how cards are arranged) or its settings in a
  window. The DM's Stage tab is
  always the Play view of the live Stage; any Stage can be opened in Play from the Stages tab to rehearse.
- **Players and viewers** only watch (pan and zoom).

## The live link

A Saga's **live link** (Saga → Settings, the DM: Off by default) is a web address, `/live/<secret>`, that shows the
live Stage full screen, as a viewer sees it, to anyone who opens it: no sign-in and nothing else of the Saga. It's for
a TV, a tablet or a second screen at the table. It follows the live Stage in real time (and grab attention). **New
link** makes a new address and **Off** turns it off: screens on the old one say the link no longer works. The
secret is shown only to admins; the screen is a guest viewer on the server (`services/live_link.py`).

## Who sees what

- Players and viewers only ever see the live Stage, in their **Stage tab**. Non-live Stages are admin-only drafts.
- Inside the live Stage, each Set and each Actor has its own visibility. A player receives only the
  Sets and Actors visible to them (filtered on the server).
- Saga admins (DMs) see everything, with hidden items marked as hidden.
- Players can use the rest of the app (lore, character pages) while a Stage is live. The Stage tab
  keeps updating in the background.

## Grab attention

The DM can "grab" the players' attention:

- Every player's Stage view pans/zooms to a point or area chosen by the DM: a Set, a card, or something of the
  Set type's own (tiles of a map Set: the Highlight tool's tiles).
- Players on another tab are brought to the Stage tab (or get a strong notification: to decide).
- When not grabbing, players pan and zoom the Stage freely.

Open details are in `../open_questions.md` (lock while grabbed or just move once, target some players).

## Set types

The Stage core must not know the details of any Set type. Each type provides, through a shared contract:

- its config schema and Actor schema (validated on the server),
- a view for the three modes (players watch, DM plays, DM builds),
- a Build side panel (settings of the Set or of one actor, also shown in a window from the Set bar's ⚙ in Play when the
  type has no Play menu) and a Play menu (popup on its ⚙ in the Set bar),
- its **icon** for the Set bar (`SetTypeUI.icon`) and, if the DM may choose it, its panel's opacity
  (`SetTypeUI.background`),
- its **toolbars** (see "Set controls"): which there are, what they hold, where they sit by default,
- how its state is filtered for a given player (visibility of its parts),
- how its changes are sent in real time,
- its **commands**: named actions with parameters (switch tab, next turn...), sent through one generic
  Set command route, so a button, a shortcut or later voice/AI trigger the same thing,
- where new actors go when added (e.g. into the current tab, as instances),
- its own **attention targets** (e.g. map tiles), validated on the server, and where they are on screen,
- which of its settings a **Saga template** keeps (plan 41: `template_settings`, `template_config` and
  `config_from_template`): a Stage goes into a template file with its Sets' settings but nothing put on them (no
  cards, pieces, tokens, rolls, turns), the Saga's own things named instead of their ids (see `rulesets.md`).

A Set that zooms its own content marks it `data-wheel` (the Stage's wheel zoom leaves it alone) and
`data-interactive` where a drag is its own (the Stage doesn't pan). Set types render through helpers the core hands them (`RenderContext`): the display templates (characters'
cards), the locations' maps and the relationship graphs, so they never touch the database themselves.

Adding a Set type = adding one module that implements the contract. No change to the Stage core.

### Main Set: Actors Scene

The **Actors Scene** is the main Set for showing characters to the players (it replaces the first
version's Creature panel). Stages and Sets show and combine what already exists elsewhere in the app, so
the scene leans on what was prepared there: characters and their **types**, **groups** (the party,
each planned encounter) and **instanceable** characters (see `characters.md`). The DM adds creatures, or
whole groups, and the cards follow the display templates: adding needs no settings.

**Tabs**

A scene has **tabs**; the players see one, the **active tab**, and the DM switches it at the table in one
click. Every new scene starts with **Exploration**, **Dialog** and **Combat**; the DM adds, renames,
reorders and deletes tabs (a scene keeps at least one).

| Settings of | Hold |
|-------------|------|
| The scene | name, visibility, templates per character type, its tabs, the active tab, its takes and which one is live |
| Each tab | name, layout, card styles, size, spacing, margins, turn controls, order by (the same in every take, but for a take that has its own layout, with all its settings, or its own order) |
| Each take | its creatures (the **cast**), its notes; per tab: which creatures players see there (each shown or hidden), free positions, its custom order, the current turn, highlight and spotlight, conditions' moments, and its own layout or order when it has one (plan 113) |

- The **cast is the take's** (plan 96; before, the scene's): every tab has the take's creatures, and an instance is
  the same instance (same HP) in every tab. Each tab shows or hides each creature to players: the card menu's "Shown in"
  lists the tabs, one click each. Deleting a tab never removes creatures; "Remove from the scene" does.
- A non-instanceable character is at most once in a take; an instanceable one is added as a new
  instance every time (see `characters.md`).
- Default layouts: Exploration: grid, the DM's order. Dialog: boundary (party on the left). Combat: turn
  bar, by initiative, turn controls on.

**Takes** (plan 96)

A take is one staging of the scene: the DM prepares several (the tavern, the ambush, the bandits' camp) and switches
the players from one to the next in one click, without rebuilding the tabs and their layouts.

- One take is **live**: players get only its creatures (in the active tab, the shown ones). A new scene has one take,
  **Take 1**; a scene from before plan 96 keeps everything as its Take 1.
- The **take dropdown** (the scene's main toolbar, before the tabs; the live take marked ●): in **Play** picking a
  take makes it live; in **Build** it **prepares** it: the Stage shows that take, the players keep the live one (a
  note says so), like a tab being built. Its last option, **＋ New take…**, asks a name, then **Empty** or **Copy** of
  the take shown (its creatures as new cards, instances with their own values and numbers, where they're shown, the
  order, highlight and notes; its turns start over). In Play the new take goes live (improvising: copy the take, add
  the bandits, reveal them); in Build it's the one prepared.
- Build's side panel → **Takes**: prepare one (a click), rename, reorder, delete (its creatures and notes go with it;
  a scene keeps one), ＋ Take, "Make “X” live". Play's ⚙ menu: **Take** chips.
- A non-instanceable character is at most once per take (it can be in several takes); instances are numbered per take.
- Switching the live take isn't an undo step (like switching the tab); adding, renaming, moving and deleting takes and
  notes are.
- "Order by" is the tab's setting, the same in every take: **My order** (custom), **By group, then random** (the groups by name, each one's
  creatures in an order drawn from the **Random** slider right above it: each place another order, the same on every
  screen), **By group, then by name** (plan
  113: the character group's name, then the character's; a creature in several groups goes under its first by name
  among those with another creature of the take, one with no such group last) or a value such as initiative, highest
  first. Dragging a card makes it custom for every take; each take keeps its own custom order of its creatures.
- **Use tab options** (a tick right under Layout in the scene's ⚙, with more than one take; ticked as a take
  starts): the take uses the tab's layout and settings, the same in every take that uses them. Unticked, the take
  has its own for that tab: its layout type and every layout setting (spacing, margins, sizes, card styles, float,
  a Standee's numbers), starting from the tab's; the tab's stay for the others. Ticked again, it follows the tab's.
- **Only in this take** (a tick under Order, with more than one take): the take keeps its own "order by" for that
  tab; unticked, it follows the tab's again (`tab.own`).
- Takes and notes are content: a Saga template keeps the tabs' settings only.

**Notes** (plan 96)

Each take has **notes** only the DM sees (the server never sends them to players): a title and a text (line breaks
kept; up to 50 per take). The scene's **Notes** toolbar (placed like its other toolbars: by default beside the scene,
on the right, down) lists the take's titles; a click opens a note in place (the whole text), with ✎ edit, ▲▼ and ✕;
＋ adds one (Save: Ctrl+Enter, Cancel: Esc). The main toolbar's **notes button** (with the count) shows or hides it:
per person and per scene, kept in the browser (a view choice, not a change of the Stage).

**Adding creatures** (the scene's main toolbar's **＋**, Play and Build; the side panel; Play: the ⚙ menu): one
picker with **groups** on top (active player parties first and preselected, then favorites) and
**characters** below, by type. Adding a group adds its creatures (counts become instances): a one-time
shortcut for adding them one by one. Groups can be added again, and several groups at once. Creatures join
the take shown (every tab); "Add and reveal" reveals them only in the tab being built or played, "Add hidden"
nowhere. A card remembers the group it came with: its **group color**.

**Cards**

- Each creature is a **card** with its picture and the template's elements. Every card is **one size in the card
  ratio** (5:7; plan 34), whatever it shows: more values grow its value band over the picture, never the card, and
  what doesn't fit is cut (hover trays hold the rest). The tab's **card size** scales them all.
- Each **tab** has a **default card style**, and a turn bar tab an **evidence card style** for the card in evidence
  (its current creature): lists in the tab's layout settings (Build's side panel, Play's ⚙). A tab saved before
  plan 36 takes the scene's styles (the evidence one: the default before plan 34); a new tab takes the active tab's.
  What each style shows is set in the display templates:
  - **Face**: the face crop (square) on top, the **top** element (the name) centred on a dark band over the
    top of the picture; the **bottom** elements below. Each value shows its name centred (unless the
    template leaves it out), and the display on the row below.
  - **None**: no picture: the top band, then the bottom elements right below it.
  - **Full**: the whole picture, in the **card ratio** (5:7), as the card's background; the top band on top
    and a dark band at the bottom behind the values.
  - **Sheet**: the character's sheet, drawn at a sheet's width and scaled into
    the card. In Play the DM clicks its numbers and counters to change
    them, as on the other styles (plan 37). A counter typed past its min or max is set to it (plan 40).
- **Hover trays** open 5 px from the card, side trays centred on it, each tied to the card by a line from the
  card's centre to the tray's, drawn under both (map tokens' trays too).
- **Pictures** are shown either in the card ratio (5:7: full cards, cut from the top down) or as their face
  crop (1:1: face cards, the sheet, small portraits).
- Names too long for their band are abbreviated from the last word back ("Goblin King of the North" →
  "Goblin King of the N." → … → "Goblin K. o. t. N."); the full name shows on hover.
- A card is **shown or hidden** to players **per tab** (the DM sees hidden cards ghosted) and revealed
  in one click. New cards start hidden (UX: nothing is shown by accident); "Reveal all" reveals every
  card in the tab. There is no per-player or per-group choice: players see the card, or they don't.
- The name players see comes from the **character**: an alias ("Hooded figure") or a hidden name (`???`),
  set once in the character's form and used everywhere. Instances add their number ("Goblin 2").
- A click on a card opens the character's **sheet** (an instance's sheet shows its own values), for players
  and, in Play, for the DM too (plan 89). The DM's **card menu** is a **right click**, or a **two-finger tap**
  on touch screens; it still has "Open sheet". In Build a click selects the card. Map Sets do the same with Select:
  a character's token opens its sheet, any token's menu is a right click (two fingers), and a token without a
  sheet (an item, a custom one) keeps its menu on a click.
- The **value editor** (a card's or a sheet's number, plan 89) shows the value it will have, big, in the middle:
  type a value, or "+3" / "-7" from the value now. − and + around it change it (big steps on the outside), "Was 12
  · −3" under it, and OK (or Enter) applies. The value shown is always the value: after − and + (or edited in
  place) "-3" is −3; only what's typed over the whole field (it opens selected) or into an empty one reads a sign
  as a change. "=-7" sets a negative value. With a mouse the field is ready to type into; on touch screens it
  waits for a tap (the keyboard would cover the editor).
- The **sheet window** keeps its controls in one row: icon buttons (print, relationships,
  documents, actions, conditions) named in their tooltips, and **✎ Edit** next to the close: it opens the
  character's editor (the full-screen one, over the sheet; a page with its own editor opens that), for those who
  may edit the character.
- The scene picks a **template per character type** ("Default" unless the DM chooses another).

**Display templates.** How characters are displayed is configured once, in Saga → Template → Characters → *Display
templates* (a sub-tab since plan 38, a tab in plan 34; each template's editor is its own page), not on each card. Each character type has a default template (the Saga template's
types get built-in ones made from them: "Player", "Major NPC", "Minor NPC"); a Set can pick
another per type. A template has a **color**, and holds, for each **display mode** and for two views
(**Player view** and **DM view**, same options), the mode's **regions**:

- Card modes: **Face**, **Full**, **None** (the scene's card styles pick which one is used; they can also pick the
  sheet).
- The editor's **Copy DM view** (on the Player view; **Copy player view** on the DM view) takes the other view's
  lists for the mode being edited, after a confirm.
- **Sheet**: the picture top left, the header next to it, the page body below, in pages. One template, two
  presentations: on screen and on paper (see "The sheet" below).

A value drawn as a bar, a number or discrete icons may have an **icon** (plan 149; the element's *Icon* section): a
shape of the library, its colour (Theme, Group, Template, Player, or its own), its style (Flat or Gradient) and its
side (left or right). It is as tall as the value. A **bar** takes all the room its icon leaves; bars drawn in one
stack (a card's values, a tray's) start and end together: a side where one of them has its icon is kept free on all
of them. A number or discrete icons keep the same room empty on the other side and stay in the middle. Beside a bar
the icon sits close, beside discrete icons twice their spacing away. With an icon, a value's name can be turned off
where room is short.

Each region is an ordered **list of elements**. The DM adds elements ("+ Add": the values and the system
elements **Name**, **Type** (was *Category*; `@category`), **Group**, and a character's **Conditions** (`@conditions`)
not used yet in that view), orders them, moves them to another region and removes them. What isn't added isn't shown:
there is no "hidden" place, and an element shows once per view. Conditions take no room while the creature has none
the viewer sees; a new character template places them (cards' bottom as icons, sheets as a list, tokens' edge).

| Mode | Regions |
|------|---------|
| Cards | **Top** (one element; the name by default), **Bottom** (the card itself), **Hover left**, **Hover right**, **Hover bottom** (hover trays beside and under the card, while the pointer is on it or the DM's card menu is open) |
| Standee | **Bottom** (the values on the status bar under a standee, in the Actors Scene's Standee layout; a template saved without it starts with what its face card shows) |
| Sheet | **Header** (by the picture, bigger, at most 12: it stays while the pages change), **Page body** (the pages: a tab for each, and ‹ Prev, "2 / 3", Next › under them) |
| Token (maps) | **On the token**, **Hover over** (a tray centred over the token itself, while the pointer is on it; plan 37), **Hover top** (the name by default), **Hover left**, **Hover right**, **Hover bottom** (trays around the token while the pointer is on it, each as big as its content, against the token and growing away from it: up, down, outwards) |

The editor's regions have two tabs (plan 59): **Variables** (the lists; **Copy** the other view beside the tabs) and
**Visual**: the mode's **border** (the same in both views): its **style** (simple: Flat, Gradient (the default),
Chip (embossed segments), Neon (one flat line in a lighter colour, glowing in the colour itself; plan 60); framed, drawn as a layer over the card, sheet or
token: Electric, HUD, Light frame, Mayan, Noble, Roses, Vines, after `docs/drafts/border_styles`' references), its
**colour** (the **owner's**: the token colour; the **group's**, else the owner's; a **custom** one) and its **width**
(S, M, L, XL). The token's mode's border is its token's (its older token border reads as its style). The border sits
**over the picture and under the values** (names, bars, labels: their bands keep their shade under it); a card drawn as
a sheet uses the sheet's. **Neon**'s glow is outside the card or sheet. On a **token** the border grows **inwards** from
its edge: a token is the same size whatever its border's style and width, at every token size, on square and hex grids.
The editor's *Map › Token* mode also sets the template's **token border** (Gradient, the default; Simple; Chip) and
previews the token with its values. Every card and sheet has a thin **frame** (4–5 px, a gradient) in the token
colour: the player's (several: white; none: black; an item's from its owners). Text over pictures (full cards)
has a soft drop shadow (50% black) so it reads on any picture.

**The sheet** (plan 117). One Sheet mode, made to inform: everything a player needs to play the character.

- The **page body** is one list. Two special elements shape it, any number of each: a **Page break** (what follows
  starts a new page) and a **Title** (its text, anywhere; a page is named after its first title). What doesn't fit a
  page's height moves to the next one, a title going with what it names.
- A **block** (plan 118) draws values that belong together as one: what is between a **Block start** and a **Block
  end** (or the next title, page break or block start). A block has a name and a kind: **stat** (its first value big,
  the others small under it; stat blocks in a row: Strength with its score and its save), **table** (compact rows in
  the page's columns: the skills) or **box** (a frame). A block is never cut between two pages. A value may take a
  name of its own on the sheet ("Score").
- A character's **archetypes** (all, or one category's: its class, its spells, its gifts…) show as their names in a
  line or as a **list of entries**: each archetype's own text and each feature its level reaches, with how it's used
  (Action, Reaction…) and what it does. The same element can be placed twice: the names on the first page, the list
  on another. A hidden category shows only where a template lists it.
- What would show nothing takes no room: a list the character has nothing for, the title over it, a page left
  empty. One template serves every class.
- **Variables** decides what shows, where and in which order; **Visual** decides how it looks: the header's picture
  (face, tall, none) and values per row; the pages' columns (1 to 3), spacing, value layout (under the name, beside
  it, in boxes) and height on screen; the titles' size, colour and line; lists as cards, rows or a table, with all
  their text, a summary or names (chosen for the screen and for paper); the paper's size, margins and ink saver.
- **On screen** the header stays and the pages change under it: a tab per page, named after its title. An entry
  shown short opens whole on a click.
- **On paper** (the sheet's 🖶 Print): the same pages at the paper's size, the header on the first, the others
  starting with the name, the page's title and "2 / 3". The browser prints them or saves them as a PDF. The ink
  saver prints dark on white.
- The editor previews both: **On screen** and **On paper**.

Each element has a **value style** and a **view style**:

| Value style | Shows | For |
|-------------|-------|-----|
| **Bar** | A bar from the counter's min to its max, with its value on it (or not) | Counters (current/max), e.g. a PC's HP |
| **Number** | The exact value (`23 / 31`, or `+3`); a counter's can be a percentage or nothing | Counters and numbers |
| **Discrete** (discrete threshold) | A few icons giving a degree of information, not the value | Counters, e.g. an enemy's HP |
| **Text** | The value as text, yes/no or a list | Everything else, and the system elements |
| **Icons**, **Names**, **List** | A creature's conditions: chips (icon, level or time left), chips with their names, or a list (name, level, time, source) | Conditions |

| View style | Options | For |
|------------|---------|-----|
| Bar | **round** (a pill), **rounded** (rounded corners) or **flat** (square corners); **gradient** or not | Bar |
| Value | **None**, **Current / Max** (`23 / 31`, the default) or **Percentage** (`74%`: 0 to 100 from the min to the max, whole; never 0% above the min nor 100% below the max) | Bar, a counter's number |
| Icons | **balls**, **hearts**, **diamonds**, **squares**, **stars**, **bars** (half as wide as tall: side by side, a segmented meter); **number of icons** (1–10, default 4); **icon spacing** (0–50 px, default 5; a row wider than its room is drawn smaller); **logic** (below); **hide when full** (no icons while the value is at its max) | Discrete |
| Color | **theme** (the app's: bars green → yellow → red as they drop, red icons), **group** (the card's group color), **template** (the template's color), **player** (the token colour: its player's; several: white; none: black). Text values (and the card's name) take it too | All |
| Number color | **contrast** (black or white against the bar), **theme**, **black**, **white** | Bar, number |
| Show the name | the value's name above it, or not | All |

Values not in the players' view are never sent to players. Built-in templates follow the ruleset: on
cards, its Stage defaults (DnD Lite: PC HP as a bar, NPC HP as discrete balls, NPC initiative left out); on
sheets, its view rules. The DM view shows everything (on cards, values without a Stage default go to the
hover bottom tray), so the DM sees an enemy's exact HP while players see balls; the DM's cards mark values
players see differently. A character's controllers also see, on its sheet, what the ruleset lets them see
(their own inventory), in the region the DM view puts it. Templates made before the lists, or before
plan 57's settings (version 2: their "rounded" bars are now *round* and their "flat" ones *rounded*, so they keep their
look), are upgraded when read. Details: `../implementation/04-display-templates.md`,
`../implementation/06-template-lists-and-colors.md`, `../implementation/57-value-style-options.md`.

**Discrete threshold** (for counters; plan 57): the counter's range (min to max) is cut by breakpoints: the min,
*icons − 1* points between, the max. An icon shows for each breakpoint under the value, the min's included: above the
min there's at least one icon, at the min or below none. The element's **logic** says where the points between sit:

| Logic | Points between | Range 100, 4 icons |
|-------|----------------|--------------------|
| **Precise** | Even shares: an icon goes when its share is lost | 25, 50, 75: 4 icons at 100, 80 or 76; 3 at 75; none at 0 |
| **Full variant** (default) | Each moved by a random whole amount up to *K = int(0.4 × range / icons)* either way | 25 ± 10, 50 ± 10, 75 ± 10 |
| **Soft variant** | As Full variant, but the breakpoint at half the range stays put: for systems where half matters. There is one when the number of icons is even (4 icons: 0, 25, **50**, 75, 100); with an odd number none falls at half (3 icons: 0, 33, 67, 100), so it's Full variant | 25 ± 10, 50, 75 ± 10 |

The moves are **seeded per creature** (per instance) and value with a server secret: the same on every screen,
different between characters, and players can't work them out. **The server never sends hidden or discrete values to
players**: their payload only has the number of icons lit and how many there are, and nothing while a value hidden
when full is full. A bar or number showing a percentage or nothing sends players only the percentage. Admins always
see the real values (on hover).

**Layouts** (per tab, chosen in the Play view's ⚙ menu)

| Layout | Cards | Options |
|--------|-------|---------|
| **Grid** | Rows filling the scene's width | Flow, horizontal space, vertical space |
| **Row** | One line, left to right | Flow, horizontal space |
| **Circle** | Spread on a circle (the smallest one with cards `spacing` apart), centred in the room below the top margin | Flow, spacing |
| **Turn bar** | A bar at the top with the cards in order; the creature whose turn it is leaves the bar and shows in the centre at its **current turn card size** (50–300 %, default 170 %; smaller if the room under the bar is smaller), in the evidence card style, as if drawn, with an animation on every turn change | Horizontal space (in the bar), vertical space (between the bar and the drawn card), current turn card size |
| **Boundary** | Player characters (types marked as player characters) in a cluster in the middle of the left side, the others in one in the middle of the right side (each side: its half less the neutral zone, inside the margins). A cluster is balanced: ⌈√n⌉ columns, full rows from the top, the last row centred (1 card in the middle, 2 side by side, 3 a triangle, 4 two by two, 5 three and two); each row fills from the scene's edge inwards. A side that doesn't fit at the card size shrinks its cards, on its own (down to 25 %; a short, wide side may take fewer rows when that keeps its cards over 10 % bigger) (plan 97) | Spacing, **neutral zone** (% of the width, in the middle, with no cards; Dialog starts at 20%), **scatter** (px: each card's own random shift, from minus to plus that value on x and on y, kept on the scene, the same on every screen) |
| **Free** | The DM drags cards anywhere (positions are per tab; a dropped card stays put until the server has it); cards not placed yet start where the grid would put them | |
| **Scatter** | Each card at a random place of the room inside the margins, none over another, the same on every screen. When they don't fit, all the cards get smaller (down to 30 %), then overlap as little as they can. No order, no reordering by drag (plan 114) | Spacing, **seed** (a number, default 1234: another seed, another spread; Shuffle picks one) |

| **Standee** | Each creature's standee picture in use standing on the scene's bottom as a cutout (no frame; a picture of its own or one of the app's two silhouettes), sized by the character's height, spread over the scene's width with the same distance between them and to the edges (one: in the middle). Too many to fit: all get smaller (down to 30 %), then overlap. Each viewer's scene counts the standees that viewer has (a player's: without the hidden ones). A **status bar** runs along the bottom, over the standees' feet, with each one's values under it (the display template's **Standee** mode). No card style, card size, margins or float (plan 116) | **Total height** (% of the scene's height, for the tallest standee), **tallest character** (the height in cm that fills it; someone taller becomes the measure), **status bar height**, **negative height** (cm of every character's bottom left out of the scene: each keeps the place its height gives it and is drawn bigger in it), **crowded gap** (−50 to 50 % of a standee's width: the least distance between neighbours before they get smaller; under 0 they may overlap that much), **looking to the centre** (pictures flipped to look to the middle) In a tab ordered by group, the **group gap** (0 to 100 % of a standee's width, 50 at first) adds that much room between two neighbours of different groups, and where the scene has room to spare widens the space between two groups too (at 50 %: twice the space between two of a group more), so each group stands as a cluster. |

The scene has a **card shadow**: every card drops a shadow of the scene's size (0–80 px, default 20) and opacity
(0–100 %, default 50), set in Build under Actors Scene; it is the scene's (every tab, take and viewer), not a tab's.

Every layout also has a **top margin** (default 50 px): the space between the top of the scene (under its title
and tabs) and the first cards; the layouts that start from an edge (grid, row, boundary, free) a **sides
margin** (default 50 px) from the edges (boundary: from both edges of each side, the neutral zone's too); and every layout a **card size** (50–200 %).

Cards may **float** (plan 114): every layout but the turn bar has a **float distance** (0–60 px, default 0) and a
**float speed** (0–100 %, default 30). With both above 0, each card drifts slowly around its place, with its own
direction, reach and pace. Each browser draws its own drift: nothing about it is sent, and two screens don't show
the same one. A card stops while the pointer is over it, while it is dragged and while its menu is open; cards
don't float in Build, nor for people who asked their system for reduced motion.

**Drags stay put** (plan 114): a card, a new order, a Desktop's piece, a Panels shape, a map token or a Set that the
DM drops stays where it was dropped until the server has its last change, and a new drag starts from where it is on
screen; changes go to the server in the order they were made (`stage/held.ts`).

**Only the shown take is sent** (plan 115): the DM's Stage lists the scene's takes (name, notes, count) and holds
the content of the take being looked at; picking another take to prepare reads it. The same goes for a Desktop
Set's desktops. Players always get the live take and the live desktop only.

**Initiative flow** (grid, row, circle): **static**, cards keep their places and the current
card is highlighted; or **rotate**, the creature whose turn it is is always first (top of the circle,
first in the grid or row) and the others follow in order, so the whole arrangement turns.

**Spacing**: the space between cards; in a circle, more spacing makes a bigger circle. Every layout slider
(spacing, margins, card sizes, neutral zone, scatter) is previewed while
dragging the slider, saved on release.

**Order and turns**

- **Order** (per tab, a list): **custom** (the DM's order) or **by a variable**: any number, counter (its current
  value) or calculated variable characters have, archetypes' too (plan 38: none is named in the code; DnD Lite:
  Level, HP, Initiative, Hit dice, Weight carried…), highest first, ties in the custom order. The order tray types a
  number or a counter's current value in place; a calculated one is shown.
- The **order tray** (Play: the turn controls → "Order…") lists the tab's cards in
  order, each with **move up / move down** and its sort value (initiative) editable in place. Moving a
  card while sorted by an attribute switches to custom, keeping the order the DM sees: roll initiative,
  then adjust it for the table's rules or arrangements. "Sort by Initiative" sorts again.
- **Turn controls** (a tab option, on by default in Combat): **Start** (jump to the first), **Previous**,
  **Next**, **End**, with the round number. Defeated creatures (a counter the template marks as meaning defeat is
  at 0, plan 140: Hit Points, never spell slots) are skipped (plan 76: unless a condition keeps their
  turn, like Dying, or fires on them: the turn waits on them for the review). In the Play view they are the
  scene's *Turns* toolbar, for the DM only (placed like any toolbar: see "Set controls").
- **Conditions** (plan 76; `rulesets.md`, "Conditions"): Start, Next and End fire the cues conditions react to; what
  they do waits as **moments** on the tab, and the *Turns* toolbar shows a pill ("⚑ 2") that opens the **review**
  (Confirm, Ignore, Confirm all; a line's amount edited, halved, unticked; an ask answered). Each card's menu has
  **Conditions…** (the DM's grid: icons, recent first, a search, an ad-hoc one, ⋯ for time, level, parameters,
  source, hidden) and **Actions…** (an instance's run on its own values). Conditions show as the display template's
  @conditions element (icons, names or a list, where the template places it); a chip
  opens its tray (the DM: −/+ time, −/+ level, take off, ⋯). A value its conditions change is tinted, its hover
  the breakdown.
- The creature whose turn it is gets the **current-turn highlight**: a frame, and a "Turn" tag outside the
  card, centred above it, both in the character's **owner's colour** (its token colour: its player's; several:
  white; plan 59, was the group's). The DM's highlight is in that colour too; a character without a player shows
  them in the theme's colours (turn blue, highlight gold).
  Players see it too (unless the card is hidden from them).

**Drawing attention**

- **Highlight** one card (glow and lift).
- **Spotlight**: dim every other card, and bring the card to the middle of the scene on every screen, its
  proportions kept, at 350 % of a card, or less when the scene has no room for it 100 px from its top and bottom.
  A spotlit card isn't highlighted (stopping the spotlight leaves it as any other card), and doesn't float.
- **Standees** (plan 116): a highlighted standee gets a ray of light from the top of the scene; a spotlit one
  steps to the middle of the row at its own size, and the others fade.
- **Grab attention** on a card: every player's view moves to it.

**Feel**

Changes animate: a bar shrinks with a trailing "chip" when damage lands (and grows on healing), a
ball pops when the level drops, cards glide to their new place when rearranged or when the turn rotates,
the turn bar draws the current card to the centre, a defeated creature fades to grey. It should feel nice.

**DM value editor** (Play view): click a value, then type `15`, `-7` or `+3` (`=-7` for a negative value), or use
−X −Y **OK** +Y +X.
X is one order of magnitude below the value's scale (HP 230 → 10, HP 3300 → 100) and Y is 1; small and very
large values get friendlier steps. On an instance it changes the instance only; on any other character,
the character everywhere.

A new Actors Scene starts with the Saga template's **Actors Scene tabs** (names, layouts, which ones have turns;
DnD Lite: Exploration, Dialog, Combat). See `rulesets.md`, "Saga templates".

### Pause

The DM's Set bar starts with **⏸ Pause** (plan 58). While the live Stage is paused a badge shows at its top for
everyone ("The DM paused the game"; the DM's: "Paused: players can't act", the button highlighted ▶ **Paused** to
resume), and players and viewers can't act: no dice, pings, token moves, value changes on sheets opened from the Stage,
and no actions run (anywhere: the server refuses them, `services/stages.refuse_if_paused`). Their own pages
(characters, lore) stay theirs.

A paused game is **frozen** for them (plan 113): they keep the live Stage as it was when the pause began, whatever
the DM changes meanwhile (the scene, creatures added or removed, values on cards, any Set), on a reload and on the
live link's screen too; resuming shows it as it is. The server keeps each one's view for the pause (`live_freezes`,
`services/stages.freeze`); someone who joins during it keeps what they first see. The DM's player view shows the
Stage as it is: what they'll get on resuming. The pause **follows the live Stage**: another Stage made live during a
pause is paused too, and players get it when the DM resumes. Pages outside the Stage (a character's page) aren't
frozen.

### Players' Set bar

Players and viewers have the DM's **Set bar** too (plan 59), in the same place, with only what they may do: **⚡
Actions** (players; their Action control under it, off while paused) and the Sets with a menu for them: the **Map**
(Select: a click opens a character's sheet or a linked place; **Move**: plan a move of a token the DM lets them move,
its controls in the tool row; greyed out, saying why, when they may move none). No eye, ⚙, fold, Stages, Pause or Player
view. Toolbars the DM placed stay where they are for everyone, with what each viewer may use: the dice tray (rolling for
those who may roll, else the results), the map's Zoom toolbar (with Ping for players and the DM).

### Player view

Next to Pause, the DM's **player view** button (plan 59; plan 60: it shows whose view it is) drops down **DM**,
**Players** (what every player sees: what the live link shows) and each player (their characters, their groups'
fog). On a player view the Stage is exactly that player's, their Set bar included (Actions, the Map's Select and
Move), with one difference: the DM's player view button stays first in that bar, to switch or go back to DM. Plan 63:
its controls work as if the DM were that player: pan and zoom the map, the player's menus and tools, plan a move with
what the player knows. What they do is done as the DM (a move is made, a ping shows the DM's name, a sheet opens as the
DM sees it). Coming back to DM, the Stage is drawn afresh at its full size. It works on any Stage, live or not: the
Stages page's **Play** view is the Stage as on the Stage tab, so a Stage can be tried, and seen as its players will,
before going live.

**Tools in the Set bar** (plan 63): a Set's tools are on only while they're picked and its menu is open. Closing its
menu (the Set bar closed, another Set or control opened) takes the Set back to its first tool, so nothing out of
sight acts on a click (`SetViewProps.menuOpen`: the Map goes back to Select and ends a planned move; Panels back to
Select). Picking another map tool, or another Selection mode, ends a planned move too. Notices (a move that can't be
made, grab attention, pings) show above the Set bar.

### Panels Set

**Panels** (plan 60) frame and divide the Stage: rectangles and lines, drawn in list order, under the other Sets (a new
one goes low, see-through, with no frame). Live (and in Play) they're only shown or put away (the Set bar's eye) and catch
no clicks. In **Build** its tools are in the Set bar's menu row: **Select** (pick a shape: drag it to move it, a
rectangle's corner to resize it; ▲ ▼ bring it forward or back; Delete, or the Delete key), **＋ Rectangle** (drag) and
**＋ Line** (click its points; double-click or Enter ends it, Esc drops it). The side panel lists the shapes and sets the
picked one's look:

| Shape | Settings |
|-------|----------|
| Rectangle | Rounded corners (px); fill: Flat, Gradient (a second colour, an angle) or Radial, its colour and opacity; an effect: none, blur what's under it, frosted glass, glow, inner shadow (and its size); border thickness (0: none) and colour |
| Line | Colour, thickness, style (solid, dashed, dotted), rounded corners (px), opacity |

The shapes are the Set's settings (a Saga template carries them).

### Map Set

A Location's map (see `locations.md`) on a Stage: the map fits the Set, with its grid, its fog for each member,
the resources on its tiles, its **tokens** and the paths, regions and labels they may see. Everyone can **zoom and
pan inside the map** (wheel, the − Fit ＋ buttons of its *Zoom* toolbar, dragging once zoomed; the DM drags with
Select or Move). The map always fills the Set: its controls are toolbars. (There used to be a World map and a Local map:
they were one Set, the Map; old Local maps became Maps with players' clicks off. Its key stays `world_map`.)

The DM adds **locations** to the Set (they are its actors) and shows **one at a time**: its main option in the Set bar
(DM only, in Build and Play) is the shown location's name; it opens a picker with the Set's locations on top ("On this
map") and every other location below; picking one not on the Set adds it and shows it, for everyone. In Play, clicking a
linked location that's in the Set shows it too. Next to it, when
the map has more than one, the **layer** players see (per location; the map's first until the DM picks one); then,
after a thin line, a **token picker**: picking one focuses the DM's own view on it (players aren't moved).
After the layer picker, **Tactical** (plan 65) shows the map in 3D for everyone looking at the Set; players have their
own, for their screen (plan 66; see `locations.md`, "Tactical map").

| Setting | Options |
|---------|---------|
| Locations | Added with the resource picker; one is shown |
| **Clicking resources** | Per role (players, viewers): may they click resources on the map to open them (another map, a character's view, an item)? The DM always can |
| **Fog** | One of the Saga's **fog presets** (chips; "Edit fog presets…" opens them on the Locations page): how the fog looks, its display, style, colours and motion. See `locations.md`, "Fog presets" |
| Grid | Shown or not; in Play and for players only on known and visible tiles (never in the fog); everywhere in Build |

In Play the DM's **menu row** (the Set bar, plan 45) holds ✎ **Full editor**, the location and layer, ◎ **Grab
attention**, then the **map tools**, each opening its tools in the **tool row** under it: **Selection** (Select, Move,
Highlight), **Fog** (Reveal, Known, Hide, brush or rectangle and size, Reveal all, All known, Hide all), **Links**,
**Tokens**, **Paths**, **Regions**, **Labels** (☰ the list with eye, rename, delete; ＋ add one, selected; the selected
one's tools: see `locations.md`; a token's also **Sheet**, **Focus**, **Grab**). The same bar is the map editor's.
- **Select** (the default): click resources (open them, or show a linked location), drag the map once zoomed; a click
  on a **token** opens its menu: a character's **sheet** (with its ⚡ Actions), **Conditions…** (plan 76: the DM's
  grid; a token's conditions show as icons round its edge), **Focus on it** (the DM's view), **Grab attention** (every
  view zooms to it) and **Hide from players / Show to players**;
- **Move**: **drag tokens** (they snap to the tile they're dropped on) or the map; a click on a token (a map with
  layers) moves it to another layer, on the same tile; while dragging, an **arrow** runs from the centre of where it
  was to the centre of where it would land (everyone who sees the drag sees it too); where it would land and the
  arrow are in its owner's colour (no player: gold; plan 59);
- **Reveal / Known / Hide** (Fog): paint the fog for players, with a brush or a rectangle;
- **Highlight**: drag a brush of any size, from 1 tile (a stroke starting on a highlighted tile removes, else adds),
  or pick a region (on the tactical map too, plan 66); **On / Off** hides the highlight from everyone and keeps the tiles, outlined for the DM, to show
  again in one click; Clear;
- **Grab attention**: every view of the map takes the DM's **zoom and centre** (whatever size their Set is), and the
  Set pulses. The DM sees it happen: the button pulses, a gold frame flashes around what players now see and a notice
  says "Players now see your view" (not live: it says to make the Stage live first);
- **Full editor**: the map editor in a modal that takes the whole window (the same bar; the grid, fog, background,
  layers and pictures in its side panel; **Full screen** too).

Each viewer's **auto camera** (by Ping, plan 67) takes the view to others' drags, planned moves and characters an
action runs on (see `locations.md`, "Auto camera"); the view glides to it, as to a grab, a focus or a ping's notice.

In Play the DM sees the fog **as players do** (its look, nothing seen through: what they show). With the **Fog** tool
picked, its **edit view** instead (plan 66): no fog effect; visible tiles in colour, known ones grey, hidden ones a much
darker grey; a thick grey line where visible tiles meet known ones, a thick black line where hidden tiles meet the
others. In Build the DM sees the map through the fog (dimmed). The ⚙ menu's Grab attention shows
everyone the whole map.

**Players moving tokens** (plan 58): a token's **Moved by** (in its tools: DM only, the default; **Players**; **Its
players**: a character's players in control, an item's owners; **Anyone**: viewers too) and **When** (character tokens:
**Always** or **On its turn**: while its character, or one of its instances, is the current creature of an Actors
Scene's shown tab with its turns running, on the same Stage) let others move it on the live Stage's map. They **plan the
move** (plan 59; they no longer drag): the Map's **Move** in their Set bar, a click on the token, then tiles (each touching the last,
or a far one: the cheapest route there, around blocked tiles and through tiles they know, A*); Undo takes a step back,
**✓ Move** makes it, ✕ drops it. Everyone who sees the token along the route sees it while it's planned (in its
owner's colour, a dot per step, what it counts: "6 tiles, counts 8 · 40 ft"). Made, the token **goes along its route**
for everyone, at the Map Set's **planned moves' speed** (a setting: 1 to 10; 10 moves it at once). The DM drags tokens,
and plans too (Selection's **Plan**). Tiles' costs (blocked, 2, 3: the Movement tool, `locations.md`) show while planning.
A click on a character's token they can see opens its **sheet** (its values they may change are
clickable: DSP-37). The DM always moves every token. The server checks every move again (`SetType.act` "token.move").

**The highlight zone**, for everyone: every other tile gets much darker; the highlighted tiles keep their look,
with a splined border (as thick as a normal path, gently pulsing) around them, drawn like a region's border.

**Pings**: players and the DM (not viewers) ping a tile with **📍 Ping** in the Zoom toolbar (then click a tile;
Esc cancels) or **Alt+click**. Everyone who sees the Set (live link screens too) sees the tile glow in the pinger's
colour (Saga → User) with a thick contour, and a pin with their name, for 10 seconds. A **notice** in the screen's
top right corner ("Ana pinged") lasts as long; clicking it centres and zooms that map on the tile. Pings are live only
(nothing is stored); one member pings at most twice a second.

Players never get a location's pictures here either: the Set sends the composed picture made for their fog.

### Relationship graph Set

A graph query's result on a Stage (see `relationships.md`). No actors: the DM picks in Build **whose knowledge**
it shows (member groups; default the players' group), the query (characters, everything, around resources,
among a set with neighbours; kinds; template links; as of a date) and labels; dragging a node places it for
everyone (command `nodes.place`; "Reset layout": `nodes.reset`). Nodes show the resource's icon, else its
picture's face crop, else its initial. Its graph zooms and pans on its own, like a map. Whoever sees the Set sees those relationships
(the DM's choice, like a reveal), with resources they can't see masked. Players pan and zoom. It updates live
when relationships or resources change. In Play, its main option "What it shows…" (and ⚙) opens these settings in a
window; the settings have Delete.

### Timeline Set

The Saga's timeline on a Stage ("what happened so far"; see `events.md`): the horizontal timeline, panned and zoomed
by everyone, events' boxes shown or hidden by a click (no page to open on a Stage). The DM picks in Build **whose
knowledge** it shows (member groups; the players by default; none: everything, the DM's), the dates (from, to, or an
era), the event types, and whether events **start expanded**. Like the relationship graph Set, whoever sees the Set
sees those events. It updates live when events, sub-events, relationships or eras change. In Play, "What it shows…"
(and ⚙) opens these settings in a window; the settings have Delete.

### Desktop Set

A desk where the DM lays **pieces** for the players: **characters** (a card, Face / Full / values, or its sheet,
in the template picked: the type's default or any of its kind), **items** (an item card:
its picture, name banner and type, its first choice variable as a gem whose colour climbs with the option's place,
grey to gold, and its template's values; it tilts toward the pointer with a sheen, the top tier shimmers),
**documents** (on the page the DM turns to: ‹ n / N ›) and **pictures** (uploaded on the spot, category "Desktop
pictures", deleted with their piece).

- **Auto**: pieces in rows, in the order added, at one scale that fills the desk (cards get a bit more room), no piece
  taller than 40% of the desk (a first piece doesn't fill it). A piece dropped stays where it was dropped (no jump
  back while the server answers); its options bar sits well above it (clear of the rotate handle), or under it at the
  desk's top.
  **Free**: each keeps its place, size and angle; dragging a piece in Auto switches to Free, everything staying where
  it was, and the dragged piece comes to the front.
  **Focus**: one piece as big as fits in the middle (50 px from the top and above the row), the others in a row at
  the bottom (100 px tall in their own shapes, 50 px from the bottom, at most 50 px apart, narrowing down to
  overlapping to fit more), the focused piece's place left empty, like the Actors Scene's turn bar. The DM's **‹ ›**
  (circles at the row's ends) bring the previous or next piece, stopping at the ends; **◎ Focus** in a piece's bar
  brings that one, from any layout. Pieces are picked, not moved, resized or rotated. On a short desk the margins and
  the row shrink together (at most half its height). A piece only the DM sees isn't in focus for the players.
- The **background** (settings, a slider 0–100%, 78% by default): how opaque the desk's panel is (0: see-through, no
  frame). An **empty desk** shows nothing at all (no panel, no message) and lets clicks through, so it can stay on the
  Stage until the DM lays something on it; in Build its outline, title and a hint stay, to find it.
- The DM (Play and Build): the main options (in the Set bar) add pieces (＋ Character / Item / Document / Picture) and switch Auto /
  Free / Focus; clicking a piece gives its bar (the eye: shown to players or only to the DM, faded; Focus; a
  character's display and template; a document's pages; ✕), and in Auto and Free a corner handle to resize and one
  to rotate (Shift: 15° steps). Pieces glide to their new places.
- Places are fractions of the desk, so every screen shows the same arrangement at its size. Players only look.
- A Set holds a **list of desktops** (plan 113), each with its own pieces, arrangement, space and background.
  Players see one. The **dropdown** first in the main options (the players' marked ●, "＋ New desktop" last): in
  **Play** picking a desktop switches the players to it; in **Build** it **prepares** it (the Stage shows it, players
  keep theirs) and **Show to players** switches them. The Set's settings list them: ○ / ● show, the name edited in
  place, ▲▼, ✕ (its pieces and pictures go with it; one always stays). Adding pieces, the arrangement and the sliders
  act on the desktop shown. Switching isn't an undo step; adding, renaming, moving and deleting are. Up to 20
  desktops, 60 pieces on each.
- Showing a piece shows it to whoever sees the Set (the DM's choice, like a revealed card).
- **Temporary files** (Stage core, any Set type): an actor whose config holds `temp_file_id` owns that upload: deleting
  the actor, its Set or its Stage deletes the file; duplicating the Stage copies it.

### Dice roller

A shared dice tray with 3D dice. Its **roll types** start as the Saga template's (Template → Dice rolls; DnD Lite:
d20, Advantage, Disadvantage, d4 … d100, 2d6, Ability 4d6) and the DM changes them per Set (Build): a name, its dice
(count × d2, d4, d6, d8, d10, d12, d20, d100), how they're read (**sum**, **highest**, **lowest**, **sum above X**, **sum
below X**) and a **modifier**.

- **Who rolls** (settings): every player who sees it (the default), or some groups and members; the DM always.
  Viewers and the live link watch.
- **An action's dice** (plan 37; Saga → Settings → Actions, on by default): when an action's formula rolls dice, they're
  thrown on the live Stage's dice rollers as the action rolled them, in the dice of the character's player (else
  whoever ran it), with a result per formula on their row ("Mappy · Short rest (1d8 + 1) 5"). Not for a secret action
  (only the DM is told), nor dice the tray can't draw (a d3).
- **The tray** (a toolbar the DM places, inside the Set's bottom left by default) is a grid whose columns are the roll
  types:
  - at the bottom: **minimize** (the tray folds to one button that opens it again; it never minimizes by itself), **Roll**,
    **Ask** (the DM: a roll request, below), **Clear** (your row:
    your waiting dice and your rolls), **Clear all** (the DM: every row), the **eye** (the DM: hides the rolled 3D dice
    for everyone, the results staying; a new roll shows them again), the **spotlight** (below), then the roll-type buttons. Clicking one adds
    its dice to **your** tray, in your **colour** and **dice style** (Saga → User), at once on your screen (the dice
    added in a row reach the server, and the others' screens, together: a second after the last one, or with your
    next click on the tray); a number in a circle over it says
    how many of it you're about to roll, and clicking the number takes one back. The same roll type added again joins
    your group, read (summed) together: three clicks on d12 is "d12 ×3", one result;
  - above, the **results**: one row per roll on the Set (the latest 4; "＋N earlier" shows the rest), the roller's name
    on the left and each roll type's result in its column (its dice in small print, the counted ones in the colour);
  - over it all, the 3D dice waiting (in the band by the tray's edge: bottom, top, left or right; they're thrown from
    there), kept clear of the tray's controls; plan 63: at the end of yours, two buttons: **Roll** (as the tray's; plan
    66: on a solid background, plain over the dice) and **Call off** (your waiting dice back out; your rolls stay).
- **Roll requests** (plan 107): the DM **asks** characters for a roll: one of the roll types, maybe a character
  variable whose value is added (a number, a counter's current value, a calculated value: "Stealth"), a name, and who:
  character groups and characters (the active player party at first; the form starts from the last request, so the
  same again is two clicks). Each character gets a **prompt** at the top of the tray (also minimized): its players in
  control get a gold button ("Stealth · Thorin · 1d20 +3") and click it, whatever "who rolls" says; the DM gets every
  prompt, clicks one to roll it for its player (in that player's dice and row, "rolled by" said), and calls off a
  prompt or the whole request. The server rolls, reads the dice by the roll type and adds the character's
  **effective** value at that moment; the answer is a row like any other ("Ana · Thorin: Stealth", the total with
  "12 +3" under it). The DM may **pick what the dice land on**, for the whole request or one prompt ("→ 17" on the
  prompt): the throw lands there like any other, the pick goes to the DM's screen only, and nothing tells the players.
  A request is over once its prompts are rolled or called off. Requests are for characters, not for an encounter's
  instances.
- **Named rolls** (plan 112): a variable of a category may have named rolls (Normal, Advantage, Disadvantage: each a
  roll type, the value added or not). The ask form lists what's added by category; for such a variable the roll is
  "Their pick": the prompt shows one button per named roll this dice roller has the roll type of, and whoever rolls
  picks (the row says which: "Thorin: Perception (Advantage)"). The DM can still name the roll type instead. A sheet
  opened on a Stage with a Dice roller marks those values: a click offers the rolls, a pick throws it on the Dice
  roller for that character (its players in control, or the DM) and closes the sheet.
- **A roll is a character's** (plan 120): next to Roll, **as** picks who rolls: one of the characters the member
  controls (the first by default; none: themself), and for the DM themself or any character. The row, the
  spotlight and every other place a roll names its maker say the character (by the name players see); who threw it
  is the row's tooltip. On a sheet every value with rolls is clicked to roll it (one that can be changed too: its
  editor with the rolls under it), and a block's name lists the rolls of all its values. The DM on a player's
  character asks instead: the click makes a roll request for that character, which waits in the tray.
- **The spotlight** (plans 107, 146): how every screen marks the rolled dice, in the mode the DM picks from its
  button in the tray (the modes stack over it): **Disabled**; **Names**: each pool of dice names whoever rolled
  it, once per roller, by one of their dice, never on a die nor on another name, in their colour with its outline,
  and a line in that colour (with the same outline) ties each die to its name, never drawn over a die or a name
  (with Roll over the character on, a die whose character has a card on the Stage is tied to the card instead,
  and isn't named);
  **SpotRing**: and a ring of light around the rolled dice (dice close together share one); **FullSpot**: and the
  whole Stage dark under the dice (they stay bright). It is drawn under the Set bar and the toolbars, never in the
  way of a click, on every screen that shows the Set, the live link's too. The mode stays, roll after roll, and
  shows while there are rolled dice to see; players have no button for it.
- **Your preparation is yours**: players get only their own waiting dice (the DM gets everyone's, to pick values);
  **Roll** throws only yours. Several members can have dice waiting and rolled at once.
- **Rolls stay** on the Set (a row and their dice) until their roller clears their row, or the DM clears every row; at
  most 12 rolls (60 dice): the oldest go. New throws bounce off the dice already there. **Clicking a rolled die** hides
  it for whoever clicked (the DM or a player; kept in their browser; new throws don't bounce off it for them). The Set
  can be **transparent**, and unless dice are waiting in the tray it lets clicks through to what's under it; rolled dice
  still catch their own clicks (a click over the Set is checked against them first), and its tray always works (Set
  contract: `passThrough` may depend on the Set's content).
- The throw: the dice fly up, bounce off the Set's edges, each other and the resting dice, tumble and land flat, their
  value face up and its number upright on the screen (a d4 is a **crystal**: a square prism with pointed ends, lying on a
  long face with its value on the long face on top, across the screen; a **d2** is a **coin**, 1 and 2 on its faces; a
  d6's numbers are square to its edges). The camera looks straight
  down with a narrow view, so dice at the edges show their top, not their sides. Screens with the same Set size and
  tray see the same throw (a seed from the server; dice/physics.ts), and every screen the same numbers; rolls already
  there when a screen opens rest where they are. A roll's results show once its dice land.
- **Speed and size** (the Set's settings, sliders): the throw runs from half to five times its first speed (2× by
  default); the last step is **Instant** (the dice appear landed). Dice size: 60% to 180%.
- **Roll over the character** (plan 147; the Set's setting, on at first): the dice of a roll made as a character
  (from the tray, a roll request or an action run on it) are thrown at its card in an Actors Scene on the Stage and
  stay by it, so nobody has to look for whose they are. They land **beside the card**: under it when its scene has
  room there on no other card, else over it, on its left, on its right; with no room beside it, on the card (a
  standee: in one row with the other standees' dice, over the tallest one's head (or as high as the scene goes), and only with no room there about the middle of its picture). The zone is the card's size and grows for a large pool. A roll with no
  character, or whose character has no card under the Dice roller, is thrown as ever.
- **A hidden character rolls for the DM** (plan 148): when a character's cards on the Stage are all hidden from
  players, its rolls (dice and results) reach only the DM and the character's own player.
- **An action's dice** show in the tray as a table: who, the result, then the action, its formula and its dice.
  The tray shows every row; "Only the latest" folds it to the last few.
- **The DM's pick**: clicking a waiting die (the DM, anyone's) opens its faces: the pick is where it lands (or "Let it roll").
  Players never see the pick, nor that there was one; the DM sees a small gold dot on the die and (plan 63) the
  number picked over it.
- The server draws the values (honouring picks) and reads the results (`domain/dice.py`); the frontend lands each die
  on its value. A d100 is two d10s (tens and units).
- Members act on Sets through the Set contract's `act` (route `POST /sets/{id}/act`): players and the DM, on the live
  Stage's Sets they see (the DM anywhere); a type decides its acts.

**Dice styles** (each in the member's colour; 34), grouped by context (Saga → User picks a group, then a style in it; the
group is only the picker's):
- **Classic**: Minimalist (default: glossy, rounded, numbers in a readable complementary colour), Glass (clear, tinted
  with the colour, see-through; solid numbers in the colour), Jelly (a glossy gel: smoky shades of the colour, glowing
  sparkles; numbers in its complement), Neon (matte black; the edges and a rim inside each face glow in a shade of the
  colour, its hue turned 90°, the numbers in the colour).
- **Regal** (a blend of materials: a satin-matte lacquer of the colour, the filigree and the edges polished metal):
  Noble (gold, gold numbers), Aristocrat (silver, silver numbers), Guild (metal in the colour's complement, numbers to
  match).
- **Metal** (metal of the colour; numbers cut in, black or white): Matte (a diffuse sheen), Satin (a soft lustre),
  Polished (a near mirror), Hammered (dimples catching the light), Brushed (fine streaks), Rusted (raised, rough rust
  eating it); and Carbon fiber (a twill of tows in the colour under a soft resin coat).
- **Natural**: Raw wood, Polished wood (clear coat), Nature (dark earth wound with raised roots of the colour;
  cream numbers), Bone (carved ivory with scrimshaw in the colour; sepia numbers).
- **Gems**: Marble (polished, the colour pale with dark veins; black or white numbers), Granite (polished,
  flecked with the colour, black and white), Agate (glossy bands in shades of the colour), Charoite (swirls of silky
  fibres in shades of the colour, white and black streaks, a sheen as it turns), Amber (low-contrast flows of the
  colour, almost see-through, lit from inside, tiny bubbles), Crystal (a cut stone: reflective facets that flash as it
  turns; no lines between facets, polished edges that draw its shape), Iridescent (a beetle's shell: the colour turning
  to other hues as it turns away, glowing sparkles).
- **Folk**: Elven (black or white against the colour, slender; runes of the colour written along each face's edges,
  numbers in the colour), Dwarven (iron, thick bevels, rivets), Gnomish (copper clockwork, gears and rivets raised,
  numbers glowing in the colour), Orcish (a hacked lump of mottled hide in the colour, gouged, splashed with fresh
  liquid in its complement: wet, glossy, spikes flung out, drips running down, droplets; over old dried stains; the
  splashes run over faces and edges; black or white hacked numbers).
- **Arcane**: Ember (black stone, cracks glowing in the colour's complement, numbers glowing in the colour), Hellish
  (very dark purple marble, satin, its veins cracks glowing in the colour turned 90°; glowing numbers in a patch clear
  of cracks), Fire (a charred body, each face burning from its bottom edge with tongues of flame in the colour that
  climb towards its number's top, hotter to white at their cores, still; embers; white-hot numbers in a patch the flames
  leave clear), Hex (a wizard's die: the colour turned 90° at half its brightness; on each face a glowing seal in the
  turned colour, in from the edges: a double frame, a circle touching it with a second inside and runic marks between,
  corner seals of triangles and ringed dots; numbers glowing in the colour), Cosmic (deep space:
  nebulae of the colour and stars; glowing numbers).

Each member's **Performance** settings (Saga → User, their screen only, both off at first): **turn off dice
animations** (rolls show where they land, the tray's dice stay still, the scene draws only when something changes) and
**simplify dice visuals** (everyone's dice as plain 3D dice in their roller's colour, without styles).

The metals, Carbon fiber, Amber, Crystal, Charoite, Iridescent, Hellish, Fire, Orcish, Jelly and Cosmic are **continuous**: one material
over faces, edges and corners, worked out for each point from where it is on the die (`dice/surfaces.ts`); the other
styles are painted face by face, their edges plain.

The lighting stays soft so light styles read, and the reflected room is
tilted so glossy tops seen from above don't wash out. Numbers always reach a readable contrast (`color/theory.ts`),
are **never glossy** (masks take them out of every shine: fully rough, no metal, clear coat, sheen or iridescence, and
no specular at all: no highlight lands on them), are **debossed** (cut into the surface: sunk in the normal map, their
inner edge in shade; hard on Polished wood, not on Elven or glowing numbers) and glow a little on their own (fully on
Ember, Neon and Hellish). Light numbers on busy or dark surfaces get an outline that darkens the surface under it by
half (not a painted line).

### EFX Sets

**EFX - Far background**, **EFX - Near background** and **EFX - Foreground**: the Stage's
environment (see `efx.md`). They're connected: the Stage has one environment and each layer Set shows its layer of
it. Layer Sets fill their box, let every click through (contract: `passThrough`, `fullBleed`) and go to the back
(far, near) or the front (fore) when added (backend `SetType.depth`, `backdrop`, `default_transparent`,
`default_screen`). Switching the environment and the layers is the Stage's **EFX control** in the Set bar (EFX
Controls was a Set until plan 33).

### EFX - Actions

(Plans 122, 139, 141.) What is **done** on the live Stage shows here to everyone for a moment, then goes: a spell cast
from a sheet, and every action run on a character, one of its instances or a group (not the ones only the DM is
told about). Like the EFX layers it fills the screen, is transparent and lets every click through. They show one at
a time, in order; a browser that arrives doesn't replay what already happened.

Each is of a **kind** (the template's: spell-like, ability-like, common, system; `rulesets.md`, "Using abilities"),
and the DM building the Stage sets each kind up on its own:

- **Display**: not shown; **on the character** (its card in the Actors Scene, over a dark film, or its standee, with no film: a standee is a cutout; with no
  card on the Stage, the middle); or **full screen** (the middle of the Set).
- **Style**: the spell's **sigil** (spells), **simplified** (plan 141: the action effect attached to what was done,
  `efx.md`, "Action effects": played on the card of every character it was done by, all at once), or **info
  only** (its name, who, a short note of its own). They cascade:
  what has no sigil is simplified, what has no effect attached shows in words. The Stage sets no effect up; the
  film behind one is the kind's, like the other styles'.
- What is shown is always a **character's** action. A **group's action shows nothing itself** (plan 144): each
  character action it triggers (a party's rest: each character's own rest) is shown as that action's kind is set
  up, once, for all the characters it ran on together (on each one's card, or once in the middle). Where the kind
  shows on the character, it shows only on the characters that are on the Stage: with none of them there, nothing
  shows (plan 145).
- Its words are in the colour of whoever did it, with that colour's outline (`ux.md`, "Text in a colour").
- A sigil may be **animated** (drawn stroke by stroke in so many seconds, glowing, with lights drifting around it)
  or still, with who cast it and what in words under it.
- How dark the film is, how long it stays, its size in the middle.

Spells start on the character as sigils, abilities on the character in words, common actions in the middle in
words, system ones not shown. **Test** shows one of a kind with its settings; **Clear** takes away what is showing;
**Delete** removes the Set. Sigils are drawn by the spellbook's sigil player. Other Set types can show what is done
too: it reaches every Set of the live Stage through `SetType.ability_used`.

### Next types (to be detailed)

| Type | What it shows | Actors |
|------|---------------|--------|
| Image | A single image (handout, portrait, scene) | None |

Later candidates: text/document, timer, dice results.

## Undo

Plan 75. Every change made on a Stage can be taken back by the DM, without losing what happened since.

- **Two stacks per Stage**, kept on the server: **Play** (what happens at the table) and **Build** (the Stage's
  making); play never reaches back into the prep work. The last 50 steps each. The DM's (Saga admins: several DMs
  share it); players and viewers have none.
- **A step** is one command that changes things on that Stage, by anyone: values typed on cards and sheets, counters,
  items used, actions run (one step with all their changes), turns and the order, cards shown or hidden, tabs, a
  Set's eye, the map's tokens and fog changed from the Set, players' moves, Desktop pieces; in Build, Sets added,
  moved, resized, deleted and their settings, actors placed and removed, the Stage's layout and controls. Each says
  who did what ("Ana ran Second Wind on Thorin", "Goblin 2: HP 7 → 2"). Not steps: where people look (views, the
  tactical camera, grab attention), pings, the highlight, the active tab or shown location, which Stage is live,
  pause, EFX switched, dice thrown. A new step clears Redo.
- **↶ ↷** in the DM's Set bar (after Pause and the player view; Play's stack in Play, Build's in Build), Ctrl/Cmd+Z,
  Ctrl/Cmd+Shift+Z or Ctrl+Y; their tooltips name the step; a notice says what was undone and what was kept, with
  Redo. An action's notice (and the DM's own action result) has **Undo**: that step, even with others after it.
- **What it puts back**: numbers and counters by the opposite of what actually changed, from what's there now (a
  counter's current within its min and max: undoing "−4" on a Thorin who took 3 more since gives back the 4; undoing a
  long rest that set his HP from 6 to 20, after he took 4, gives 2); things added go whatever happened to them since,
  things removed come back as they were (a card with its instance values; not if one with its id is there again);
  everything else only where it's still as the step left it (the fog tile by tile); what changed since is kept and
  named in the notice. Redo by the same rules. Dice stay rolled.
- A step keeps what it deleted (rows as they were); an actor's temporary upload stays until its step leaves the stack.
- **How**: the browser says which Stage (and Play or Build) each request comes from; while a step runs, every row it
  touches is kept as it was and as it is after (services/undo.py); undoing works them back by domain/undo.py's rules.
  Set types only name their steps (`SetType.step_commands`, `step_acts`).

## Real-time

- Stage edits by the DM reach players live.
- A player who connects or reconnects receives the full current state of the live Stage (filtered).
- Switching the live Stage replaces the player's view.
