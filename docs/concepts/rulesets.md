# Rulesets

SagaCraft is system-agnostic. Everything specific to a game system lives in a **Ruleset**: a data
definition the app loads. Code never hard-codes "Hit Points", "Initiative" or "NPC".

**A ruleset defines the Saga's resources**: what kinds of things exist in the world, what data each one
carries, who can see and edit that data, and the structural references between them.

Free, narrative **relationships** ("A killed B") are *not* part of the ruleset: users create them. See
`relationships.md`. Events and calendars are in `events.md`.

## Resources

A **resource** is any thing in a Saga that the ruleset describes. Every resource has a **kind**.
The first kinds:

| Kind | Examples | References typical of the kind |
|------|----------|-----------------------------------|
| **Document** | Letter, book, handout: pages of text or pictures | Mentions other resources; attached to any resource |
| **Character** | Player character, NPC, monster | Controlled by members; has an inventory of Items; is at a Location |
| **Location** | World, region, city, tavern, room | Contains other Locations (this builds the world map) |
| **Item** | Sword, potion, key, treasure | Held in a Character's inventory or found at a Location |
| **Event** | Battle, festival, death, discovery | Has a date, involved resources and sub-events (see `events.md`) |

More kinds may come later (e.g. Faction, Quest): see open points.

The app knows how to handle each kind as a whole (documents show their content, locations nest,
items go in inventories). The ruleset decides what's *inside* each kind.

> Note: "resource" used to mean a counter like HP in earlier drafts. HP is now an **attribute** of a
> Character, of the **counter** attribute type.

## Types and subtypes

Under each kind, the ruleset defines **types**, which can have **subtypes**:

```
Character
├── Player     (pc: player characters)
├── DM         (dm)
└── NPC        (npc: new ones instanceable)
```

- A subtype **inherits** its parent's attributes and can add its own.
- Types can share attributes (defined on the parent) or have their own (defined on the subtype).
- Every resource in a Saga is of one type (e.g. "Thorin" is a PC, the Goblin is an NPC).
- A character type also says whether its characters are **player characters** (the players' side) and whether new
  ones are **instanceable** (`"player"`, `"instanceable"`). Characters are organized by type (the Characters page's
  sections, display defaults); until plan 40 a Saga's **categories** did that, each based on a type, and were merged
  into the types. See `characters.md`.

## Saga templates

A ruleset is the core of a **Saga template**: what a Saga is built on. A Saga template holds:

| Part | What | Applies |
|------|------|---------|
| **Character variables** | The attributes every character has (HP, level...) and each character type's own (Player, NPC...) | Live: the Saga's forms, sheets and Stages read them |
| **Item variables** | The attributes every item has (rarity, value, weight...) and each **item type**'s own (weapon: damage) | Live |
| **Document and location variables** | Details on documents and locations (their pages and maps are the app's) | Live |
| **Who sees what, per type** | A type can change who sees a shared variable (NPC HP hidden from players) | Live |
| **Character types** | Player, DM, NPC...: their own variables, player characters or not, new ones instanceable or not (see `characters.md`) | Live (Template → Characters → Types) |
| **Character and item templates** | The display templates: how characters (cards, sheets) and items (their sheet) look | When a Saga is made; then the DM's (Saga → Template → Characters / Items → Display templates) |
| **Starting groups** | The character groups a new Saga starts with (DnD Lite: Player Party, Enemy); an export takes the Saga's groups, without their characters | When a Saga is made; then the DM's (Characters → Groups) |
| **Actors Scene tabs** | The tabs a new Actors Scene starts with: names, layouts, which has turns (not the layouts' settings) | Each new Actors Scene |
| **Dice rolls** | The roll types a new Dice roller starts with: name, dice, how they're read, modifier (none: d4 to d100) | Each new Dice roller |
| **Turn order** | The character number turns follow (DnD Lite: initiative) | Each new Actors Scene |
| **Fog presets** | How map Sets draw the fog (see `locations.md`) | When a Saga is made; then the DM's (Locations → Fog presets) |
| **New maps** (plan 94) | A new location's map: the grid's two looks (on top of the map, over the terrain: shown, colour, opacity, line width, style, glow) and the tactical map's look and height scale; the app's where it's silent | Each new map (Template → Locations → New maps); maps that exist keep theirs |
| **Map weathers** (plan 94) | World and local maps' weathers, as EFX environments of those kinds: a Saga's first ones (the app's presets only for a kind the file doesn't bring) | When a Saga is made; then the DM's (EFX → Map weather) |
| **EFX environments** (plan 41) | Skies, landscapes, weather for Stages (see `efx.md`), without uploaded pictures | When a Saga is made; then the DM's (EFX) |
| **Stages** (plan 41) | The Stages, each with its layout, environment, controls and Sets: each Set's place, layer, toolbars, who sees it and settings, with nothing put on it | When a Saga is made; then the DM's (Stages) |

Kept small on purpose: what a system or a narrative style needs, nothing a DM would tune every session.

**Every Saga has its own copy**, made when the Saga is (plan 41): changes on the **Template** page (DM only) apply to
the Saga at once, and a built-in template changing never changes a Saga that exists. (Before plan 41 a Saga read its
built-in file until its first change; the migration gave those Sagas a copy of DnD Lite 0.4.0, kept in
`rulesets/archive/`.)

A Saga is its settings (Saga → Settings, members), its template and its content. A template file holds the template
and what the Saga set up to play (the parts applied "when a Saga is made" above: the "extras", `services/
template_extras.py`), never the content: characters, items, documents, locations, relationships, events, pictures,
what was put on Sets (cards, Desktop pieces, map tokens, rolls), turns, the live Stage. Settings that point to the
Saga's own things go by name (member groups: the default ones by key; display templates, fog presets, environments).
Each Set type says which of its settings go (`SetType.template_settings`; `template_config` turns ids into names,
`config_from_template` back, checking each setting as the DM's change: a bad one stays at its default).

### The Template page

The **Template** section of the **Saga** page (DM), next to Members.

- One tab per kind (**Characters**, **Items**, **Documents**, **Locations**, **Events**), then **Groups**,
  **Archetypes**, **Actions** and **Starting content**.
- Every kind has sub-tabs (plan 38): **Variables** and **Types**; **Characters** and **Items** also **Display
  templates** (the kind's defaults, one per type, and catalog; a tab of its own in plan 34). Item types were called
  "item categories" until plan 39; character categories were merged into the types in plan 40. **Types**: the list
  on the left, the type picked on the right with room for each field: name, plural, what can happen to one in events,
  delete while unused (never the last); character types also **player characters** and **new ones instanceable**.
  The Characters page's **Types** button opens the character types. Their own variables stay in Variables, where
  they're only picked.
- A kind's **Variables** (plan 38): on top, **whose variables**: *every …* (the shared ones) or one of its types
  (item types, character types...); below, that one list (＋ add; for a type, also who sees each shared variable
  for it) and, on the right, the variable being edited. Types are added, named and deleted in the kind's **Types**
  sub-tab. Which display template a type uses is set in Display templates only.
- A **variable**: name, **who sees it** and **who edits it** (the DM always; players, viewers, and for characters
  "its players", the controllers), its starting value, a choice's options, its order. Lists sort by any number,
  counter or calculated variable (plan 38): there's no "sortable" flag to set any more.
  New variables are text, long text, number, yes/no, choice or counter; the key (how values are stored) is made
  from the name and never changes, nor does the type. A counter's starting value has a **min** (0 unless set) and a
  **max** (plan 40): its current value always stays between them (see "Attribute types"). A character counter may
  be marked **at 0, the creature is defeated** (plan 140; Hit Points in the built-in templates): only marked
  counters put the skull on a card and skip its turn; a template with none marked counts its first counter.
- Deleting a variable keeps the values already saved (hidden; they come back if a variable with the key returns).
  The app's own variables (a name, a character's players, a location's "part of") can't be deleted. A type can't
  be deleted while resources use it.
- **Groups** (a tab): the variables every group of characters has (`group_attributes`: a party's shared gold...),
  edited like a kind's shared variables; groups have no types, and since groups are the DM's, who sees and edits them
  isn't asked (players and viewers see, admins edit, kept for later). DnD Lite has *Shared gold* (a number). Each
  group's values are set in its editor (Characters → Groups; see `characters.md`).
- **Starting content**: Actors Scene tabs, turn order, dice rolls; and **Goes with an export**: links to what the Saga
  set up (its Stages, EFX environments, character groups, display templates, fog presets), with their counts. The
  starting groups are no longer a list of their own (plan 41): an export takes the Saga's groups.

### Modules and packs

A template may be bigger than one table needs (plan 121). It names **modules**, and its archetype categories,
archetypes, actions, conditions, creation choices and guidance themes may each belong to one; the rest is its core.
The Saga's admins turn modules on and off in Template › Modules: a Saga plays only with what is on, and its template
keeps the rest for when it comes back. A module may require others, and may ask for a declaration before it goes on.
Importing a template turns on its modules that hold what the Saga's characters already have, and says which.

A **pack** is a big list of archetypes the app keeps once (`backend/sagacraft/packs/`), such as the D&D spells: a
template reads it instead of holding a copy, its entries come in with the modules they belong to, and browsers load
it once per version.

**DnD Basic** is the built-in template made this way: the light D&D chassis as core, then D&D classes (resource
trackers: slots, rages, ki...), one module per spell book, and Twilight Interview. Its generator is
`backend/scripts/build_dnd_basic_template.py`; the spell pack's, `backend/scripts/build_spell_pack.py`.

### Export and import

A Saga template is a JSON file (`"format": "sagacraft.saga_template"`), to keep and share. A file holds the
template's **four parts** apart, any of them (plan 99, `domain/template_parts.py`), and may carry a fifth, its
**pictures** (plan 110):

| Part | What it is | Holds |
|------|------------|-------|
| **rules** | What things are | The kinds' variables and types, groups' variables, archetypes and their categories, character creation, rounding |
| **game** | What happens in play, and who may | Actions, conditions, movement on maps, who sees and edits each variable (`access`) |
| **display** | How things look | Display templates (and which type each is the default for) |
| **starting** | What a new Saga starts with | Starting groups, Actors Scene tabs, dice rolls, the calendar, new maps' looks, fog presets, EFX environments, Stages |
| **art** (optional) | The pictures the rules show | The pictures of archetypes and guidance themes, inside the file |

- **Export** (Template page): a window with the parts ticked; the file carries the ticked ones. **Pictures** says
  how many and how big, and goes only with the rules.
- **A new Saga from a file**: a system admin picks a built-in template or uploads a file when creating a Saga.
  The Saga starts with everything in it.
- **Import into a Saga** (Template page): a window says what each part of the file holds, in numbers, and the DM
  picks what each does: **Skip** (the Saga's stays), **Add** (the Saga keeps what it has and gets what it lacks, by
  key or name) or **Replace** (the file's takes its place). It opens on rules and game replacing, display and starting
  content adding. The result is checked whole before anything changes: a choice that wouldn't work says why (an
  action that needs a variable the Saga wouldn't have; a type in use that would go).
- **Import a built-in template** (plan 104): the same window on one of the built-in templates, picked from a dropdown
  beside Import: to switch system, add another template's archetypes and actions, or take the built-in's newer version.
- A Saga keeps its template as one flat document; flat files (format versions 1 and 2) are still read. A file from
  before plan 40 has its categories turned into character types first.
- **Pictures** (plan 110, `domain/template_art.py`, `services/template_art.py`). In a Saga, an archetype's or a
  theme's `picture` is one of the Saga's uploads (`{"file_id": 12}`), set in the template's editors. In a file it
  names a picture of the art part by a key (`{"art": "werewolf"}`), and the art part holds the picture itself in
  base64: a file with pictures can be written by hand, and one picture can serve several things. On import
  Pictures is **Skip** (what comes in has no pictures) or **Add**: each picture the Saga's new template names
  becomes an upload of the Saga, checked as any upload is, and what the Saga already has of the same key without a
  picture gets the file's. A picture that is broken or over the upload limits is left out and named in the result.
  A new Saga from a file or a built-in gets its pictures the same way. A file carries at most 300 pictures and
  40 MB of them.

```json
{
  "format": "sagacraft.saga_template", "format_version": 3,
  "key": "dnd_lite", "name": "Simple Example", "version": "0.8.0", "description": "...",
  "parts": {
    "rules": {"kinds": {"character": {"attributes": [...], "types": {"pc": {"name": "Player", "player": true, ...}}}, "item": {...}},
              "archetype_categories": [...], "archetypes": [...], "creation": {...}},
    "game": {"actions": [...], "conditions": [...], "movement": {...},
             "access": {"kinds": {"character": {"attributes": {"hp": {"view": [...], "edit": [...]}}}}}},
    "display": {"display_templates": [{"name": "Player character", "kind": "character", "config": {...}, "for_types": ["pc"]}]},
    "starting": {"starting": {"groups": [...], "turn_order": "initiative", "actors_tabs": [...]},
                 "fog_presets": [...], "environments": [...], "stages": [...]},
    "art": {"pictures": {"werewolf": {"type": "image/webp", "data": "<base64>"}}}
  }
}
```

### Actions

The Saga template defines **actions** (`actions`): rules that spend some values and give others, run in one click
(a short rest spends a hit die and gives back HP; a party's long rest eats a ration and runs every member's long
rest). They're light tracking: the table still plays (see `../vision.md`); an amount can roll dice, but the table
keeps its own rolls for everything else.

- **On** characters, items or groups (characters and items: optionally only some types), and **who runs it**:
  *its players* (a character's players in control; an item's owner's; a group's characters'), *its party's players*,
  *any player*, *only the DM*. The DM can always run an action; viewers never.
- **Notify** (plan 34): who is told it ran. *Who ran it* (the default: they see the result; the DM is told too),
  *Only the DM* (a secret: a player who runs it learns only that it went to the DM), *Everyone*. The others get a
  **notice** (bottom right, 10 s): "Ana ran Second Wind on Thorin" and how many changes and rolls each may see,
  with its buttons at its top right: Undo (the DM), More (the changes and rolls, line by line) and Close.
- **Costs**: where from, a variable, an amount; *spent* (else only checked) and *needed* (not enough: it doesn't
  run; not needed: it takes what there is, never under 0, a counter never under its min).
- **Changes** (plan 37; were *gains*): where to, a variable, what it does (**Add**: a counter never passes its
  maximum; **Remove**: never below 0, a counter never below its min; **Set to**: a counter between its min and its
  maximum) and an amount. Actions written with
  gains (older templates and files) read as changes that add.
- An **amount** is **Fixed** (a number), **Max** (adding to a counter fills it; setting it: its maximum) or a **Formula** (plan 33): the
  calculated variables' language plus **dice**: `2d6`, `d20`, `level d20` (a d20 per level), e.g. "level d20 + int".
  Its variables are the thing the line is on (a cost's source, a change's target); it's never below 0; the server rolls
  each time the action runs, and the result lists the rolls (the DM all; a player those on their characters, their
  items and groups). With Saga → Settings → Actions on (the default; plan 37), the dice are also thrown on the live
  Stage's dice roller, in the dice of the character's player (`stages.md`, "Dice roller"); a secret action's never are.
- **Then** (triggers): another action, on itself, its party, or each of a group's characters, optionally without
  its costs, changes or own triggers.

Where values come from or go: on a character, *itself* or *its party*; on an item, *itself*, *its owner* (the
character holding it) or *its owner's party*; on a group, *itself* or *each of its characters* (an instanceable
character: each of its **instances** that came with the group, on any Stage, their own values changing; with none,
the character itself; plan 37). A character's
**party** is the active player party it's in, else its first player party, else its first group. Values are numbers
and counters (a counter's current value); group values are the group variables.

Running an action is one change: everything, or nothing (a needed cost short: refused, saying what's missing).
A loop (an action triggering itself on the same thing) stops; chains go at most 8 deep. The result lists the
changes the member may see. They run from the character and item editors' **Actions** tab, the group editor or a
group card, a character sheet's **Actions** (an instance's sheet has none: actions change the character), and the
Stage's **Action control** (the DM's Set bar; players' live Stage: see `stages.md`).

**Template › Actions** is a page of action cards, filtered (search, what it's on, a type, who runs it); ＋ New action
names one; a card opens its window: **Settings** (name, description, types, who runs it) and **Mechanics** (costs,
changes, then; amounts with the formula builder: dice, the thing's variables, operators).
**World actions** (a day passes, a season turns) are later. See `../implementation/30-actions-and-calculated-variables.md`.

### Archetypes

What a character is besides its type: a race, a class, a talent... (plan 33). The Saga template names the
**categories** (`archetype_categories`: Race, Class, Talent) and the **archetypes** (`archetypes`), each in a
category, with **levels** (1 to 30; 1: no number shown) and **variables, each coming at a level** (text, long text,
numbers, yes/no, choices, counters). A character with "Warrior 4" has the Warrior's variables of levels 1 to 4. They
are character variables (one key across the types and archetypes): actions, formulas and display templates use them.
A character's archetypes are listed on it (`[{key, level}]`); the server works out a character's variables from its
type and its archetypes (`Ruleset.def_for`). See `characters.md` and `../implementation/33-improvements.md`.

A category may have a **colour** (plan 141: `color`; an archetype may say its own, `data.color`): "the colour of
what was used", which an action effect's layer may take (`efx.md`, "Action effects"). The colour of a category a
pack brings is the Saga's own, kept beside its categories (`category_colors`).

A variable may **change at later levels** of its archetype: it lists only the levels where it changes and its value
there (`by_level`; a counter: its max). A Battle Master's superiority dice are one counter: 4 at level 3, 5 at 7, 6
at 15. When a character's archetype level crosses a change, the server sets the new value (a counter's current moves
with its max: what was spent stays spent); between changes, the DM's own edits stay. Template › Archetypes shows it
all in each archetype's **Progression** table (levels × variables).

A category may say what is **shown of its archetypes' own data** with their rules (plan 124): `facts`, up to 8 data
keys each with the name it is shown under (a spell's casting time, range, components, duration), and `sigil`, the
data key holding what a sigil is drawn from (`sigils.md`). Nothing in code names those fields: the D&D spells pack
declares them.

A category may also say what a **long list of its archetypes is narrowed by** (plan 126): `filters`, up to 6 data
keys, each with its name and, for values that read better as words, their names
(`{"key": "level", "name": "Level", "names": {"0": "Cantrip"}}`). Where a character chooses among many of them (the
spells of a class), the list gets one choice per filter beside its search, offering the values the options have
(numbers in order), and says how many are left. A data value may be a list (plan 133): the filter offers each of
its values, and an archetype is kept when the chosen one is among its own. The spells pack names level, school,
purpose and essence (what the spell's sigil draws: "Damage", "Fire") and book.

A category may name the data its **lists are ordered by** (plan 129): `order`, one data key (`"order": "level"`).
A sheet's list of that category and the builder's list of options are then in that order (numbers before words),
and by name within it: a character's spells read cantrips first, then level by level.

### Building characters

A template can describe a whole character of its system (plan 100, `domain/build.py`), with blocks, never code:

- An archetype's **rules**: its text (Markdown) and **features** by level (words: what it gives), **tags**, a
  **cost** (points a level), how it's used (a label), what it **requires** (another archetype at a level, one of
  several, a number at least), its **bonuses** (a number or a formula added to a number or a counter's maximum, from
  a level), the archetypes that **come with it**, its **choices**, and a **picture** (plan 110: shown on the
  builder's options and in the character's Features; a theme has one too).
- A **choice** (slot) opens at a level of its archetype: so many picks, or points to spend on costs (more at later
  levels), from categories (with a tag, when asked) or named archetypes. It may be optional, add to what the
  character has from elsewhere (more ranks of a free one), or only raise what it has (expertise in a skill).
- **Creation** (`creation`): the choices every character makes (a class, a background), how **scores** are generated
  (a set to place, points to spend, typed in, or **rolled in the app**: so many dice, the highest kept, sets to
  pick from, placed freely or as they fell; `base`: what the variables hold before) and what a character's
  **level** is (the levels it has in named choices, added up; none: a game without levels). It names the
  **character types built this way** (`types`, plan 113; none named: every type): a character of another type (an
  NPC, a monster) has no Build tab, its values typed and its archetypes given by hand (`Ruleset.creation_for`).
  DnD Basic builds players' characters only.
- A category may be **off the sheet**: its archetypes show in numbers, not in the list of what the character is
  (skills, score increases).
- A character keeps its **build** (its picks by choice, its scores, what the DM gave by hand). The server works it
  out: the archetypes it gives, each open choice with its options and why one isn't allowed, and what's wrong (an
  **error**) or left to choose (a **todo**). The DM may save a character that breaks rules; a player may not.
  Bonuses are added into the stored values (the build remembers what it added), so everything else reads plain
  numbers.
- A rule the blocks can't say is its archetype's text, and the table applies it.
- **Guidance** (`guidance`, plan 109): **themes** a player picks from ("I want to be a…"), each with the tags it
  likes, a **plan** (archetypes in the order it takes them, with a why: a ready-made build) and the scores it
  suggests; and the words for tags. Archetypes fit a theme by their tags. It's advice: the builder orders and marks
  options by it and can fill a build from a plan, taking only what the rules allow. Template → Guidance edits it.

DnD Basic's **Twilight Interview** module (plan 102) is the user's *Twilight Interview* book this way. The module
is made from a file generated from the book (`backend/scripts/build_twinterview_template.py`, kept in
`rulesets/archive/dnd_twinterview_lite.json`: not offered as a template): change the generator, never the JSON.
Its guidance (31 themes with plans) comes from the files in `backend/scripts/twinterview_guidance_data/`.
Its abilities and skills are lists of members; ability checks, saves and skills are variable categories with the
d20's named rolls.
Its classes' and lineages' pictures are the book's own art, put in the file's art part by
`backend/scripts/twinterview_art.py`.

### Movement rules

Plan 62. Set rules for world and local maps on the Template page under **Locations → World map** and
**Locations → Local map**. The location's **Map type** selects which rules apply. The template stores them in
`movement` and uses `domain/movement.DEFAULT_RULES` for any missing set. The `movement.set` command validates each
change.

| Part | Settings |
|------|----------|
| Diagonals (square grids) | like the others (1), alternating (1, 2, 1...: counted along the whole move), a multiplier (1 to 3), none |
| Corners | may a diagonal cut past a blocked tile or a wall on one side |
| Difficult terrain | a tile's cost and its temporary effects: the highest, added or multiplied; a big token's tiles: the highest or the average |
| Sizes | ordered smallest first: name, tiles (footprint), height, the elevation it ignores in each climb or drop, how far it walks up or down in one step (plan 63; before, one value for every size: an older template's is every size's); the default one; the character variable naming a character's size (text or choice; none: by the token's tiles) |
| Other creatures | for allies (and neutral) and enemies: through smaller, equal, larger ones (at least N sizes apart), the extra cost a tile, may end there |
| Squeezing | allowed, by up to N tiles narrower, the extra cost, may end squeezed |
| Height | the vertical distance in a step: ignored, the larger (uniform), added, straight line; the elevation step (the token menu's) |
| Modes | walking, crawling, climbing, swimming, flying: allowed, the character number variable of its own speed (none: walking's), its cost without it, whether terrain costs apply |

Heights and elevations are in the map's units. A character without a value of a variable the rules use counts the
variable's default. Deleting a variable clears the rules' use of it. DnD Lite 0.6.0 adds **Speed** (30) and **Size**
(Tiny to Gargantuan, Medium) and uses them.

### Tactical map look

Plan 65 put the tactical map's look in the template (`tactical`, per map kind); plan 67 made it each map's own (its
editor's Tactical tab, with its height scale: `locations.md`, "Tactical map"). A template's old `tactical` is ignored.

### Conditions

Plan 76 (RUL-36 to RUL-49). **The app proposes, the DM confirms**: conditions keep the clock and the arithmetic,
never a ruling. A **condition** is the template's (`conditions`, Template › Conditions, checked by
`domain/conditions.py`): what it is (name, icon, colours, description, who sees it), its rules (unique: per creature,
per source, in the Saga, or stacking; levels; parameters; what it does on a defeated creature), what it changes
**while on** (modifiers), what it does on a **cue** (effects) and when it **ends**.

- **Its icon** (plan 91): its **letter** (a few letters or an emoji) or a **shape** of the library
  (`frontend/src/saga/conditions/shapes.ts`, `moreShapes.ts`): 98 minimal glyphs (5 modern, 5 futuristic, the rest
  for any setting), with names and tags for the picker's search; values and actions take their icons from the same
  library (plan 149). Two colours: its **background**, and its **details** (the shape and the
  border); a letter stays light (dark on a light background). The server keeps the shape's key only; a key the
  browser doesn't know draws the letter (keys are never renamed). An older condition's background is its colour,
  dark: the look it always had.
- **Applied conditions** live on the creature (`services/conditions.py`): a character's own (`resources.conditions`),
  an instance's on its card (`actor.config["instance"]["conditions"]`), as an instance's values are its own. A
  creature is a ref: `["character", id]` or `["instance", actor id]`. Each applied one: its condition (or an
  **ad-hoc** name: a condition of this time only, its tray can add it to the template), its **source** (a creature,
  `{"ref", "name"}`: kept by name when it's gone), level, parameters, time left, a note, hidden.
- **Effective values**: a creature's values with its modifiers, in layers (adds, multiplies, at least / at most,
  sets, the latest set wins), rounded once (the template's `rounding` for whole bases; decimals to 2 places); a
  counter's max is modified, its current shown no higher. Everything that shows or reads values uses them (cards,
  sheets, tokens, calculated variables, turn order, movement allowance, defeated checks); the editor keeps the base.
  A modified value carries its breakdown ("10 · Weakened ×½ → 5"), with only what the viewer may see.
- **Cues** come from the Actors Scene's turn controls (Start, Next, End; never Previous, and a Next after it doesn't
  fire again). Time passes at once: rounds count on the source's turn starts (sourceless: each round's start), a
  bearer's turns at their ends, and "its source's next turn end" at a turn's end, of turns begun since it was put on
  (put on during the monk's turn, "until the end of its next turn" isn't that turn's end). What the conditions do becomes a **moment** for the DM's **review** (the Turns
  toolbar's "⚑ N"): changes with their dice already rolled (editable, ½), ends (ticked), asks (Stays / Ends),
  reminders. Confirm applies a moment at once (one undo step, its dice on the live dice roller, notices); Ignore
  drops it. Only reminders: told at once. Saga → Settings → Conditions turns the review off (applied at once; asks
  still wait). Putting one on fires its "put on" effects, taking it off its "it ends" ones, at once.
- **Defeated creatures**: their conditions' time runs; paused ones fire nothing; one that fires holds the turn on it
  (Confirm: it plays on, or passes); one that keeps its turn (Dying) isn't skipped.
- **Actions** have **Conditions** lines (put on, take off, a level more or less) on itself, its party, a group's
  characters, or **picked creatures** ("On whom?": the live Stage's creatures the runner sees). Actions also run on
  instances now (their cards' and sheets' Actions: their own values).
- Out of it, as out of the app: advantage and disadvantage, saves worked out by the app, anything that decides for
  the table. A reminder says "DC 12 CON save"; the table rolls.

### Actions of archetypes, and cues

(Plan 101.) An action may **come with archetypes**: only characters with one of them, at a level at least, have it
(`archetypes`, `min_level`). Actions stay in Template › Actions: one can come with several archetypes. An action says
**how it's used** (`activation`: "Bonus Action", a label; nothing counts actions) and may be **proposed by the turn
controls** (`cues`: a fight's start and end, a round's start, its bearer's turn start and end): it joins the DM's
review with the conditions' lines, ticked; the app proposes, the DM confirms. One without a button (`listed` off) is
only triggered or proposed.

### Actions that run after others

(Plan 146.) An action may name the actions it **runs after** (`after`): whenever one of them runs, it runs too, on
the same character, item or group, after the followed action's own lines and triggers, when it fits (its type, its
archetypes). The followed action holds nothing about it: what comes back on a rest says so itself ("Ki: back to
full" runs after Short Rest and Long Rest), and a new feature never touches the rest.

The two links say different things. A **trigger** is a line of the action: it runs another one, on whom it says
(each of the group's characters, an item's owner), with its options; the action is made of it (a party's Long Rest
is "each character's Long Rest"). What **runs after** adds itself to an action that is complete without it.

An action that would end up running itself is refused when edited, naming the loop. Template › Actions lists the
actions in sections by what they are like; an action's window shows what makes it run (Triggered by) and the whole
chain as a graph (Trigger chain). DnD Basic's rests are built this way.

### Using abilities

(Plan 122.) An action may be **a way to use** what a character has: `uses` names an archetype category and the level
the action uses it at (a number, or `{"variable": key}`, the character's value). An archetype's own level is its
`data.level`. So "Cast with a 3rd-level slot" is an ordinary action (its cost: one 3rd-level slot) that is a way to
use spells of level 3 or lower; the code knows neither spells nor slots.

On a sheet, each entry that can be used ends with a button, **Cast** (what draws a sigil) or **Use**: the ways to
use it now. Something of level 0, a ritual, or of a category that nothing in the template pays for is used freely;
the DM may always show one without spending. The action runs as any action, then the live Stage is told (the Set
type **EFX - Actions**, `stages.md`).

An action may have an **icon** (plan 149): a shape of the library and its colour, drawn before its name wherever it is
listed (the template, a character's or a group's actions, the action picker) and on the Dice roller's results.

An action may say what it is like, its **kind** (plan 139): spell-like, ability-like, common (what everyone does: a
rest; the kind of an action that says none) or system (bookkeeping the rests and the turns run). It says only how a
Stage shows the action being run: EFX - Actions is told every action run and shows each kind its own way. Using an
archetype is of the kind of the action it is used through when that says one, else spell-like for what draws a sigil
and ability-like for the rest.

A spell's **sigil** is data on its archetype (`data.sigil`, from the spells pack), drawn by the spellbook's sigil
player. The spellbook itself (`backend/sagacraft/spellbook/`: its page, data and scripts) is also the home page's
**Spellbook tool**: see `sagas-and-access.md`.

Ideas not built, waiting for play to show the need: cues the Saga template names and the DM gives (Dawn), actions
that ask the player first.

## Attributes

An **attribute** is a piece of data on a resource type. Each attribute has:

- a **key** and a display **name**,
- an **attribute type** (what shape of data it holds),
- **visibility rules**: which groups see it by default,
- **edit rules**: which groups can change it,
- optional defaults, limits and display hints (where it shows on the resource's page, how big, etc.).

### Attribute types are structures

Under the hood, every attribute is a **structure** built from basic blocks, so ruleset authors have
freedom to build their own. The app ships common building blocks:

| Block | Holds | Example |
|-------|-------|---------|
| `text` / `rich_text` | Text | Name, description |
| `number` | A number, with optional min/max | Armor class |
| `boolean` | Yes/no | Inspired |
| `choice` | One or many values from a list | Alignment, conditions |
| `counter` | `current` + `max`, optional `min` (0 unless set; plan 40); `current` is always kept between them (a value past one is saved as it) | HP |
| `resource_ref` | A link to a resource of a given kind/type | Current location |
| `member_ref` | A link to Saga members | Players in control |
| `list` | A list of any block | Inventory = list of `resource_ref` to Items |
| `image` | A picture (with its face crop); `many`: a gallery | Portrait, icon, other pictures |
| `pages` | A document's pages, in order: each a text (title, text) or a picture (title) | A letter, a book, a handout |
| `file` | An uploaded file | A PDF handout |
| `struct` | Named fields made of other blocks | A custom "Spell slots" structure |
| `calculated` | A value worked out, never typed (see below) | Weight carried |

**Pictures** (`image`): a picture with its face crop. An image attribute names its **upload category**
(`category`: character, icon, item, document, map), which sets its size limits; `many: true` makes it a
**gallery** (several pictures, at most the category's "pictures each" limit). An image of category `icon` is
the resource's icon (small and round: lists, pickers, maps); the first other single image is its main picture.

Ruleset authors can define **named structures** (e.g. `pool` = {current, max, temp}) and reuse them
across attributes and types.

**Calculated variables** (`calculated`, with its `calc`) are worked out by the server whenever it sends the
thing (lists, cards, sheets), never typed or saved: a **total, count, lowest, highest or average** of a variable over
a list (a character's **inventory** or **groups**, an item's **owner**, a group's **characters**; each optionally
multiplied by another variable, like a quantity), or a **formula** of the thing's own numbers and counters
(`strength * 15`; + - * /, brackets, min, max, floor, ceil, round). On cards they show like numbers.

**Variable categories** (plan 112, characters; Template › Characters › Categories) write what repeats once. A
**list of members** names them (Skills: Perception, Stealth...), each maybe on a **base** variable (Perception on
Wisdom). A **category** on a list gives every member one variable, keyed `category.member`: a number (D&D's
proficiency mark, `skill.perception`: 0, 1 or 2) or a calculated value whose formula is written once for all
(`skill_modifier`: `floor((base - 10) / 2) + skill * 2`, where `base` is the member's base variable and `skill` the
Skill category's variable of the same member). Its variables are named from a pattern ("{member} save") and are
ordinary variables everywhere: sheets, cards, bonuses, conditions, other formulas (by their key,
`skill.perception`), roll requests. A category may carry **named rolls** (Normal, Advantage, Disadvantage): each is
one of the dice roller's roll types, with the variable's value added or not; whoever rolls picks which
(`concepts/stages.md`, "Dice roller"). Variables outside any category work as before. The code is
`domain/variable_categories.py`.

### Visibility and edit rules per attribute

Each attribute declares who sees and edits it, using groups:

- Saga default groups: `admins`, `players`, `viewers`.
- Contextual groups: `controllers` (the members in control of *this* resource, e.g. the PC's player).
- Saga custom groups: a Saga admin can extend the rules with their own groups.

Example: an NPC's HP might be visible to `admins` only, while a PC's HP is visible to everyone and
editable by `admins` and `controllers`. The ruleset sets the **defaults**; a Saga admin can override
them per Saga or per resource (later), and still has the resource-level visibility from
`sagas-and-access.md` (a resource hidden from players hides all its attributes).

## References

References are attributes that point to other resources (`resource_ref`, `list` of refs) or to
members (`member_ref`). They are **structural**: the ruleset needs them to work. Examples:

- Location → parent Location ("part of"): the hierarchy that builds the **world map**. The attribute is marked
  `parent: true` (a single `resource_ref` to the same kind, with `of.kind`); the app shows "places inside",
  "top level only", and refuses a location inside itself. See `locations.md`.
- Character → inventory: a list of Items.
- Character → players in control: members.
- Document → about: any resources it describes.

References are different from **relationships** (`relationships.md`), which users add freely and which
carry a creator mark and an optional date. Both let the app link lore together (open a character, see
their items, their location, the documents about them, who they killed).

## Reference ruleset: DnD Lite

For development we use **DnD Lite** (the built-in template named **Simple Example**, key `dnd_lite`): our own light take on D&D 5e (2014 rules). It keeps only what
helps at the table, consistent with the UX directive (`ux.md`). It is defined step by step as we go.

### Characters (agreed)

Types (0.5.0, plan 41): **Player** (`pc`, player characters), **DM** (`dm`) and **NPC** (`npc`, new ones instanceable; its level hidden from players). Until 0.4.0: Player, Major NPC (`npc`) and Minor NPC (`minor_npc`).

Shared attributes (on Character, inherited by every type):

| Attribute | Type | Notes |
|-----------|------|-------|
| Name | `text` | |
| Level | `number` | |
| HP | `counter` (current, min 0, max) | Players see a Player's and a DM type's |
| Initiative Mod (`initiative`) | `number`: the modifier | The turn order a new Actors Scene starts with |
| Initiative Rolled | `number` | Set by **Roll Initiative** (Initiative Mod + 1d20); the Encounter's Combat tab orders by it |
| Weight carried | `calculated` | The inventory's weight |
| Players in control | `member_ref` (list) | Defines the `controllers` group for this character |
| Inventory | `list` of `resource_ref` → Item | |

Pictures: **Picture** (`image`, the main picture: cards and sheets), **Icon** (`image`, category `icon`) and
**Other pictures** (`image`, `many`: a gallery; one can become the main picture).

Conditions (0.8.0, plan 94: the Test Saga's; 0.7.0 had the 15 SRD ones with Dying and Concentrating): 15 specific
ones, the most common at the table, each with its SRD 5.1 text and a short reminder at its bearer's turn start:
Blinded, Charmed (one per source), Frightened (one per source; a save at the end of each of its turns, its Save and
DC set when applied; up to 1 minute), Grappled, Incapacitated, Invisible, Paralyzed (a save at the end of each turn;
up to 1 minute), Poisoned, Prone, Restrained, Stunned (until the end of its next turn), Unconscious, **Exhaustion**
(6 levels: speed halved from 2, HP max halved from 4, speed 0 from 5), **Dying** (keeps its turn; a death saving
throw reminder) and **Concentrating** (a Spell; 10 rounds). Grappled, Paralyzed, Restrained, Stunned and Unconscious
set speed to 0. And 5 placeholders for what the list doesn't
have: **Buff** and **Debuff** (an Effect, 10 rounds, several on one creature), **Save ends** (an Effect, Save and DC,
asked at each turn end), **Ongoing damage** (Dice, Die and Type, rolled at each turn start for the review), **Marked**
(one per source, reminded at its source's turn start). Long rest takes one Exhaustion level off. The display
templates show @conditions (icons on cards and tokens, the list on sheets).

Actions (0.5.0): **Long rest** (a character: HP to its max; a group: each of its characters'), **Roll Initiative** (a
character: Initiative Rolled = Initiative Mod + 1d20; a group: each of its characters'). Groups have **Shared gold**.
Archetype categories: Class, Race, Talent (no archetypes yet). It also starts a Saga (0.8.0, plan 94) with two Stages
(Exploration: map, dice roller, Desktop; Encounter: the Abstract Night environment, its EFX layers, an Actors Scene,
dice roller, Desktop), five EFX environments (Abstract Night, Aurora Night, Cold Night, Desert, Other Planet), 13
world and 15 local map weathers, the fog preset White mist, the groups Player Party and Enemy, and new maps with a
crosshair grid on top (contrast, 25%) and a solid one over the terrain (contrast, 20%), the tactical board at ×0.2.
(0.5.0 to 0.7.0 had Abstract Cave and Dark Night; 0.4.0 had Hit dice, Short rest, a party's Long rest using Rations,
no Stages.)

### Locations (agreed)

Type: `Location`. Attributes: **Name**, **Icon** (`image`, category `icon`), **Part of** (`resource_ref` to a
Location, `parent: true`), **Description** (`rich_text`). The map (pictures, grid, fog, links, paths) is not an
attribute: it is the location's map, kept by the app (see `locations.md`).

### Items (agreed)

Shared variables: **Name**, **Icon** (shown wherever the item is linked), **Picture** (when it's looked at in
detail), **Other pictures**, **Rarity** (choice: Common to Legendary), **Value** (text: "15 gp"), **Weight**
(number), **Description**. Item types and their own variables:

| Type | Own variables |
|----------|---------------|
| Weapon | Damage (text: "1d8 slashing"), Properties (text) |
| Armor | Armor class (number), Stealth disadvantage (yes/no) |
| Consumable | Uses (counter) |
| Gear, Treasure | (none) |

A character's **Inventory** lists items (an item is one thing: the same longsword in two inventories is the same
resource; quantities and per-owner copies are an open point).

An item with a **counter** (DnD Lite: a consumable's Uses) can be **used** from a character's inventory: one less,
for the DM and whoever may change that inventory (its template rule).

### Documents (agreed)

Type: `Document`. Variables: **Title**, **Icon**, **Pages** (`pages`). The DM writes pages of text or adds
pictures (upload category "document"; its "pictures each" limit is the picture pages per document), reorders and
deletes them; members read the documents shared with them, page by page.

Documents live in the **Lore** tab, with Events and Relationships.

Documents are filed in **folders** (see "Folders" below).

Plan 88:

- **Text pages are Markdown**, written **in place**. The page itself is the editor: headings show as headings, bold
  as bold. A formatting bar holds headings 1 to 3, bold, italic, lists, a quote, a divider and cite. Pages save by
  themselves a moment after typing stops. There's no page title field: a page's headings are its titles (an older
  page's title becomes its first heading when it's next written). Tiptap 3 underneath (`saga/documents/`).
- **Citations**: in the text, @ and three letters list the three best matching characters, locations and documents
  (a player character marked green, another red), plus **More…** (the resource picker). A citation is written
  `@[Name](id)` and shows as a chip that opens its resource. Each resource cited gets the relationship **cited in**
  (see `relationships.md`, "System relationships"); removing the citation removes it.
- **Main subject**: its writers set what a document is **about** (a character, a location, an item), as the
  relationship **has main subject**. The subject's **Documents** list it: a character's or item's editor tab, a
  location's Documents window, with documents about it (new, read, write, delete) and documents citing it. The
  Documents list's sidebar has **All documents**, **By folder** and **By entity**, each part folding away.
- **The viewer**: a document's card opens it, a window over nearly the whole screen. Its writers' page has **Read**,
  and its other readers get the viewer when they open its page. Its tray has three tabs:
  - **Index**: the headings (# to ###) by level, else the pages;
  - **Bookmarks**;
  - **Citations**: each resource cited, opening to every place it's cited.

  Each item takes you to its place, scrolled to and flashed. On top are the page controls (← page n of m →, zoom,
  Fit) and **Edit** for its writers.
- **Bookmarks**: players and the DM select a passage of a text page and click Bookmark, or mark a region of a
  picture page. A bookmark keeps its passage with a little text around it, so it's found again after edits.
  Bookmarks are kept per member and document. Each member picks who else sees their bookmarks on a document (member
  groups, members); the DM always sees them. Viewers read others' bookmarks but make none.
- **Players write documents**: theirs (they're its owner), seen by them and the DM until they share it with the
  players. A document's owners write its title, icon, pages and subject, share it and delete it, whatever the
  template's edit rules (`services/resources.writes_document`).

### Folders (agreed)

**Documents, items and locations** are filed in folders (one level, no sub-folders; characters have types and
groups, events types and eras). Their lists show *All* (grouped under folder headings), each folder, and *Not in a
folder*. The DM makes folders, files a resource by dragging its card onto a folder or with the folder picker on its
page, and sets each folder up with its **⚙**: its name, **who can see** what's in it, and Delete (its resources stay,
out of any folder, with their own who can see).

- **Who can see** of a folder: **Inherit** (the default: each resource keeps its own) or a choice that **overrides**
  its resources' (an eye marks such a folder for the DM). "Owner" there shows each resource to its own owners (a
  "Journals" folder). A resource's own choice is kept underneath and applies again when it leaves the folder; its form
  says "Set by the folder …" meanwhile.
- Members see a folder when its own who can see shows it to them, or when it holds something they see (counting only
  those). Folders are Saga content: they don't go in a template export.

### Owners (agreed)

A resource's **owners** are members: a character's are its **Players in control** (the controllers variable); any
other resource has an **Owner** field the DM sets. "Owner" is a choice in who can see (and a character's who can
edit): the resource's owners.

### Licensing

DnD Lite uses generic game concepts (HP, initiative, inventory). If we ever bundle rules text or content
(spells, monsters), it must come from the **SRD 5.1**, released under **CC-BY-4.0**, with its attribution
notice. Never copy non-SRD text from published books into the repo. DMs can add their own content in
their Sagas. Pictures bundled in a built-in template (its art part) are the owner's own or openly licensed, with
the notice their licence asks for.

One exception, on the owner's word (2026-12-30): the **D&D spells** pack holds spells of published books. SagaCraft
is the owner's private app, for their own tables; each book is a module that is off until whoever turns it on
declares they own the book. Nothing else from a published book is bundled.

## Roadmap toward an editor

The ruleset editor is a project goal. Steps:

1. **v1**: rulesets are data files (JSON) with a schema; DnD Lite is the only built-in one. The app
   validates them on load and builds resource pages and forms from them. **Done.**
2. Import/export Saga template files; a new Saga from a file. **Done.**
3. Extension: a homebrew ruleset builds on a base one (add/override types and attributes).
4. In-app editor with validation and a live preview of resource pages. **Started**: the Template page edits
   variables (calculated ones too), types, who sees what, actions and starting content (no previews yet; no
   structures).
5. Sharing rulesets between users; versioning, with Sagas pinned to a version.

The v1 format must already be what the editor will produce later, so step 1 doesn't create a dead end.

## Open points

- Are resource kinds fixed by the app (Document, Character, Location, Item, Event), or can a ruleset add new
  kinds (Faction, Quest)? Or is "kind" just a top-level type with app-known behaviors?
- Can a type have more than one level of subtypes (Character → NPC → Monster)?
- Can a subtype override more than an inherited attribute's view/edit rules (v1 allows only those two)?
- Can the Saga admin add attributes to a single resource (free-form notes, custom fields) outside the ruleset?
- Initiative: just a number, or a structure (modifier + current roll + order)?
- Formula language for derived values (later).
- Can a Saga switch ruleset (or version) after creation, and how is data migrated?
- How compendium content (spells, monsters, items) fits: as pre-made resources shipped with the ruleset?

See `../open_questions.md`.
