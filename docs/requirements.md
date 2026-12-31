# Requirements

Working list, refined as we discuss. IDs are stable: never reuse a removed ID.

Priority: **MVP** (first usable version), **Later** (planned), **Goal** (long-term direction; the design
must allow it, even if not built soon).

## System administration (SYS)

See `concepts/sagas-and-access.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| SYS-1 | One backend instance hosts many independent Sagas; no data is shared between Sagas. | MVP |
| SYS-2 | A root system admin is created at instance setup. | MVP |
| SYS-3 | System admins make an account a system admin from its editor (System → Users → Edit), grant its permissions (never more than they hold) and remove it again (never the root admin, never themselves, only one whose permissions they all hold). | MVP |
| SYS-4 | System admins with permission create Sagas and assign each Saga's first admin (DM): an **existing account** (looked up by login: needs "assign Saga admins" or "manage accounts") or a **new account**, the same two ways as a DM adding a member (plan 42), with the DM's display name in the Saga. | MVP |
| SYS-5 | System admins with permission disable accounts (SYS-10), turn Sagas off and on and delete them (SYS-13, SYS-14). | MVP |
| SYS-6 | Instance-wide ruleset management (which rulesets Sagas can choose). | Later |
| SYS-7 | Usage and audit log of system admin actions. | Later |
| SYS-8 | **System → Users** (`users.manage`): every account, found by login, with its Sagas (role and display name in each), whether it's a system admin and whether it can sign in. | MVP |
| SYS-9 | A system admin **creates an account** (login and password), in no Saga yet. | MVP |
| SYS-10 | A system admin **renames** an account's login, **turns it off** (signed out everywhere, can't sign in) or on, **sets a new password**, or **deletes** it (it leaves every Saga; what it made stays without its name). Never the root admin's (only the root changes its login or password), your own, or a Saga's only DM. | MVP |
| SYS-11 | **System administration** is in tabs (in the address): Sagas, Users, System admins, Upload limits, Storage. | MVP |
| SYS-12 | **Sagas** tab: 5 at a time (‹ Previous · 1–5 of N · Next ›), found by name (not case sensitive), All / Active / Inactive, ordered by **last login** (default: the latest first, never opened last), name, newest or oldest; each row: name, DMs, members, template, last login; ＋ New saga opens a window. | MVP |
| SYS-13 | A **Saga's page** (`/system/sagas/:id`, any system admin): its numbers, never its content: DMs, players, viewers and each member's last login; player characters, NPCs, items, documents, events, locations, maps (locations with a map picture), relationships, Stages; its files' count and size per upload category and in total. With `sagas.manage`: **Turn off** (its members can't open it: it leaves their Sagas list, its live link stops; system admins still see it) and **Turn on**. | MVP |
| SYS-14 | **Delete a Saga** (`sagas.manage`): everything in it goes, for good (its members' accounts stay); its name typed to confirm. | MVP |
| SYS-15 | **Add a DM** from a Saga's page (`saga_admins.assign`): an existing account (one in the Saga already becomes DM) or a new one, with a display name there. | MVP |
| SYS-16 | **Last logins**: when an account last signed in (System → Users) and when each member last opened their Saga (a Saga's last login: the latest of its members'). | MVP |
| SYS-17 | **Storage cleanup** (plan 95): the undo history and pictures nothing uses anymore leave the database after their own number of days, set by system admins (`system_settings.manage`; whole days, 1 to 3650; defaults: undo history 30, unused pictures 14). Deleted things live on only in undo steps, so they go with them. | MVP |
| SYS-18 | The cleanup runs by itself **once a day**, and by hand from System → Storage (**Clean up now**, `system_settings.manage`): what it will delete is named (count and size) and confirmed first. One cleanup at a time. | MVP |
| SYS-19 | A picture is **unused** when no saved data names it (portraits, galleries, picture pages, map pictures and tokens, Desktop pieces, EFX pictures, the rows undo steps keep); a cleanup marks it, and it's deleted (with its smaller copies) once unused for its days. A picture used again is unmarked. Never one in use. | MVP |
| SYS-20 | **System → Storage** (any system admin): the database's size; pictures and undo history kept, unused now and due at the next cleanup (count and size); the days; the last cleanup (when, by whom or daily, what it deleted). | MVP |

## Sagas and members (SAGA)

| ID | Requirement | Priority |
|----|-------------|----------|
| SAGA-1 | Users log in to the hosted backend with their own account. | MVP |
| SAGA-2 | Saga admins add people to their Saga and give each a role, admin (DM), player or viewer, and a display name there: an existing account or a new one (SAGA-13, SAGA-14). | MVP |
| SAGA-3 | A Saga can have several admins (co-DMs). | MVP |
| SAGA-4 | Saga admins change a member's role or remove them from the Saga. | MVP |
| SAGA-5 | A Saga uses exactly one Ruleset (chosen at creation; whether it can change later is TBD). | MVP |
| SAGA-6 | Invite links/codes as an alternative to creating users by hand. | Later |
| SAGA-7 | One account (one person, one login, not case sensitive) belongs to any number of Sagas, with a role in each (plan 42: decided). | MVP |
| SAGA-8 | Saga **settings** (Saga → Settings, admins): the live link (STG-26) on or off, and a new link. | MVP |
| SAGA-9 | **Saga → User** (everyone): your display name in this Saga (SAGA-15), your password (with the current one); **sign out** (the only place for a member of one Saga). | MVP |
| SAGA-10 | Each member picks their **colour** in a Saga (under the Saga's player colours, SAGA-19 to SAGA-22: token borders, pings later) and a **dice style** (Minimalist for now; the dice roller later). | MVP |
| SAGA-11 | 34 **dice styles**, grouped by context: Classic (Minimalist, Glass, Jelly, Neon), Regal (Noble, Aristocrat, Guild: satin lacquer with polished metal filigree), Metal (Matte, Satin, Polished, Hammered, Brushed, Rusted, Carbon fiber), Natural (Raw wood, Polished wood, Nature, Bone), Gems (Marble, Granite, Agate, Charoite, Amber, Crystal, Iridescent), Folk (Elven, Dwarven, Gnomish, Orcish), Arcane (Ember, Hellish, Fire, Hex, Cosmic); each led by the member's colour; the continuous ones (metals, Carbon fiber, Amber, Crystal, Charoite, Iridescent, Hellish, Fire, Orcish, Jelly, Cosmic) show one material over faces, edges and corners; numbers are debossed (cut into the surface; not on glowing numbers or Elven), never glossy or caught by a highlight, and glow a little, picked on Saga → User (by group) with a live 3D preview. | MVP |
| SAGA-12 | Each member's **dice performance** settings (Saga → User, their screen only): **turn off dice animations** (rolls show where they land, the tray stays still, the scene draws only when something changes) and **simplify dice visuals** (plain 3D dice in each roller's colour, no style effects); both off by default. | MVP |
| SAGA-13 | Saga → Members, **Add someone → Existing account**: the DM looks accounts up by login (2 letters or more, up to 10, active, not in the Saga yet: logins only) and adds one with a role and a display name. | MVP |
| SAGA-14 | **Add someone → New account**: a login and a password they'll sign in with, a role and a display name; said plainly that it creates an account and adds it to the Saga. A taken login is refused (add that account instead). | MVP |
| SAGA-15 | A member's **display name is the Saga's** (plan 42), as are their colour and dice options: an account has no name of its own; their login until set. | MVP |
| SAGA-16 | Entering a Saga (signing in, the Sagas list) lands on its **Stage** when one is live, else on its **Saga** tab (plan 44). | MVP |
| SAGA-17 | Each member's **tactical map options** (Saga → User, their screen only, off by default): smooth edges (anti-aliasing) and contact shadows (the light's shadows on the board: depth at a glance). They cost the most to draw. | MVP |
| SAGA-18 | Saga → Settings has a **Conditions** card (RUL-48): Review effects, Throw effects' dice. | MVP |
| SAGA-19 | Saga → Members has a **Player colours** card (the DM; plan 108): players pick their colour from the Saga's **swatches** (the default) or any colour (**custom**). Changes save at once. | MVP |
| SAGA-20 | The swatches start as ten colours; the DM adds and removes them (1 to 100), each showing who has it, and decides whether **players may share a colour** (off by default). **Black and white are the DMs'**, never swatches; a DM may always pick any other colour too, whatever the mode. | MVP |
| SAGA-21 | On Saga → User a member picks their colour under those rules, checked by the server: a player a swatch no other player has (a taken one shows whose), a viewer any swatch, a DM white or black; in custom, anyone any colour. | MVP |
| SAGA-22 | In swatches, a new DM starts white and a new player on the first free swatch; a role change refits the colour. A member keeps the colour they have until they pick another (a removed swatch, a colour from custom): the card shows it as a custom colour. | MVP |
| SAGA-23 | The **home page** (plan 119) is sections of wide cards, two to a row: **Tools** (what needs no Saga) first, then **Your sagas**. Tools isn't shown to an account that has none; arriving (signing in, opening the app) with one Saga and nothing else goes straight into it, and coming back to the home page shows it. | MVP |
| SAGA-24 | A **Saga's card** shows its name, its DMs' names, how many players and viewers it has, the account's name and role there, and **Live now** while a Stage is live. | MVP |
| SAGA-25 | A Saga has a **cover** (Saga → Settings, its admins): the picture behind its card. Without one, the card gets colours made from the Saga's name. | MVP |
| SAGA-26 | A **tool's** card has a square icon at its left, a name and a line about what it's for; tools are a list the app grows, each saying who gets it. **System administration** is a tool, the system admins'. | MVP |
| SAGA-27 | The app keeps, for each member, **the characters they control** (plan 120), oldest first, and keeps the list right whenever control changes (a character's players in control, who can edit it, member groups, roles, a character made or deleted). | MVP |
| SAGA-28 | **The Spellbook tool** (plan 122): every account has it on the home page and keeps several **spellbooks** (one per character of theirs): new, open, rename, duplicate, delete. Making the first one asks the account to declare it owns the books whose spells it uses. | MVP |
| SAGA-29 | An open spellbook is the whole spellbook (spells by class and book, the character's sheet and slots, casting, sigils, options), filling the window; what it keeps is saved to the account as it changes, and the server never reads it. | MVP |
| SAGA-32 | Wherever a spell is read with its sigil (the builder, the sheet's reader), the sigil is a button that opens it large (plan 130): drawn in again with its particles, what it is drawn from under it, and one choice per level it can be cast at, from its own to the highest the sigil player has a frame for (9): choosing one draws that level's frame. | MVP |
| SAGA-31 | Where a character chooses among more than 8 options, the list has one choice per filter its options' categories name, beside the search (plan 126): the values the options have, numbers in order and said with the filter's name ("Level 3"); a filter with one value is left out. Narrowed, the list says how many are left ("7 of 296"). | MVP |
| SAGA-30 | The sigil player's version is asked with no sign-in (`GET /api/spellbooks/versions`), as the player itself is (plan 124). | MVP |

## Member groups (GRP)

Groups of Saga members, for visibility. Groups of characters are CHR-4 to CHR-8.

| ID | Requirement | Priority |
|----|-------------|----------|
| GRP-1 | (Member groups) Every Saga has default groups `admins`, `players`, `viewers`; each member is automatically in the group of their role. | MVP |
| GRP-2 | Default groups can't be deleted; their membership follows the role. | MVP |
| GRP-3 | Saga admins create, rename and delete custom groups with any members; a member can be in many groups. | MVP |
| GRP-4 | Groups and members are the targets of visibility (and later permission) settings. | MVP |
| GRP-5 | Custom permissions per group (e.g. a group that may move its tokens or edit a lore page). | Later |

## Visibility (VIS)

| ID | Requirement | Priority |
|----|-------------|----------|
| VIS-1 | Every shareable item (resource, Set, Actor) has a visibility: a list of groups and/or members (resources and folders: also "Owner", VIS-7). Default: `admins` only. | MVP |
| VIS-2 | The server filters hidden content; clients never receive what they can't see. | MVP |
| VIS-3 | Saga admins can preview the app "as member X" or "as group Y". | Later |
| VIS-4 | Partial reveal: each resource attribute has its own visibility (defaults from the ruleset, see RUL-15). | MVP |
| VIS-5 | Saga admins override attribute visibility for a single resource. | Later |
| VIS-6 | **Viewers see what players see** (they count as in the `players` group for seeing: resources, relationships, fog, ruleset rules) and **never edit** anything; "all viewers" is no longer a choice anywhere. | MVP |
| VIS-7 | **Owner**: a resource's owners (a character's Players in control; other resources an Owner field set by the DM) are a who-can-see choice ("Owner"), on resources and folders. | MVP |
| VIS-8 | Who can see and who can edit are picked in the **combo tray** (UX-14): Admins only, All players, Owner, Inherit (folders), custom groups, people. | MVP |

Removed IDs: SET-48 (the Local map Set, merged into the Map on 2026-11-25). ACC-1 to ACC-7 (replaced by SYS, SAGA and GRP on 2026-11-19).

## Stages (STG)

See `concepts/stages.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| STG-1 | The DM creates, edits, duplicates and deletes Stages in a Saga. | MVP |
| STG-2 | Zero or one Stage is *live* at a time; the DM switches it. | MVP |
| STG-3 | Players have a Stage tab that always shows the live Stage, updated in real time. | MVP |
| STG-4 | Players can use the rest of the app freely while a Stage is live. | MVP |
| STG-5 | A Stage holds any number of Sets, each with position, size, layer (z-order) and visibility. | MVP |
| STG-6 | The DM can edit the live Stage; players see changes in real time. | MVP |
| STG-7 | **Grab attention**: the DM centers every player's Stage view on a point/area (and zoom), and brings them to the Stage tab. | MVP |
| STG-8 | Players can pan/zoom the Stage freely when the DM is not grabbing attention. | MVP |
| STG-9 | The DM prepares other Stages while one is live, without players seeing the drafts. | MVP |
| STG-10 | New Set types can be added without changing the Stage core (shared Set contract). | MVP (architecture) |
| STG-11 | Stage templates / reuse Sets across Stages. | Later |
| STG-12 | Grab attention for chosen groups or members only. | Later |
| STG-13 | Players interact with Sets (move their own token, ping, draw) when the DM allows it. Moving tokens: SET-99..102 (plan 58); pings: SET-55. | Later (partly done) |
| STG-14 | Transitions / effects when switching Stage. | Later |
| STG-19 | Any Set can be transparent: no background or frame; its title bar shows only in Build and on hover in Play. | MVP |
| STG-15 | Every Stage has a **Build view** (build the Stage, settings) and a **Play view** (use it at the table, close to what players see). | MVP |
| STG-16 | Build view: the side panel shows only the settings of what was clicked (Stage, Set or actor). | MVP |
| STG-17 | Play view: no fixed panel; clicking a Set's ⚙ (in the Set bar), an actor or a value opens a popup with its actions. | MVP |
| STG-18 | The DM's Stage tab is the Play view of the live Stage, with a link to Build it. | MVP |
| STG-20 | Build's side panel lists the Stage's Sets from the top layer down: pick one, move it up or down a layer. | MVP |
| STG-21 | The Stage tab takes the whole browser window: no top bar; a corner with the connection dot, full screen, the DM's Build link and ✕ (back to the last page). | MVP |
| STG-22 | Stage **layouts**: canvas (Sets on a world to pan and zoom) or **interface** (Sets fixed to the screen: anchor, width and height in % of the screen, offset in %; presets; drag to nudge and resize in Build). New Stages start as interface. | MVP |
| STG-23 | A Set's controls are in **toolbars** (each Set type names its own; every Set has a main one, in the Set bar: STG-28). In Build, each other toolbar's place: anchor (corner or edge middle), across or down, distance from the anchor, size (S/M/L), shown or hidden; on a canvas Stage inside or outside the Set, on an interface Stage on the screen. Toolbars at the same spot line up instead of overlapping, above every Set; in Build, empty and hidden ones show where they are. The DM's Play view lays a Set out like the players' (toolbars float). | MVP |
| STG-24 | A Set's settings open from its ⚙ in the Set bar, not from its title: in Play its Play menu, or (a type without one) its settings in a window over the Stage (STG-29); in Build, the side panel. | MVP |
| STG-25 | The DM can **put a Set away** (the eye, in the Set bar's menu row and in Build's Set list): it is drawn for no one (players aren't sent it); its button in the Set bar stays, faded, to bring it back; in Build it shows faded. Duplicates keep it. | MVP |
| STG-26 | The **live link**: a secret address (`/live/<token>`) showing the live Stage full screen as a viewer, with no sign-in and nothing else of the app, in real time; off by default; a new link or Off stops screens on the old one. | MVP |
| STG-27 | **Fold a Set's controls** (the DM, Play: in the Set bar's menu row): its toolbars on the Stage fold away and back; per Set, remembered in the browser. The Stage stays sharp when zoomed: it is redrawn at the new scale once panning or zooming stops. | MVP |
| STG-28 | The **Set bar** (the DM, Play and Build; on the Stage tab beside its corner): a button per Set (its type's icon; EFX layers aren't on it); clicking one opens it (its name shows) and a menu row under the bar: the eye, ⚙, fold (Play) and its main options (its main toolbar). One open at a time. Players and viewers have no Set bar. | MVP |
| STG-29 | In Play, a Set type without a Play menu opens its **settings in a window** over the Stage (its Build settings), so the DM never leaves the Stage for them. | MVP |
| STG-30 | A Stage's own **controls**, on unless turned off in Build's Stage panel: **Stages** (the DM's, in the Set bar: which Stage is live, pick one to make it live), **EFX** (the DM's, in the Set bar when the Stage has an EFX layer: the environment, the layers' eyes) and **Actions** (the DM in the Set bar, players on their live Stage: kind, which one, action, Run; the DM everything, a player their characters, their items and groups). EFX Controls is no longer a Set. | MVP |
| STG-31 | The Set bar's **tool row**: under the open Set's menu row, what its type puts there (`<Toolbar id="sub">`: the tools of what its main options picked), shown only when it has something. A type may leave **fold** out of its menu row (`foldable: false`). | MVP |
| STG-32 | The **Stages selector** sits on the Set bar itself (no button to open it); with nothing live, the Stage tab's dark screen keeps the DM's Set bar with only the selector. The Stage's control icons (Set bar, menu rows, map tools, dice tray) are coloured, with soft gradients and a thin outline, the same on every platform. | MVP |
| STG-33 | **Pause** the Stage: the first button of the DM's Set bar (⏸; paused: ▶ Paused, highlighted). While the live Stage is paused a badge says so to everyone, and players and viewers can't act: dice, pings, token moves, value changes on sheets opened from the Stage, actions (anywhere); the server refuses them. | MVP |
| STG-34 | Pausing is the Stage's own (`stages.paused`): another Stage made live isn't paused by it. | MVP |
| STG-35 | The DM's **Player view** (next to Pause): the Stage exactly as every player sees it, or as one player, in place of the DM's; switch whose, or go back, from its bar. Its controls work (plan 63, STG-43; it was a preview where nothing acted). | MVP |
| STG-36 | The Stages page's **Play** view is the Stage as on the Stage tab (no hint over it), with the Player view: a Stage is previewed as players will see it without going live. | MVP |
| STG-37 | The player view's button (next to Pause) shows whose view it is and drops down DM, Players and each player; on a player view the Stage is exactly the player's (their Set bar too) with only that button added, first. | MVP |
| STG-39 | On a Stage, a click on a map Set while the Set bar has nothing open opens the Map's menu, on Select. | MVP |
| STG-40 | A Set's tools are on only while picked and its menu is open: closing its menu takes it back to its first tool (the Map: Select, a planned move ended); another map tool or Selection mode ends a planned move. | MVP |
| STG-41 | Notices (a move that can't be made, grab attention, pings) show above the Set bar. | MVP |
| STG-42 | Back from a player view, the Stage is drawn at its full size again. | MVP |
| STG-43 | On a player view, the player's controls work as if the DM were that player (pan, zoom, menus, tools, planning); what they do is done as the DM. | MVP |
| STG-44 | **Undo on a Stage** (plan 75): per Stage, a **Play** and a **Build** stack (the last 50 steps each), kept on the server (a reload or a second device finds them), the DM's (Saga admins); players and viewers have none. | MVP |
| STG-45 | A **step** is one command that changes things on that Stage, by anyone (the DM, players' moves, sheet edits and actions on the live Stage), labelled with who did what ("Ana ran Second Wind on Thorin", "Goblin 2: HP 7 → 2"). A new step clears Redo. | MVP |
| STG-46 | Steps: values, counters, items used and actions run from the Stage; Set commands their types name (turns, order, cards shown, tabs, Desktop pieces, Panels' shapes, graph nodes), players' token moves, the map's tokens and fog changed from the Set; a Set's eye; in Build, Sets added, moved, resized, deleted, their settings and layers, actors placed and removed, the Stage's layout and controls. Not steps: views, grab attention, pings, the highlight, the active tab or location, live, pause, EFX, dice. | MVP |
| STG-47 | **Undo and Redo**: ↶ ↷ in the DM's Set bar (Play's stack in Play, Build's in Build), Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y (not while typing); the buttons' tooltips name the step; a notice says what was undone (and what was kept), with Redo. Commands `stage.undo`, `stage.redo`. | MVP |
| STG-48 | **What undo puts back**: numbers and counters by the opposite of what actually changed, from what's there now (a counter's current within its min and max); things added are removed whatever happened to them since, things removed come back as they were (unless one with their id is there again); everything else only where it's still as the step left it (tile by tile for the fog and the painting, edge by edge for walls); what changed since is kept and named. Redo by the same rules. | MVP |
| STG-49 | An action's notice and the DM's own action result carry its step: their **Undo** undoes that step, even with others after it. | MVP |
| STG-50 | Dice stay rolled: undo takes back what a roll changed, never the roll (a dice roller's rolls and tray are never in a step). | MVP |
| STG-51 | Something a step deleted (a card with its instance values, a Set with its actors) is kept in the step; an actor's temporary upload stays until its step leaves the stack. | MVP |
| STG-52 | Set types say which of their commands and acts are steps and their labels (`SetType.step_commands`, `step_acts`); recording and undoing are generic (the Stage core never knows a Set's specifics). | MVP |
| STG-53 | Each request made from a Stage says which (and Play or Build): its changes go in that stack; players' only on the live Stage, in Play. | MVP |
| STG-54 | **The Conditions grid** (plan 76, the DM's): the template's conditions as icons, the recent ones first, a search, and an **ad-hoc** one (what's typed, put on as it is); one click puts one on; **⋯**: rounds, level, parameters, source (the live Stage's creatures), hidden. From a card's menu, a token's menu, a sheet. Command `condition.apply`, a Stage step. | MVP |
| STG-55 | A condition's **tray** (a chip clicked): its description, source, parameters, time left; the DM's: −/+ time, −/+ level (below 1: taken off), ✕ Take off, **⋯** (a note, hidden, an ad-hoc one into the template). Commands `condition.adjust`, `condition.remove`, Stage steps. | MVP |
| STG-56 | The Turns toolbar's **pill** ("⚑ 2", the DM's) when moments wait; it opens the review (RUL-44). The tab keeps them (a reload finds them). | MVP |
| STG-57 | An instance's **Actions** (its card's menu, its sheet): its character's type's actions, run on its own values (the DM's). A card's menu has **Actions…** and **Conditions…**. | MVP |
| STG-58 | The Stage's **Action control** asks "On whom?" for an action with a line on picked creatures (chips of the live Stage's creatures, then Run). | MVP |
| STG-59 | Conditions' notices: what a moment's Confirm did, as lines ("Goblin 2: HP 7 → 4 · Burning"); players get the lines on creatures they see, of conditions they may see; their characters' turn reminders. | MVP |
| STG-60 | Players never get DM-only or hidden conditions (chips, breakdowns, notices, the review); a value modified only by those shows plain. | MVP |
| STG-61 | Unique conditions are unique across the Saga's creatures (characters, and instances on any Stage); one moving off another creature updates every Stage. | MVP |
| STG-62 | A click on a card (the Actors Scene, Play) or on a character's token (map Sets, Select) opens the character's **sheet**, for the DM too (plan 89); its menu is a **right click**, or a **two-finger tap** on touch screens; tokens without a sheet keep their menu on a click. | MVP |
| STG-63 | The **value editor** shows the value it will have, big and typed into directly ("15"; "+3", "-7" from the value now; "=-7" a negative value), with − and + around it (big steps on the outside), what it was and the change under it, and OK (plan 89). The value shown is never read as a change: a negative value steps like any other (plan 89, follow-up). | MVP |
| STG-64 | The sheet window's controls sit in one row: the mode switch, then icon buttons (relationships, documents, actions, conditions) named in tooltips, and Edit next to the close, opening the character's editor for those who may edit it; it doesn't repeat the name the sheet shows (plan 89). | MVP |
| STG-65 | While the live Stage is **paused**, players, viewers and the live link's screen keep it **as it was when the pause began** (plan 113): nothing the DM changes shows (scene, creatures, values on cards, Sets), on a reload too. Resuming shows it as it is. Someone who joins during the pause keeps what they first see. | MVP |
| STG-66 | The pause **follows the live Stage** (plan 113): another Stage made live during a pause is paused too and shows to players only when the DM resumes. | MVP |
| STG-67 | What is **hidden from players** and seen by the DM is drawn whole, never faded, with a 5 px dashed yellow outline and a "Hidden" tag in the same dashed yellow (cards, Sets hidden or put away, desk pieces; smaller: conditions, card values, rows in settings). | MVP |
| STG-68 | A Set moved or resized on the Stage stays as dropped until the server has its last change; a new drag starts from where it is on screen. | MVP |

## Sets (SET)

Set types. The **first version** ships the Creature panel (SET-11 to SET-20); the other MVP Sets follow.

| ID | Requirement | Priority |
|----|-------------|----------|
| SET-1 | **Image** Set: shows an image (handout, portrait, scene art). | MVP |
| SET-2 | **Map** Set: a location's map on a Stage (SET-40 to SET-49, SET-53); resources linked on tiles. | Done in SET-40..49 |
| SET-3 | **Battle grid** Set: square grid over an optional background; Actors are creatures placed on cells. | MVP |
| SET-4 | **Relationship graph** Set: shows the result of a graph query (see REL-8) on a Stage, with a saved layout. | MVP |
| SET-5 | Actors inside a Set can be linked to Saga resources (character, item, location, document) or be free-form. | MVP |
| SET-6 | Per-Actor visibility inside a Set (e.g. a hidden monster on the grid). | MVP |
| SET-7 | Document Set (show a letter or text document). | Later |
| SET-8 | Fog of war on map Sets. Covered by LOC-8..10 and SET-43. | Done |
| SET-9 | Hex grid. Covered by LOC-6. | Done |
| SET-10 | Initiative / turn tracker Set. Covered by the Actors Scene's order and turns (SET-31 to SET-34). | Done in SET-31..34 |
| SET-11 | **Actors Scene** Set (first version: Creature panel): Character resources shown as cards (picture, name, chosen attributes). | MVP (v1) |
| SET-22 | Card names that don't fit are abbreviated from the last word back; the full name shows on hover. | MVP (v1) |
| SET-12 | Card style: face (face crop on top, name band over it, values below), none (name band, values), full (picture as background, name band on top, values band at the bottom), and the sheet drawn in the card. Every card is one size in the card ratio (SET-82). | MVP (v1) |
| SET-13 | Cards are displayed by **display templates** (DSP), not per-card settings: the scene picks a template per character type (default: the type's; plan 40, was per category). No per-group or per-member audience on values. | MVP (v1) |
| SET-14 | Discrete threshold for counters, shown as icons; players only receive how many are lit (and how many there are). Changed by plan 57: the number of icons, their look and where they go are the element's (DSP-35, DSP-36); it was 4 icons: full, above A (random 60-90%), above B (random 30% to A-10%), above zero. | MVP (v1, changed) |
| SET-15 | Admins always see real values (on hover) and hidden cards (ghosted). | MVP (v1) |
| SET-16 | Arrangement: layout (grid, row, circle, turn bar, boundary, free, scatter, standee) and order (SET-31), per tab, chosen in the Play view. | MVP (v1) |
| SET-17 | Attention: highlight one card, spotlight (dim the others), grab attention on a card. | MVP (v1) |
| SET-18 | Animations: bar chip on damage/heal, ball pop, cards gliding when rearranged, defeated fade. | MVP (v1) |
| SET-19 | Hide/reveal a card for players in one click (per tab), reveal all. New cards start hidden from players. Clicking a card opens the character's sheet (players; DM through the card menu). | MVP (v1) |
| SET-20 | DM value editor on a card (Play view): type a value or a change, or −X −Y OK +Y +X with steps scaled to the value. | MVP (v1) |
| SET-21 | The DM's card marks values players see differently (another style, on hover, or not at all). | MVP (v1) |
| SET-23 | **Hover tray**: values set to "hover" show in a tray under the card while the pointer is on it. | MVP (v1) |
| SET-25 | **Tabs** in the Actors Scene: players see the active tab; the DM switches it in one click. New scenes get Exploration, Dialog and Combat; the DM adds, renames, reorders and deletes tabs. | MVP |
| SET-26 | The **cast** (the scene's creatures) is the same in every tab. Each tab has, per creature, shown or hidden to players and its free position, and its own layout, spacing, order, turn controls and turn, highlight and spotlight. Card style and templates are the scene's. | MVP |
| SET-27 | Add creatures to the scene: characters and **groups** in one picker; active player parties first and preselected; a group adds its creatures once (counts become instances); groups can be added again. "Add and reveal" reveals them in the tab being built or played only. Deleting a tab never removes creatures; "Remove from the scene" does. | MVP |
| SET-28 | **Initiative flow** for grid, row and circle: static (cards keep their places) or rotate (the current creature is always first / on top). | MVP |
| SET-29 | **Turn bar** layout: cards in order in a bar at the top; the current creature leaves the bar and shows scaled up in the centre, with a draw animation on every turn change. | MVP |
| SET-30 | **Boundary** layout: player characters in a cluster on the left, the others in one on the right (SET-121); a **neutral zone** (% of the width, empty, in the middle); **scatter** in px (each card's random x and y shift, up to that value). | MVP |
| SET-31 | Order per tab (a list): custom or by any number, counter (current value) or calculated variable characters have (plan 38; highest first). The turn order a Saga starts with is any character number. **Order tray**: cards in order with move up/down and the sort value editable in place; moving while sorted switches to custom, keeping the order. | MVP |
| SET-32 | **Turn controls** (a tab option): start, previous, next, end, with the round; defeated creatures are skipped. DM only. | MVP |
| SET-33 | **Current-turn highlight** on the creature whose turn it is, separate from the DM's highlight, also for players (unless the card is hidden). | MVP |
| SET-34 | Players receive only the active tab: its shown cards, in order, with no initiative values, and the current turn only when that card is shown. | MVP |
| SET-35 | The current-turn highlight and the "Turn" tag use the card's **group color** (the group it was added with, else the character's first group; theme blue without one). The tag sits outside the card, centred above it. | MVP |
| SET-36 | Turn controls are the scene's *Turns* toolbar (Play, DM only); the tabs and, in Build, "+ Add creatures" are its main options, in the Set bar (STG-28). | MVP |
| SET-37 | A card's menu lists the tabs it is **shown in**, one click each, and "Remove from the scene". | MVP |
| SET-38 | Every layout has a **top margin** (px from the scene's top to the first cards; default 50, was "distance to top"). | MVP |
| SET-39 | Grid and turn bar have separate **horizontal** and **vertical space** (turn bar: in the bar, and from the bar to the drawn card); a row has horizontal space. | MVP |
| SET-40 | **Map** Set (was the World map): the DM adds locations (its actors) and shows one at a time; its main option in the Set bar (DM) is a picker of locations (SET-71); clicking a linked location that's in the Set shows it. | MVP |
| SET-41 | Per role (players, viewers): may they click resources on the map to open them (another map, a character's view, an item)? The DM always can. | MVP |
| SET-42 | Players receive only the shown location, as their fog allows (the composed picture, their fog states, links on tiles they know, paths shared with them). | MVP |
| SET-43 | The Map draws its fog with one of the Saga's **fog presets** (LOC-21..23), picked in its settings or Play menu; the Local map draws it flat. | MVP |
| SET-44 | (Moved to LOC-22: the fog's display, style, colours and controls are a preset's.) | Done in LOC-22 |
| SET-45 | Play tools on the map: point, reveal / known / hide (paint the fog with a brush), highlight tiles, and the full editor (fog, links, paths, regions, pictures, grid) in a modal that takes the whole window: the same tools as the location page. | MVP |
| SET-46 | **Highlight** tiles (brush sizes; a stroke from a highlighted tile removes) or a region; **on / off** keeps the tiles to show again; **grab attention** on them (every view centres and zooms on them; the ⚙ menu's grab attention goes to a shown highlight). The highlight zone: every other tile much darker; the highlighted tiles keep their look, with a splined border as thick as a normal path. | MVP |
| SET-47 | The DM sees the map through the fog (dimmed), and the fog as players see it. | MVP |
| SET-49 | Grab attention can target something of a Set type's own (map tiles), validated by the Set type. | MVP |
| SET-51 | Map Sets zoom and pan inside the map (wheel, the *Zoom* toolbar, drag once zoomed) for everyone; grab attention fits the map again. | MVP |
| SET-52 | **Timeline Set**: the horizontal timeline on a Stage; the DM picks whose knowledge (groups; players by default), dates or an era, event types, and whether events start expanded; everyone pans and zooms; clicking shows or hides an event's box; it updates live. | MVP |
| SET-53 | **One Map Set**: the Local map is merged into the Map (old Local maps become Maps, players' clicks off). | MVP |
| SET-54 | **Grab attention** on a Map: every view takes the DM's zoom and centre (its own Set size), out of the Highlight tool; the ⚙ menu's shows the whole map. | MVP |
| SET-55 | **Pings**: players and the DM (not viewers) ping a tile of a Map on the live Stage (📍 Ping then a tile, or Alt+click); whoever sees the Set (live link too) sees it glow in the pinger's colour with a contour, a pin and their name for 10 s, and a notice in the screen's top right corner (clicking it zooms the map to the tile; SET-67); nothing stored; at most twice a second each. | MVP |
| SET-56 | The DM drags **tokens** on a Map in Play (Point); they snap to tiles. Others the DM lets move one drag it too (SET-99). | MVP (changed) |
| SET-91 | A Map Set's **zoom and centre** are each viewer's, kept per location when they go to another Stage and back (and on reload), until the DM grabs attention again (plan 39). | MVP |
| SET-92 | Dragging a token: drawn over every token; **where it was** (dashed) and **where it would land** (bright) are highlighted, with **"Distance moved"** in tiles × the grid's distance per tile (square diagonals count one; hex steps). | MVP |
| SET-93 | On the live Stage, the others see a token being dragged **as it's dragged** (where it would land, where it was, the distance), each only where they'd see the token; nothing is saved until the drop. | MVP |
| SET-57 | **Desktop** Set: the DM lays pieces for the players: characters, items, documents and pictures; each has an eye (shown to players or only to the DM). | MVP |
| SET-58 | Desktop layout: **Auto** (rows at one scale filling the desk, no piece taller than 40% of it), **Free** (each piece's place, size, angle: move, resize, rotate with Shift snapping) or **Focus** (SET-88); dragging in Auto switches to Free keeping every place; places are fractions of the desk. | MVP |
| SET-59 | Desktop characters show as a card (face, full, values) or as their sheet, in a template of their kind; documents show the page the DM turns to. | MVP |
| SET-60 | The Desktop **item card**: picture, name banner, type, its first choice variable as a tier gem (colour by the option's place), its template's values; tilt and sheen, the top tier shimmers. | MVP |
| SET-61 | **Temporary files** in the Stage core: an actor's own upload (`temp_file_id`) is deleted with the actor, its Set or its Stage, and copied when the Stage is duplicated. | MVP |
| SET-62 | **Dice roller** Set: roll types (from the Saga template; the DM changes them per Set): name, dice (d4 to d100, d100 as two d10s), read as sum, highest, lowest, sum above or below X, and a modifier. | MVP |
| SET-63 | The dice **tray** (one toolbar the DM places): its columns are the roll types; at the bottom minimize (to one button), Roll, Clear (your row), Clear all (the DM) and the roll-type buttons, a number in a circle over each for how many you're about to roll (click: one less); results above (SET-66); the 3D dice waiting over it, in the band by the tray's edge (bottom, top, left, right: a setting; the dice are thrown from it), clear of its controls. The same roll again joins your group (read together). It never minimizes by itself. | MVP |
| SET-64 | 3D dice (three.js): textures, normal maps, glow, chamfered edges; the throw flies, bounces off the Set's edges and each other, tumbles and lands on the server's values; the same seed gives the same throw. Dice land flat with their value face up and its number upright (a d4: a crystal, its value on top; a d2: a coin). | MVP |
| SET-65 | **The DM's pick**: clicking a waiting die (anyone's) picks the value it lands on; players never receive it. | MVP |
| SET-66 | Roll **results**: one row per roll on the Set (the latest 4 shown; the rest on demand), the roller's name on the left, each roll type's result in its column over its button, its dice (counted ones standing out) in small print. The Set may be transparent and lets clicks through when no dice are on it. Members act on Sets through the Set contract's `act`. | MVP |
| SET-67 | **Ping notices**: every ping also shows a notice in the top right corner of the screen ("Ana pinged") for 10 s, for everyone who sees the map; clicking it centres and zooms that map on the pinged tile. | MVP |
| SET-68 | Dice **speed** (Set settings, a slider): half to five times the first speed (default 2×); its last step is **instant** (the dice appear landed). | MVP |
| SET-69 | Dice **size** (Set settings, a slider): 60% to 180%. | MVP |
| SET-70 | (Changed by SET-63: the roll buttons moved from the main toolbar to the tray.) | MVP |
| SET-71 | The Map's main option is the shown location: a picker with the Set's locations on top and every other location below; picking one not on the Set adds it and shows it. | MVP |
| SET-72 | The Relationship graph and Timeline Sets: "What it shows…" (main option, Play) opens their settings in a window (whose knowledge, the query or the dates...); their settings have **Delete**. | MVP |
| SET-73 | The Desktop's **background**: a slider (0–100%, default 78%) for its panel's opacity (0: see-through, no frame). An empty desk is invisible (no panel, no message) and lets clicks through (Build still outlines it). | MVP |
| SET-74 | **Your preparation is yours**: each member's waiting dice are their own (players get only theirs; the DM everyone's); Roll throws only yours; several members can prepare and roll at once. | MVP |
| SET-75 | **Who can roll** (dice settings): every player who sees it (default), or some groups and members; the DM always; the server refuses the others. | MVP |
| SET-76 | **Rolls stay** on the Set until their roller clears their row or the DM clears every row (at most 12 rolls, 60 dice: the oldest go); new throws bounce off the dice already there; rolls already there when a screen opens rest where they are. | MVP |
| SET-77 | Dice shapes: a **d2** (a coin: 1 and 2 on its faces) for roll types; the **d4** is a crystal (a square prism with pointed ends, its value on the long face on top). | MVP |
| SET-78 | **Hiding rolled dice**: the DM's eye in the tray hides the rolled 3D dice for everyone (the results stay; a new roll shows them again); clicking a rolled die hides it for whoever clicked. The Set lets clicks through unless dice are waiting in the tray; rolled dice still catch their own clicks. | MVP |
| SET-79 | The Map Set's **layer**: in the Set bar next to the location, the layer players see (per location). | MVP |
| SET-50 | Map Sets draw the grid only on known and visible tiles (not in the fog, nor its soft edge); in Build, everywhere. | MVP |
| SET-24 | Panel **spacing**: gap between cards in grid/row; in a circle, more spacing makes a bigger circle. Set in the Play view (live preview while dragging). | MVP (v1) |
| SET-80 | The Map's **tools** in Play, grouped: **Select** (drag the map; a token's menu: a character's sheet with its actions, focus, grab attention, hide or show), **Move** (drag tokens or the map; a click moves a token to another layer), **Highlight**, **Grab attention** · **Reveal**, **Known**, **Hide** · **Full editor**. | MVP |
| SET-81 | The Map's main options end with a **token picker**: picking one focuses the DM's view on it (players aren't moved). | MVP |
| SET-82 | Every Actors Scene card is **one size in the card ratio** (5:7), whatever its style and values: values grow its value band over the picture (the face keeps its band and a strip), what doesn't fit is cut. | MVP |
| SET-83 | Layouts that start from an edge (grid, row, boundary, free) have a **sides margin** (default 50 px). | MVP |
| SET-84 | Boundary **scatter** gives each card its own stable shift, from minus to plus the value on x and on y, kept on the scene. | MVP |
| SET-85 | Each tab's **default card style** and, on a turn bar, its **evidence card style** (the current creature): face, full, none or the sheet, picked from a list in the tab's layout settings (plan 36; they were the scene's). A new tab takes the active tab's. | MVP |
| SET-86 | Every layout has a **card size** (50–200 %); the turn bar a **current turn card size** (50–300 %, at most what fits). | MVP |
| SET-87 | **Hover trays** (cards and tokens) open 5 px away, tied to the card or token by a line from its centre to the tray's, under both. | MVP |
| SET-88 | Desktop **Focus** layout: one piece as big as fits in the middle (50 px from the top and above the row), the others in a **row** at the bottom (100 px tall in their shapes, 50 px from the bottom, at most 50 px apart, narrowing to overlap to fit), the focused piece's place left empty; no move, resize or rotate. On a short desk the margins and the row shrink together (at most half its height). | MVP |
| SET-89 | **Focus** in a piece's bar (after its eye), from any layout: that piece to the middle, the desk in Focus. **‹ ›** in circles at the row's ends (the DM's) bring the previous or next piece, stopping at the ends. Players see the piece in focus unless it's hidden from them. | MVP |
| SET-90 | Desktop pieces glide to new places; a piece drawn big keeps its pictures sharp (asked for at the size they're seen). | MVP |
| SET-94 | The Map Set's **menu row** (Play): ✎ full editor, location, layer, ◎ grab attention, then the map tools (Selection, Fog, Links, Tokens, Paths, Regions, Labels), each opening its tools in the tool row. No map tools toolbar on the Stage and no fold; the Zoom toolbar stays. | MVP |
| SET-95 | **One map tools bar** for the Map Set and the map editor: a kind of things starts its row with ☰ (the layer's list: select, eye, rename, delete) and ＋ (add one, selected, ready to draw or place), then the selected one's tools (paths: draw, undo, reverse, clear, colour, width, line, shape, tail, head, progress; the others alike). A click on a thing on the map picks it. Esc steps back. | MVP |
| SET-96 | **Grab attention feedback** for the DM: the button pulses, a frame flashes around what players now see, a notice says so (or that the Stage isn't live). | MVP |
| SET-97 | Path and region border widths: **thin, normal (the default), bold**. | MVP |
| SET-98 | The 3D dice's shadow is darker (opacity 0.5). | MVP |
| SET-99 | A token's **Moved by**: DM only (default), Players, Its players (a character's players in control; an item's owners), Anyone (players and viewers); and **When** (character tokens): Always or **On its turn** (its character, or one of its instances, is the current creature of an Actors Scene's shown tab with turns running, on the same Stage). The DM always moves every token. | MVP |
| SET-100 | Members the token lets move it move it on the live Stage's map: planned (SET-106; plan 59: they no longer drag it), only through and onto tiles they know; the server checks every move (who, when, fog, the shown layer, the route). | MVP (changed) |
| SET-101 | A token being dragged shows an **arrow** from the centre of where it was to the centre of where it would land, for whoever sees the drag. | MVP |
| SET-102 | A click on a character's token a player can see opens its sheet. | MVP |
| SET-103 | A dragged token's landing tiles and its arrow are in its owner's colour (its token colour; no player: gold). | MVP |
| SET-104 | The Actors Scene's current turn (frame, Turn tag) and the DM's highlight are in the character's owner's colour (no player: the theme's). | MVP |
| SET-105 | **Players' Set bar**: players and viewers get the DM's Set bar, in the same place, with only what they may do: Actions (players) and the Sets with a menu for them (the Map: Select, Move). Toolbars the DM placed (the dice tray, the map's Zoom with Ping) stay where they are for everyone, with what each may use. | MVP (changed) |
| SET-106 | **Planned moves**: a token's move is planned tile by tile (each touching the last) or to a far tile (the cheapest route, A*, around blocked tiles and, for players, through tiles they know), with Undo, ✓ Move and ✕; players plan from their bar (Move), the DM with Selection's Plan (the DM also drags). | MVP |
| SET-107 | A move being planned shows to everyone who sees the token along it: its route in the token's owner's colour, a dot per step, and what it counts in the map's units. | MVP |
| SET-108 | A planned move made, its token **goes along its route** for everyone (the mover at once; the others from the server), at the Map Set's **planned moves' speed** (1 to 10, default 5; 10: at once). | MVP |
| SET-109 | A **Panels** Set: rectangles and lines that frame or divide the Stage, under the other Sets; live, only shown or put away (the eye), catching no clicks. | MVP |
| SET-110 | In Build the DM draws a Panels Set's **rectangles** (drag) and **lines** (click points; double-click or Enter ends, Esc drops), from its tools in the Set bar's menu row. | MVP |
| SET-111 | Shapes are picked (Select), moved by dragging, rectangles resized by their corner, brought forward or back, and deleted (a button or the Delete key). | MVP |
| SET-112 | A rectangle's look: rounded corners, fill (flat, gradient, radial; colours, angle, opacity), an effect (blur what's under it, frosted glass, glow, inner shadow; its size) and a border (thickness, 0 for none; colour). | MVP |
| SET-113 | A line's look: colour, thickness, style (solid, dashed, dotted), rounded corners and opacity. | MVP |
| SET-114 | The dice tray's **Roll** and **Call off** (your waiting dice back out, your rolls stay) at the end of your waiting dice; Roll on a solid background (plan 66). | MVP |
| SET-115 | The DM sees the number picked for a waiting die over it (players never). | MVP |
| SET-116 | Actors Scene **takes** (plan 96): a scene holds takes, each with its own creatures (instances with their own values), per tab which ones players see and where (free positions), their custom order, turns, highlight, spotlight and conditions' moments, and its notes. The tabs (names, layouts, settings, "order by" too) and the active tab are the scene's, the same in every take. Players get only the **live** take; scenes from before keep their content as Take 1. | MVP |
| SET-117 | The scene's main toolbar holds a **take dropdown**: in Play picking a take makes it live in one click; in Build it prepares it (players don't follow, a note says which take they see). Its last option, "＋ New take…", makes one, empty or a copy of the take shown (creatures, instances' values, reveals, order, notes; turns start over); in Play it goes live. | MVP |
| SET-118 | Takes are renamed, reordered, deleted (its creatures with it; a scene keeps one) and made live from Build's side panel; Play's ⚙ menu switches them. A non-instanceable character is at most once per take; instances are numbered per take. | MVP |
| SET-119 | The scene's main toolbar, after the Set's own buttons: **＋** (Add creatures, Play and Build, into the take shown), the **Notes** button (shows or hides the Notes toolbar; per person, kept in this browser), the take dropdown, a divider, then the tabs. | MVP |
| SET-120 | **Notes** (DM only): each take has notes, a title and a text, that only admins receive. The scene's **Notes** toolbar (placed like its other toolbars) lists their titles; a click opens the whole note; the DM adds, edits, reorders and deletes them. | MVP |
| SET-121 | Boundary **clusters** (plan 97): each side's cards in a cluster centred in its region (its half less the neutral zone, inside the margins): ⌈√n⌉ columns, full rows from the top and the last centred (3 cards: a triangle), each row filling from the scene's edge inwards. A side that doesn't fit at the card size shrinks its cards (on its own, down to 25 %), taking another split when it keeps cards over 10 % bigger. | MVP |
| SET-122 | The scene's **card shadow** (plan 98): every card drops a shadow of the scene's **size** (0–80 px, default 20) and **opacity** (0–100 %, default 50), set in Build under Actors Scene; the same for every tab, take and viewer; kept in Saga templates. | MVP |
| SET-123 | **Roll requests** (plan 107, the Dice roller): the DM asks characters for a roll from the tray's **Ask** button: one of the Set's roll types, maybe a character variable whose value is added (a number, a counter's current value, a calculated value), a name (else the variable's, else the roll's), and who: character groups (their characters) and characters (the active player party picked at first; the form starts from the last request). At most 8 requests waiting, 30 characters each. | MVP |
| SET-124 | Each asked character gets a **roll prompt** at the top of the tray (minimized too): its players in control get theirs (whoever "rolls" on the tray), the DM all of them; nobody else gets any. A click rolls it: the server throws the dice, reads them by the roll type and adds the character's **effective** value of the variable at that moment (conditions counted). The DM clicks any prompt to roll it for its player (in that player's dice and row, marked "rolled by"), and calls off a prompt or a whole request; a request is over once its prompts are rolled or called off. Players can't answer while the Stage is paused. | MVP |
| SET-125 | A request's **answer** is a roll like any other (thrown in 3D, a row that stays): who rolled, the character, the request's name, the total in its roll type's column with the dice's result and the bonus under it. | MVP |
| SET-126 | The DM **picks what a request's dice land on**, unseen: for every prompt when asking, or prompt by prompt (one number per die; the others roll). The roll lands on them with the usual throw; the pick is sent only to the DM, who sees it on the prompt, and nothing in the result says it was picked. | MVP |
| SET-127 | The tray's **spotlight** (the DM's flashlight, after Clear, Clear all and the eye; plan 107): the whole Stage goes much darker (80%) under the dice, which stay bright, with a ring of light around the rolled dice lying on each screen (dice close together share one), each ring with the name of whoever rolled its dice, once per roller, by one of their dice (under it when that's free), never on a die nor on another name, in their colour, outlined white when the colour is dark and black when it's light, under the Set bar and the toolbars, never catching clicks; it fades in and stays until it's turned off, or until a new roll, a cleared row (Clear, Clear all) or the rolled dice being hidden or shown, which turn it off at once. Only the DM has the button: it lights every screen showing the Set (the live link's too), and a click while it's on turns it off for everyone. Disabled with no rolled dice showing; no pulsing with reduced motion. | MVP |
| SET-128 | A roll request for a variable with **named rolls** and no roll type picked (plan 112): each prompt offers the named rolls this dice roller can make, and **whoever rolls picks one** (the DM too, rolling for a player); the row says which. The ask form lists what's added by category and proposes "Their pick" for such a variable; the DM's pick of what the dice land on holds whichever is thrown. | MVP |
| SET-129 | **Rolling from a sheet** (plan 112): on a Stage with a Dice roller the viewer may roll on, a sheet's value with named rolls is marked; a click offers its rolls, a pick throws it on the Dice roller for that character (its players in control, or the DM) and closes the sheet. Not while paused (players), not for an encounter's instance. | MVP |
| SET-130 | A die added to the tray appears **once**: when the server's tray arrives, its dice take the place of the ones shown ahead in the same frame, with no second drop. | MVP |
| SET-131 | An Actors Scene card dragged (Free layout, custom order) **stays where it's dropped** until the server has it: it moves once. | MVP |
| SET-132 | An Actors Scene tab can be ordered **by group** (plan 113), right under "My order": the character group's name, then the character's, both alphabetical. A creature in several groups goes under its first by name among those with another creature of the take; one with no such group goes last. | MVP |
| SET-133 | A take may keep **its own layout** for a tab: under Layout, "Use tab options" is ticked as a take starts (the tab's layout and settings); unticked, the take has its own layout type and every layout setting, starting from the tab's. It may keep **its own order** ("Only in this take", under Order). Without, it follows the tab's. | MVP |
| SET-134 | A Desktop Set holds a **list of desktops** (plan 113), each with its own pieces, arrangement, space and background. Players see one; the DM adds, renames, reorders and deletes them (a deleted one's pieces and pictures go with it; at least one stays). | MVP |
| SET-135 | The Desktop's dropdown (first in its main toolbar, the players' marked ●): in Play picking a desktop switches the players to it; in Build it prepares it while players keep theirs, and "Show to players" switches them. Switching isn't an undo step; adding, renaming, moving and deleting are. | MVP |
| SET-136 | A desk from before the list is its Set's "Desktop 1", pieces and arrangement kept. | MVP |
| SET-137 | The scene's ⚙ shows the layouts in a **grid** (four to a row, the label above), so the menu fits the screen. | MVP |
| SET-138 | An Actors Scene layout **Scatter**: each card at a random place of the room inside the margins, none over another, the same on every screen; when they don't fit, all the cards get smaller (down to 30 %), then overlap as little as they can. Its options: space between cards, a **seed** (default 1234) and Shuffle (another seed). No order option and no reordering by drag. | MVP |
| SET-139 | Cards **float**: every layout but the turn bar has a **float distance** (0-60 px, default 0) and a **float speed** (0-100 %, default 30); with both above 0 each card drifts around its place with its own direction, reach and pace. Each browser draws its own drift (nothing is sent; screens differ). A card stops under the pointer, while dragged and while its menu is open; no float in Build or with reduced motion. | MVP |
| SET-140 | What the DM drags on a Set (a scene's card or order, a Desktop's piece, a Panels shape, a map token) stays where it was dropped until the server has its last change; a new drag starts from where it is on screen; changes are sent in the order made. | MVP |
| SET-141 | Actors Scene layout **Standee** (plan 116): each creature's standee picture in use stands on the scene's bottom as a cutout (a picture of its own or one of the app's silhouettes), its height the tab's **total height** (% of the scene's height) times the character's height over the **tallest character** setting (cm; someone taller present becomes the measure), spread over the width with equal distances between them and to the edges; too many: all smaller (down to 30 %), then overlapping. **Negative height** leaves that many cm of every character's bottom out of the scene: it only chooses what shows of the picture, each character keeping the place its height gives it, drawn bigger in it. Defaults: total height 75 %, tallest 200 cm, status bar 150 px, negative height 30 cm, looking to the centre on. Each viewer's scene is laid out with the standees that viewer has. **Looking to the centre** flips pictures to look to the middle. Order as any tab; a drag reorders. | MVP |
| SET-142 | The Standee layout's **status bar**: a band along the scene's bottom, edge to edge, of the tab's height, 80 % opaque and fading out above; each creature's values (its display template's Standee mode) on it, under its standee. | MVP |
| SET-143 | Standees and attention: a **highlighted** standee gets a ray of light from the top of the scene; a **spotlit** one steps to the middle of the row at its own size and the others fade. | MVP |
| SET-144 | A card's **full picture** fills the card in its proportions, cut from its top down (a figure's head stays, its feet go). | MVP |
| SET-145 | The Actors Scene's **layout sliders** keep what the user set, on the slider and on the scene, while they are dragged and until the server has the last change: moving one again before the earlier answer arrives doesn't bring the old value back. | MVP |
| SET-146 | The Standee layout's **crowded gap** (−50 to 50 % of a standee's width, default 0): the least distance between neighbours before a crowded scene makes them smaller; under 0 they may overlap that much first. Overlapping standees' values keep to the width that is each one's own. A standee has the scene's card shadow around its outline. | MVP |
| SET-147 | **Roll as** (plan 120): whoever rolls on a Dice roller rolls as one of the characters they control, picked next to Roll: the first one by default, kept in the browser per Saga. A player with no character rolls as themself; the DM rolls as themself unless they pick a character (any a roll can be asked of). | MVP |
| SET-148 | A roll is **named after its character** (plan 120), by the name players see, wherever a roll says who made it (the tray's rows, the spotlight): tray rolls, roll requests' answers, rolls from a sheet and an action's dice alike. Who threw it stays beside it (the row's tooltip); the dice keep their player's colour and style. | MVP |
| SET-149 | **Rolling from a sheet** (plan 120): a value with named rolls is clicked to roll it, also when it can be changed (its editor, the rolls under it); a **block's name** lists every roll of the block's values. Only for whose rolls they are: the DM and the character's players in control. | MVP |
| SET-150 | The DM clicking a roll on the sheet of a **player's character** gets each way to roll twice (plan 120): **Roll** (the DM rolls it) and **Ask the player to roll**: a roll request for that character, variable and named roll, waiting in the tray like any other. | MVP |
| SET-151 | Set type **EFX - Actions** (plan 122): when a character uses an ability, the live Stage shows it to everyone for a moment, then it goes; one at a time, in order. Full screen, transparent, and it never catches clicks. A browser that arrives doesn't replay what already happened. | MVP |
| SET-152 | Its settings, the DM's: the spell's **sigil** or the name only; **animated** (drawn stroke by stroke) or still; drifting lights; who and what in words; **where**: on the caster's card or standee in the Actors Scene (inside it, over a dark film; no card on the Stage: the centre) or at the centre of the screen; the centre's size, the film's darkness, how long it stays. **Test** and **Clear**. | MVP |
| SET-153 | Sigils are drawn by the spellbook's sigil player in a sandboxed frame, sized so each sigil fills it; the live link's screen shows them too (the player holds no spell text and needs no sign-in). | MVP |
| SET-154 | EFX - Actions shows everything done on the live Stage (plan 139): a spell cast from a sheet and every action run on a character, an instance or a group (not the ones only the DM is told about; an action that pays for a spell shows once, as the spell). Each **action kind** (spell, ability, common, system) has its own settings: display (not shown, on the character, full screen), style for spells (sigil, info only), a sigil's animation, drawing seconds, lights and words, the film, how long it stays, its size in the middle. Test per kind, Clear, Delete. A Set kept with one group of settings has them for its spells and abilities. | MVP |
| SET-155 | EFX - Actions has the style **Simplified** (plan 141), for every kind: the action effect attached to what was done plays on the card of every character it was done by (several when a group's action triggered it on them, SET-156; none on the Stage: the middle), all at once, with the level used at its centre when the effect says so (a cantrip: none). The styles cascade: Sigil, for what has no sigil Simplified, for what has no effect attached Info only. The Stage sets no effect up: it picks the style, and the film behind is the kind's. | MVP |
| SET-156 | What EFX - Actions shows is always a **character's** action (plan 144). A **group's action shows nothing itself**: each character action it triggers is shown as that action's kind is set up (not shown, on the character, full screen; sigil, simplified, words), once for all the characters it ran on together: on each one's card, or once in the middle. | MVP |
| SET-157 | Where a kind shows **on the character**, what a group's action made characters do shows only on the characters that are on the Stage: with none of them there, nothing shows, never in the middle in their place (plan 145). A character's own action still shows in the middle when it has no card. | MVP |

## Display templates (DSP)

How characters are displayed, configured once. See `implementation/04-display-templates.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| DSP-1 | Display templates per kind (characters first): a catalog the DM creates, edits, duplicates and deletes. | MVP (v1) |
| DSP-2 | Each type (characters and items) has a default template, chosen on the templates page (Template → kind → Display templates) with the template picker. Built-in templates are created from the ruleset: one per character type (DSP-20) and one per item type left without a default. A template that is a type's default can't be deleted (plan 40; categories' defaults went with them). | MVP (v1) |
| DSP-3 | A template defines each display mode: cards (face, full, none), the standee, the **sheet** and the token. | MVP (v1, changed) |
| DSP-4 | Each mode has a **player view** and a **DM view** with the same options: its regions' element lists (DSP-12..14). | MVP (v1, changed) |
| DSP-5 | Regions per mode: DSP-15 (cards), DSP-17 (the sheet), DSP-21 (token), DSP-47 (standee). Replaces the first version's places (card, hover, shown, highlight, body, hidden). | MVP (v1, changed) |
| DSP-6 | Sets showing characters use the type's default template; the DM may pick another per type for that Set. Nothing else to set when adding characters. | MVP (v1) |
| DSP-7 | The template editor shows a live preview with a chosen character, for the view being edited, as the server renders it. | MVP (v1) |
| DSP-8 | Character **sheet** (modal): the picture top left, the name and the header's values beside it, the page body below, one page at a time: the header stays while the pages change. | MVP (v1, changed) |
| DSP-9 | Values not in the players' view never reach players; discrete values carry only the level; a character's controllers also see on its sheet what the ruleset lets them see. | MVP (v1) |
| DSP-10 | Template changes reach open Stages live. | MVP (v1) |
| DSP-11 | Templates for other kinds (items, locations), and a template per character. | Later |
| DSP-12 | Each region of a display mode is an ordered **list of elements** the DM adds, orders, moves between regions and removes; what isn't added isn't shown (no "hidden" place). An element shows once per view. | MVP |
| DSP-13 | Elements: the type's values and **system elements**: Name, Type (was Category), Group. | MVP |
| DSP-14 | Each element has a **value style** (bar, number, discrete for counters; number for numbers; text otherwise) and a **view style**: bar shape (round, rounded, flat; DSP-33) and gradient; a bar's or a counter's number's value (DSP-34); discrete icons (DSP-35, DSP-36); color (theme, group, template, player: the token colour; text values take it too); number color (contrast, theme, black, white; bar and number styles); show its name or not. | MVP |
| DSP-15 | Card regions (face, full, none): top (1, the name by default), bottom, hover left, hover right, hover bottom. | MVP |
| DSP-17 | The sheet's regions: **header** (at most 12, by the picture, bigger; a template made by the app fills the first 4) and **page body**. A view of the sheet holds up to 300 elements (cards, the standee and the token: 40). | MVP (changed) |
| DSP-18 | Each template has a **color** (palette or any color), used by elements colored "template". | MVP |
| DSP-19 | Character pictures are shown either in the **card ratio** (5:7: full cards) or as their **face crop** (1:1: face cards, the sheet, small portraits). | MVP |
| DSP-20 | Each character type gets its own built-in template (made from it) as its default (plan 40; was each category). | MVP |
| DSP-21 | A **Token** display mode (the map token of characters of the template): regions **on the token**, **hover over** (over the token itself; plan 37) and **hover left / right / top (the name by default) / bottom**, shown while the pointer is on the token (each tray fits its content, against the token, growing away from it); used by mobile tokens and map links of characters. | MVP |
| DSP-22 | The template holds the token's **border style**: Gradient (default), Simple, Chip; the template editor previews the token with its values. | MVP |
| DSP-23 | Every card and sheet has a thin **gradient frame** (4–5 px) in the token colour (the player's; several: white; none: black; an item's from its owners). Text over pictures (full cards) has a 50% black drop shadow. | MVP |
| DSP-24 | Display templates show a character's **archetypes**: all (`@archetypes`) or one category's (`@archetypes:<category>`), as "Dwarf", "Warrior 4". | MVP |
| DSP-25 | Token hover trays fit their content with a small margin: a value without its name takes no room for one. | MVP |
| DSP-26 | The display template editor copies the other view's lists for the mode being edited (**Copy DM view** / **Copy player view**). | MVP |
| DSP-27 | **Display templates** are a sub-tab of Saga → Template → Characters and → Items, for that kind (plan 38; a tab of their own in plan 34); the editor stays its own page. | MVP |
| DSP-28 | Cards can be drawn as the **sheet**, in the card's size (a small face by the name, the header's first four values, the page in one column); in Play the DM clicks its numbers and counters to change them, as on the other styles (plan 37). | MVP |
| DSP-29 | A card's value band fits what it shows: a value whose name isn't shown takes only its display's height (the DM's mark for values players see otherwise sits on its corner). | MVP |
| DSP-32 | Sheets drawn on the Stage (a Desktop piece, a card) have the card's background. | MVP |
| DSP-33 | A bar's shape is **Round** (a pill), **Rounded** (rounded corners) or **Flat** (square corners); templates made before keep their look (their "rounded" is Round, their "flat" Rounded). Bars fill from the counter's min to its max. | MVP |
| DSP-34 | A bar, or a counter shown as a number, writes its **value**: None, Current / Max (the default) or Percentage (0–100 from the min to the max, whole; never 0% above the min nor 100% below the max). Players receive the exact numbers only with Current / Max; otherwise only the percentage. | MVP |
| DSP-35 | Discrete icons: **Balls, Hearts, Diamonds, Squares, Stars, Bars** (half as wide as tall), picked from a list; **number of icons** 1–10 and **icon spacing** 0–50 px (sliders saving when they stop); a row wider than its room is drawn smaller, on one line; **hide when full**: no icons, and nothing sent to the viewer, while the value is at its max. | MVP |
| DSP-36 | Discrete **logic**: **Precise** (even shares: an icon goes when its share is lost), **Full variant** (each point between moves by a random whole amount up to int(0.4 × range / icons), seeded per creature and value with a server secret; the default), **Soft variant** (as Full variant, the breakpoint at half fixed: 4 icons 0, 25, 50, 75, 100, 50 never moves; with an odd number of icons none falls at half). The DM's cards get the level players see with the players' element. | MVP |
| DSP-37 | A character's **sheet opened from the Stage** (a card, a token) lets whoever may change its numbers and counters change them there (a click: the quick value editor, as on cards): the DM all (a card's instance: its own values), players what the ruleset's edit rules let them; not while the game is paused. | MVP |
| DSP-38 | The display template editor's regions have two tabs: **Visual** (the mode's look) and **Variables** (its lists; Copy the other view beside the tabs). | MVP |
| DSP-39 | Every display mode (cards, sheets, the token) has a **border style**: Flat, Gradient (default), Chip (embossed), Neon (a lighter line glowing in the colour); framed: Electric, HUD, Light frame, Mayan, Noble, Roses, Vines; drawn as a layer over the card or token, in SVG from the colour. | MVP |
| DSP-40 | A border's **colour**: the owner's (the token colour), the group's (else the owner's) or a custom one; its **width**: S, M, L, XL. The same for both views. | MVP |
| DSP-41 | A token's older border (gradient, simple, chip) reads as its border style (simple: Flat). | MVP |
| DSP-42 | A border is drawn over the card's or sheet's picture and under its values (names, bars, labels); Neon's glow is outside the card or sheet; a token's border grows inwards (the token's size never changes, every size, square and hex). | MVP |
| DSP-43 | Neon's line is one flat, lighter colour (no brighter core, no darker edges); its glow, outside, is the colour itself. | MVP |
| DSP-44 | **@conditions** (plan 76), a system element: **icons** (chips with a level or time-left badge), **names**, or a **list** (sheets: name, level, time, source). Placed like any value in the display template editor (**Conditions**, character templates only); not placed, not shown; none the viewer sees, no room taken. A new character template places it (cards at the bottom as icons, sheets as a list, tokens on their edge); templates and template files from before (format 1) get it there. | MVP |
| DSP-45 | A **token's conditions** go round its edge as icons (from the top; past six, "+N"). | MVP |
| DSP-46 | A **modified value** (its conditions change it) is tinted (lower: red, higher: green), an arrow by its name; its hover gives the breakdown this viewer may see ("10 · Weakened ×½ → 5"). | MVP |
| DSP-47 | Display mode **Standee** (plan 116), next to the card modes: **Bottom** (the values on the status bar under a standee) and **Hover over** (a panel that grows up from the top of the status bar, over the standee, only while the pointer is on it). A template saved without it starts with what its face card shows. | MVP |
| DSP-48 | **Page break** (plan 117), a special element of the sheet's page body, any number of them: what follows starts a new page. On screen each page has a tab; what doesn't fit a page's height moves to the next, a title going with what it names. | MVP |
| DSP-49 | **Title**, a special element of the page body, any number of them: its text, placed anywhere. A page is named after its first title (a page without one continues the one before: "Spells (2)"). A title with nothing under it for this character, and a page left empty, take no room. | MVP |
| DSP-50 | A character's archetypes (all, or one category's) show as their names in a line or, on the sheet, as a **list of entries**: each archetype's own text and each feature its level reaches, with its name, how it's used, where it comes from and what it does. The element may be in a view more than once (the names on one page, the list on another). A character with none shows nothing. | MVP |
| DSP-51 | The sheet's **look** is the template's (Visual tab, the same in both views): the header's picture (face, tall, none) and values per row (1–6); the pages' columns (1–3), spacing, value layout (under the name, beside it, boxes) and height on screen; titles' size, colour and line; lists drawn as cards, rows or a table, showing all their text, a summary or names, chosen for the screen and for paper; the paper's size (A4, Letter), margins and ink saver. | MVP |
| DSP-52 | A list's entry shown short on screen opens whole on a click. | MVP |
| DSP-53 | **Print / Save as PDF**: the sheet's paper pages, at the paper's size, printed by the browser (its "Save as PDF" makes the file). The header opens the first page; the others start with the name, the page's title and "page / pages". Ink saver prints dark on white. The paper size and ink saver can be changed before printing. | MVP |
| DSP-54 | The template editor previews the sheet **on screen** or **on paper**; the page body's "+ Add" offers Title and Page break; the Visual tab holds the sheet's look and its border. | MVP |
| DSP-55 | On paper, a counter prints its maximum after a blank to write the current value on ("____ / 38"): the printed sheet is tracked by hand. | MVP |
| DSP-56 | The sheet's page body takes **Block start** and **Block end**: the values between them are a block, drawn together. A block also ends at a title, a page break, the next block start or the body's end; one with nothing in it for a character shows nothing; a block is never cut between two pages. | MVP |
| DSP-57 | A block has a name and a kind: **stat** (its first value big, the others small under it; stat blocks that follow each other stand in a row), **table** (compact rows in the page's columns) or **box** (a frame). | MVP |
| DSP-58 | A value on the sheet can take a name of its own there ("Score"), in place of the variable's. | MVP |
| DSP-59 | The template editor adds a block as its start and its end together, sets its name and kind on its start, and sets in the rows a block holds. | MVP |
| DSP-60 | The sheet's window shows the whole sheet: no scrollbar on the window nor inside a page (a page is no taller than the window leaves room for). | MVP |
| DSP-61 | On a sheet, the entries of a list that can be used (plan 122: a spell) can be used by whoever rolls for the character: the ways to use it (one that can't be paid now is off). Used from a Stage, the sheet closes. | MVP |
| DSP-62 | Wherever an archetype's rules are read (building a character, its features), the facts its category names are shown above the text, and its sigil beside them, drawn in once, with what the sigil is drawn from in words (plan 124). | MVP |

## Characters: types, groups, instances (CHR)

See `concepts/characters.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| CHR-1 | **Saga templates**: a Saga starts from a Saga template = a ruleset (with its character types) + starting groups (and more: TPL-1..12). Built-in ones are files (they may carry Stages, EFX environments and groups too: TPL-21); each Saga keeps its own copy. | MVP |
| CHR-2 | **Character types** (plan 40; were categories, each based on a type): DnD Lite's are Player (`pc`), DM (`dm`) and NPC (`npc`, new ones instanceable) since plan 41 (Player, Major NPC, Minor NPC before). A character type has its own variables and the flags *player characters* (the players' side; never instanceable; new ones join the active player parties) and *new characters instanceable*. The DM adds, renames and deletes them (not while in use, not the last) in Saga → Template → Characters → **Types** (TPL-18). Creating a character = picking its type. | MVP |
| CHR-3 | The DM can move a character to another type (editor, Admin → Type); values its new type lacks stay hidden on it. | MVP |
| CHR-4 | **Groups** of characters (parties): name, player party, active, favorite, creatures. A character can be in many groups. Defaults (DnD Lite): "Player Party" (player party, active, favorite) and "Enemy". | MVP |
| CHR-5 | **Groups** (DM; a section of the Characters page): cards, favorites first, showing the name, its state (★, Active), its variables' values and its creatures; add and delete groups; add and remove creatures; **Edit** opens the group's editor (CHR-22). | MVP |
| CHR-6 | Instanceable characters are in a group with a count (Goblin × 3). | MVP |
| CHR-7 | The character form lists the character's groups; new player characters start in the active player parties. | MVP |
| CHR-8 | Groups are DM preparation: players never receive them. | MVP |
| CHR-9 | **Instanceable** characters (never player characters): each time one is added to a Set it becomes an **instance**, numbered per Set, with its own current values (it keeps only what changed, the rest follows the character). Changing an instance doesn't change the character. | MVP |
| CHR-10 | Non-instanceable characters are the same everywhere: a change on any Stage changes the character and every Stage showing it. | MVP |
| CHR-11 | An instance has its own sheet values and its own discrete thresholds. | MVP |
| CHR-12 | Each group has a **color** (palette or any color; in the group's editor). | MVP |
| CHR-13 | Groups show **Player parties** and **Other groups** in separate sections. | MVP |
| CHR-14 | DnD Lite's Saga template: **Player** (PC, player characters), **Major NPC** (NPC, not instanceable, its own template) and **Minor NPC** (NPC, instanceable). | MVP |
| CHR-15 | Characters have a **who can edit** (the DM's; members, groups, Owner, default Owner): they change the variables the Saga template opens to "its players" and always see the character; viewers never edit. | MVP |
| CHR-16 | The character editor is **full screen with tabs**: Admin (the DM: type, active, instanceable, groups, tags, players in control, who can edit, who can see, name players see), Identity (name, pictures, token, hide the name, its players' sharing, relationships), Variables, Inventory; one Save. Its players open it too. A new one opens on Admin (the DM's), one being edited on Identity. | MVP |
| CHR-17 | **Active** (the DM): an inactive character stays off Actor Sets (players aren't sent it; the DM sees it faded in Build) and out of groups added to Sets. | MVP |
| CHR-18 | A character's **token**: its icon (else face) in a border in its player's colour (several: white; none: black), styled by its display template (DSP-21, DSP-22: gradient, simple, chip; borders 20% thinner than first made; a larger token keeps the size-1 border, drawn inside its shape); shown on maps. | MVP |
| CHR-19 | A character's players may hide its name and share it with all players or some players (the DM's other choices stay). | MVP |
| CHR-20 | The character editor's Identity tab shows the token as its display template draws it, with a pointer to the template (no token picker of its own). | MVP |
| CHR-21 | **Group variables**: every group of characters has values for the Saga template's group variables (TPL-15), checked like a character's values; values of a deleted variable stay hidden on the group. Groups stay the DM's (CHR-8). | MVP |
| CHR-22 | The group's **editor** (a modal, from Edit on its card): Group (name, colour, Player party, Active, Favorite), then its variables (the template's group variables, edited like a character's), Save or Cancel. | MVP |
| CHR-23 | **Archetypes** (a race, a class, a talent…): a character has any number, each at a level (the DM's to change, in the editor's Archetypes tab; players see them), and gets their variables up to that level (in Variables, a section per archetype). A variable that **changes by level** takes its new value when a level change crosses it (a counter: its max; what's spent stays spent); the editor lists what Save will change (**On Save**) and notes each variable's steps. | MVP |
| CHR-24 | Sagas and template files from before plan 40 are converted: each character category becomes a character type (the first of each base type keeps the type's key, the others are copies of it with their own key), with its name, plural and flags; characters take their category's type; display defaults and the Actors Scenes' templates per category move to the types. A Saga on a built-in template whose types come out as the built-in ones keeps reading it. | MVP |
| CHR-25 | Clicking a character (Characters page) or an item (its page) opens its **editor** at once when the member may edit it (the sheet is one click away: ❏ Sheet); the editor has a **Relationships** tab. | MVP |
| CHR-26 | Character groups' **alliances**: allies or enemies, none set neutral; only direct ones count; for movement neutral counts as allied. | MVP |
| CHR-27 | Default alliances, written when a group is made or becomes a player party: enemies of the non-player groups, allies of the other player parties; existing Sagas got them once. | MVP |
| CHR-28 | A token's side for movement: its character's groups (a player character in none: the player parties), a group token's group; others neutral. | MVP |
| CHR-29 | The group editor is a large window with tabs: Group, Variables, Actions, **Alliances** (a list, or a graph around the group with how many steps out). | MVP |
| CHR-30 | A group's card has an **Active** button (on or off at once) in a row with Edit and Actions, under Add creatures. | MVP |
| CHR-31 | **Character tokens** (plan 105): the DM gives a player a token with a level (and a type, when wanted); while they hold it the player creates a character (theirs, seen by them and the DM), which uses it up. The DM takes an unused one back. | MVP |
| CHR-32 | **Level-up** (a character, several, or a party's player characters), **reset** (the character cleared down to its name, pictures and players, to be built again to a level the DM gives; confirmed first; optionally with new rolled scores) and **picks** in a choice, given by the DM; what's open on a character can be taken back. | MVP |
| CHR-33 | Characters → **Tokens…**: every player with their tokens and characters and those buttons; shortcuts in a character's editor and on a party's group card; a read-only line per player on Members. | MVP |
| CHR-34 | A player sees "＋ New character (level N)" for each token, and on their characters what's waiting (finish building, level up, rebuild). The DM gets a notice when a token is used and when a player is done; nothing waits for approval. | MVP |
| CHR-35 | The editor's **Guided** view (plan 105): steps one after another (name and pictures, theme, scores, each choice, the shared choices, review), no raw values. **Back** and **Next** are in the editor's bottom bar; on the last step Next is **Done**. Players build there, with Save for later. | MVP |
| CHR-37 | While a player builds, **Next waits** for the step's choices and says what's missing (optional steps never wait); the steps on the left still go anywhere. | MVP |
| CHR-38 | After **ten seconds** without a click, a key or a scroll, a red arrow points at what to do next on the step: what's still to choose, or Next once it's complete. Any activity takes it away. | MVP |
| CHR-39 | A choice's options: a **box to tick** (empty until taken), or **Level − n ＋** always showing where an option has levels; a **?** opens its rules (so does its name); a preview of its text under its name; options with a picture are tall rows (120 px picture). | MVP |
| CHR-40 | Choices of a category that the template and archetypes both give picks of (skills: the character's own, its class's, its background's) are **one step**, after the others: a row per option, a column per source with its count, a box to tick in each. With several such categories, the one more kinds of things give comes last. | MVP |
| CHR-41 | While a token is open, taking an option in a choice that counts as the character's level **starts it at the level the token allows**, and Next on that step waits until the level is reached. | MVP |
| CHR-42 | The theme step says first that it is **optional and only a guide**. Each step's instructions are in normal-size text. | MVP |
| CHR-43 | The scores step says what scores are and shows each way of generating them as a **card with a plain explanation** (the template's text, or one made from its numbers). Rolling throws the dice in a **small tray**, each set in its own colour (the first in the member's), landing on what the server rolled. | MVP |
| CHR-44 | **Every picture** of a character has its own face crop, the side it looks to (left, right) and a **fill colour** (plan 116): pictures keep their transparency, and where a picture needs a background (cards, sheets, tokens, icons, lists) the fill colour is drawn behind it (none: the place's own). Pictures of other kinds have the face crop and the fill. | MVP |
| CHR-45 | A character has a **height** (cm, 1 to 10 000, 170 until set), right under its name, set by the DM and its players: the Standee layout sizes its picture by it. | MVP |
| CHR-46 | A character has **portrait pictures** (cards, sheets, lists) and **standee pictures** (the Standee layout), any number of each up to the category's limit, **one of each in use** (plan 116). Identity › Pictures lists them: ＋ uploads, a click puts one in use, ⚙ its settings, ✕ removes; the first uploaded is in use, and removing the one in use puts the next in use. A picture keeps its settings when another is in use. Standee pictures always start with the app's two **silhouettes** (a man, a woman), which can be put in use and can't be removed or set up; the man's is in use until another standee is chosen, and a picture added while a silhouette is in use takes its place. | MVP |
| CHR-47 | A character's **token order**: three places (default portrait, standee, icon); its token and its round icon take the first of them it has. | MVP |
| CHR-48 | Wherever a character's portrait shows, one with no portrait picture shows its **standee picture in use** instead (with that picture's face crop and fill); with neither, the first letter of its name. A silhouette never stands in. | MVP |
| CHR-49 | A new picture's **fill colour** starts as the average colour of what it shows, a little darker (nothing to average: black); it can be changed or cleared. | MVP |
| CHR-50 | A round token's picture is drawn **inside its border** (smaller by the border's width on every side, centred), so what shows is the face crop as it was set. | MVP |
| CHR-51 | A character's whole picture in a box that doesn't fit it (lists, tiles, the editor's picture rows, cards) is drawn **from its top down**: what doesn't fit is cut from the bottom. | MVP |
| CHR-36 | The tabs are the DM's **Advanced** view and a player's **Sheet**; the DM switches between Guided and Advanced (Guided first for player characters, Advanced for the rest; remembered per kind). | MVP |

## Lore and resources (LORE)

The Saga's resources (Documents, Characters, Locations, Items) are its lore. See `concepts/rulesets.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| LORE-1 | Saga admins create Document resources: multipage documents, each page a text or a picture (DOC-1..4). PDFs and other files: later. | MVP |
| LORE-2 | Saga admins create Character, Location and Item resources, with pages built from the ruleset. | MVP |
| LORE-3 | Resources link to each other through ruleset references and user relationships; resource pages show and follow those links. | MVP |
| LORE-4 | Members browse and search the resources they can see. | MVP |
| LORE-8 | Nested Locations can be browsed as a world hierarchy (world > region > city > place). Covered by LOC-1..3. | Done |
| LORE-9 | Characters tab: one section per character type (DnD Lite: Players, Major NPCs, Minor NPCs), sort by name, level or date created; clicking a character opens its sheet. | MVP (v1) |
| LORE-11 | The **Lore** tab holds Documents, Events (the timeline) and Relationships. | MVP |
| LORE-12 | **Folders** for documents, items and locations (one level): All / each folder / Not in a folder; drag cards onto folders or use the page's folder picker; each folder's ⚙: name, **who can see** (Inherit, or a choice overriding its resources', kept underneath), delete. Members see a folder when it's shown to them or holds something they see. | MVP |
| LORE-13 | Resources other than characters have an **Owner** field (members, the DM's). | MVP |
| LORE-10 | The name players see is set on the character: an alias, or a hidden name; used everywhere (lists, Stages, sheets). | MVP (v1) |
| LORE-5 | Reveal history: when something was shown to whom. | Later |
| LORE-6 | Player notes (private, or shared with the DM). | Later |
| LORE-7 | Session log / timeline of the saga. | Later |

## Locations and maps (LOC)

See `concepts/locations.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| LOC-1 | Location is a resource kind; locations nest (**part of**: the ruleset's parent attribute); a location can't be inside itself. | MVP |
| LOC-2 | **Locations tab** for every member: new location (DM), cards (icon, name, tags, parent, places inside), search by name, top level only, tags. | MVP |
| LOC-3 | A location whose parent a member can't see is at the top level for them (they don't learn the parent exists). | MVP |
| LOC-4 | The DM **tags** resources (any kind); members see the tags of what they see; tags suggest themselves. | MVP |
| LOC-5 | A location's **map**: pictures placed in map pixels, dragged with snapping (to other pictures' edges, to the grid), scaled, ordered. | MVP |
| LOC-6 | **Grid**: square, hex (pointy-top) or none; tile size; offset; columns and rows (or follow the pictures); the tile's physical size (scale legend). | MVP |
| LOC-7 | Grid lines: a colour, **contrast** (black or white per pixel) or **inverse** (per pixel); opacity; width. Drawn per pixel on the graphics card, whatever the number of tiles. | MVP |
| LOC-8 | **Fog of war** (off by default): per member group, each tile unknown, known or visible; a member sees the best of their groups. | MVP |
| LOC-9 | Fog painting: groups, state (keys V K U), brush (sizes, [ ]) or rectangle, drag; fill all; the stroke shows at once. | MVP |
| LOC-10 | Players never get the map's pictures or others' fog: a picture composed on the server for their fog (black outside known tiles and the unknown tiles touching them, the edge ring), their states, what's on tiles they know. | MVP |
| LOC-11 | Tiles are kept by column and row from the top left (the origin): resizing the grid adds or drops tiles at the last columns and rows; things stay on their tiles. | MVP |
| LOC-12 | **Links**: resources (characters, items, locations) on tiles, as round icons with a ring per kind; several share a tile, smaller. Members see those they may see, on tiles they know. | MVP |
| LOC-13 | **Paths**: tiles in order; body (solid, dashed, dotted lines; arrows or arrowheads: a string of them, no line), tail and head (none, arrow, circle), poly or spline (through the middle of each edge crossed, perpendicular to it), colour, width, visibility; lines, heads and tails have a dark contour. Drawn by clicking tiles. | MVP |
| LOC-14 | The location page: the map (pan, zoom) with the DM's tools in tabs (Details, Pictures, Grid, Fog, Links, Paths, Regions), using the whole page under the Saga's header (and a Full screen button); players get it read-only, resources on the map open on click. | MVP |
| LOC-15 | **Resource picker** (universal): kinds offered, favorites on top (a location's sub-locations), search by name or tag. | MVP |
| LOC-16 | **Resource view** (universal): any resource in a modal as the member may see it: a character's view (its sheet), a location's map (and back), others' pictures and values. Map links and Actors Scene cards open it. | MVP |
| LOC-17 | Battle grid: creatures moving on a location's tiles. | Later |
| LOC-18 | Composing battlegrounds (props, rotation, layers). | Later |
| LOC-19 | **Regions**: named groups of tiles (islands and holes allowed), painted with a brush or rectangle (add, remove); shown filled (colour, opacity), with a border (colour, width, solid / dashed / dotted, contour) or both; the shape follows the tile edges or a spline; the name on the map or not; visibility. | MVP |
| LOC-20 | Tile borders (regions, highlight): the edges between tiles in a group and tiles out of it, as closed loops (pieces and holes), on square and hex grids; splined borders are smooth curves through the edges' middles. | MVP |
| LOC-21 | **Fog presets**: Saga data built by the DM on the EFX page ("Fog presets"); every Saga starts with one (White mist: its template file's, or the app's default, plan 94: the Test Saga's faint, cool, fast mist); add, duplicate, edit, delete (at least one stays); map Sets using a deleted one fall back to the first. | MVP |
| LOC-22 | A preset's settings: display (**soft**: organic edges, visible tiles always fully shown, the soft edge in the unknown tiles touching known or visible ones; or **flat**), **style** (mist, smoke, clouds, ink, parchment, void, nebula, embers, blizzard, depths), **three colours** (roles per style; a style brings its own), **size**, **intensity** (the style's main variable), **motion** (still to fast), **edge** (smooth to ragged), **known tiles** (how much colour and light they lose). | MVP |
| LOC-24 | **Labels** on maps: text and a pin (pin, dot, star, flag, diamond, none), text above, left or right, three sizes, a pin colour, text only on click, visibility; players see them only on places they know. | MVP |
| LOC-23 | A **live preview** beside the settings: a sample map (drawn terrain, square or hex grid) with visible, known and unknown areas, as players see it or as the DM does; sliders preview while dragging. | MVP |
| LOC-25 | **Location map** (Locations, beside "New location"; everyone): the locations the member sees as a graph: links on their maps between them (an arrow when one way; not on tiles unknown to the member) and "part of" (dashed); places in the same place share a colour and a region (regions nest), and settle together. Clicking a place opens it. | MVP |
| LOC-26 | **Mobile tokens** on a location's map: a character, an item, a group or a custom one (name and a temporary picture, deleted with it); a size of 1–10 tiles (LOC-29); its layer (LOC-32); who sees it (and never on unknown tiles); borders in the player's colour (several: white; none: black), a group's colour; characters styled by their display template (DSP-21); the DM drags them and they snap to tiles. Token changes don't redraw the players' composed picture. | MVP |
| LOC-27 | The **Tokens** tool in the map editor (location page, the Map's Full editor): add (pick, or name and upload), place with a click, size, who sees it, remove. | MVP |
| LOC-28 | **Path contours**: each path's line, arrows and ends are outlined in black or white, whichever stands out from its colour. | MVP |
| LOC-29 | **Token shapes**: a size n token covers n×n tiles as a rounded square on a square grid, or a cluster of hexes on a hex grid (2 → 3 hexes, 3 → 7, 4 → 12, 5 → 19, 6 → 27, 7 → 37, to size 10). | MVP |
| LOC-30 | Label pins and ping pins have a soft gradient (light at the top, the colour, then darker). | MVP |
| LOC-31 | A path's **shown** part (0–100%, the DM's slider, the map following while dragging): only that much of it is drawn from its start, its head at the cut (progress on a route); players get only the tiles up to the cut. | MVP |
| LOC-32 | **Map layers**: a map's layers in order, each with a name, see-through (where it has no picture, the layers under it show), its pictures, tokens, links, paths, regions and labels; the grid, the fog and the no-map colour are the whole map's. Viewing a layer shows it (and what shows through) and only its own things; players get a composed picture per layer. Add, rename, order, delete (a map keeps one); tokens move between layers. Older maps have one layer. | MVP |
| LOC-33 | The map's **no-map colour** (Background tab; black by default): what shows where no picture covers the map. | MVP |
| LOC-34 | The map editor's tabs are the whole map's (Details, Grid, Fog, Background, Layers); the Layers tab holds the layers' list, then the layer being edited (a picker) and its tools (Pictures, Links, Tokens, Paths, Regions, Labels); the other tabs show no layer controls. The location page has a layer picker for everyone when there are several. | MVP |
| LOC-35 | **Sharp at any zoom**: the map is drawn for the part in view at the screen's resolution (grid, fog edges); pictures are mipmapped zoomed out and sampled bicubically zoomed in past their resolution. | MVP |
| LOC-36 | The map editor's **Layers**: ✎ in a layer's row picks the layer the tools below edit (no dropdown). | MVP |
| LOC-37 | A map's links, tokens, paths, regions and labels each have one **eye**: players see it (the default for new ones) or only the DM (no per-member pick in the map tools). Links can be hidden; a link moves to another tile. | MVP |
| LOC-38 | The map editor's side panel holds only the whole map's tabs (Details, Grid, Fog, Background, Layers, with the picked layer's pictures); the tools are the map tools bar over the map. | MVP |
| LOC-39 | Maps are **grid first**: the grid (100 px tiles, tiles X and Y, contrast lines at 0.5 opacity and 0.5 px by default, no offset to set) never follows the pictures; the fog of war is turned on in the Grid tab (no Fog tab) and always painted for the players. New locations are seen by the players by default. | MVP |
| LOC-40 | A map picture has **handles**: its corners resize it (the opposite corner stays), a round handle turns it (Shift: by 15°); it flips across or down and turns by 90°; players' composed picture draws it the same. | MVP |
| LOC-41 | The **map painter** (map editor only): Terrain, Routes, Scenery and Features tools on the map tools bar (plan 48: one per layer); the pictures are its Images tool (☰ in drawing order with eye, rename, delete; ＋ upload; send back, bring forward). | MVP |
| LOC-42 | The Details tab's Map painting settings include a **style** and a **Map type** of **World map** or **Local map**. Each user can enable animated maps on their device. | MVP |
| LOC-43 | **Terrain**: category and type, brush size and shape, paint or erase, three colours per type (named by role); strokes show at once. Transitions are one system for any pair (noise-wobbled borders, a blend within a tile); tiles vary at random, seamlessly. | MVP |
| LOC-44 | **Routes** (were roads & rivers): drag from tile to tile to join neighbours (junctions where several meet; rivers flow the way they were drawn); erase parts or clears tiles. | MVP |
| LOC-45 | ~~**Landmarks**: castles, villages, mines, ruins... on a tile.~~ Plan 48: settlements and ruins are scenery (LOC-50), the rest features (LOC-51). | - |
| LOC-46 | A painting is **data** (a palette and run-length encoded tile channels per layer, features): small to store and send. Players get only their tiles' painting, no hidden feature or picture; the browser draws it on the GPU, again only when something changed. | MVP |
| LOC-47 | Pictures lie **over** the painting; on a painted map, players' composed picture is transparent where no picture lies. | MVP |
| LOC-48 | ~~The **diorama** style on a Stage blurs the painting toward the top and bottom (tilt-shift).~~ Dropped with the diorama style (plan 48). | - |
| LOC-49 | A painting's **layers**, bottom to top: terrain (grounds, water), routes (roads, rivers), scenery, features; scenery and features stand in one depth order (what is nearer covers what is behind). | MVP |
| LOC-50 | **Scenery**: forests, hills, mountains, cities, towns, villages, farms, castles, keeps, ruins painted on tiles like terrain; tiles of one type join (one forest, one range, one city); castles get walls along their outer edges, towers at corners, gates where a road crosses. | MVP |
| LOC-51 | **Features** (were landmarks): unique things on a tile (tower, windmill, lighthouse, temple, mine, cave, camp, standing stones, portal, monument; birds and clouds over everything, moving), with a size, looks, three colours, an eye ~~, a name~~. Plan 78: placed with a paint tool (LOC-163), no list and no names to edit; sized, rotated and mirrored one by one (LOC-164). | MVP |
| LOC-52 | **Routes** (were roads & rivers): old roads (dirt, paved, trail), modern (highway, railway) and futuristic (light road); a tile with two connections draws a curve, old routes wobble but always meet their neighbours; rivers flow into lakes and seas (never drawn over water); roads cross water on bridges. | MVP |
| LOC-53 | Every painting tool has **Pick** (eyedropper: a tile's type and colours) and the colours' **reset** right after them. | MVP |
| LOC-54 | **Art as assets**: each style is a folder of JSON definitions, SVG or painted sprites, and optional material textures. The art guide describes how to add or redraw types. | MVP |
| LOC-55 | **Water**: foam a lighter shade of its deep colour, its shoreline its third colour (sandy by default); moving water when animated. | MVP |
| LOC-56 | **Daytime**: an hour (0-24) lights the map: day, golden dawn and dusk, a dark but readable night with lit windows, fireflies over forests and stars on water; pictures darken with it. | MVP |
| LOC-57 | **Weather**: one of the Saga's map weathers (EFX effects: rain, snow, storms, sand, mist, embers...) drawn over the map, catching no clicks. | MVP |
| LOC-58 | Daytime and Weather are on the map editor's and the Stage's map tools; players see them live. | MVP |
| LOC-59 | Terrain has **Pavement** (cobblestone, flagstones, tiles, bricks: towns' floors) and a **Desert** with dunes. | MVP |
| LOC-60 | Lava: a lava field (glowing cracks), a lava lake (terrain's **Liquids**, were Water), a lava river (its own look); lava lights itself at night. Scenery **camps** (tents, bonfires glowing at night). | MVP |
| LOC-61 | **Boundaries** (a layer after Routes): fences, palisades, stone, brick, castle and ruined walls, cliffs (low, medium, high), hedgerows, an arcane barrier; on the edges between tiles (LOC-69), in the scenery's perspective and depth order; roads open them (gates), rivers fall where they cross them (LOC-70). | MVP |
| LOC-62 | **Environmental effects** (a layer between Scenery and Features): fireflies, ground mist, motes, embers, leaves, bubbles, glowing mushrooms; painted on tiles, joining with their own kind, in the scenery's depth order. | MVP |
| LOC-63 | The map tools bar: Selection ... Labels \| Daytime, Weather \| Terrain, Routes, Boundaries, Scenery, Effects, Features, Images. | MVP |
| LOC-64 | Ocean waves move with the wind (the weather's); lakes ripple calmly. | MVP |
| LOC-65 | Mountains, hills and buildings have no bottom outline; organic ones fade into the ground (with noise). | MVP |
| LOC-66 | At night, what glows (windows, fires, lava, fireflies) blooms softly around it. | MVP |
| LOC-67 | Weather falls **onto the map** in its perspective (landing: splashes, settling flakes), with real shapes (streaks, flakes, ash, embers, leaves, sand), mist drifting on the ground. | MVP |
| LOC-68 | Animated maps are each user's choice per device (User page), not a map's setting. | MVP |
| LOC-69 | A boundary belongs to the **edge between two neighbouring tiles** (one per edge). A stroke paints the edges it passes over: across the line between two tiles, or along the grid's lines (a continuous wall); the edge under the pointer shows; cliffs can be turned (their high side). | MVP |
| LOC-70 | A river crossing a boundary turns into a **waterfall** there, drawn by the river (its look and colours: water, lava), the same over every boundary type; types can let rivers pass through a gap instead (fences, hedges). | MVP |
| LOC-71 | Terrain **Ice**: smooth, a little reflective, faint closed cracks. | MVP |
| LOC-72 | **Slopes** (boundaries, Cliffs; low, medium, high): inclined faces reaching out from their edge, seen on every side, their corners rounded; rivers cascade down them. | MVP |
| LOC-73 | Lava rivers flow: crusts floating on them, riding the flow; their banks jagged. | MVP |
| LOC-74 | Rivers flow either way (the Routes tool's Flow); their flow shows (chevrons downstream) even when the map is still. | MVP |
| LOC-75 | A waterfall sits on its river's centre, joining the river's two parts; the Routes tool shows the link between two tiles' centres under the pointer. | MVP |
| LOC-76 | Lakes: a subtle, moving surface perturbation (not rings). | MVP |
| LOC-77 | At night, a second glow ten times wider and half as strong: lights light the area around them. | MVP |
| LOC-78 | The grid's line width: 0 to 2 px in steps of 0.1. | MVP |
| LOC-79 | **One perspective** for every asset: the ground seen tilted like the standing things (lying marks foreshortened, stones' near sides in shade), routes thinner across the screen than up it, far banks of rivers and shores showing; documented for people and AIs making styles. | MVP |
| LOC-80 | Lava rivers' floating pieces small, in their molten colour darkened, their banks thinner; a lava lake's surface perturbed (as the lake was); a lake a low-contrast mottling. | MVP |
| LOC-81 | Two liquids meeting (a lake and the sea, lava and water) blend through swirling noise, not a dithered band. | MVP |
| LOC-82 | Routes: a click on the link between two tiles' centres adds it (a drag still draws many). | MVP |
| LOC-83 | A river's flow: Surrounding (as the rivers it joins; direction A when it joins none; the default), Direction A (south, east), Direction B (north, west). Replaces LOC-74's "the way you draw". | MVP |
| LOC-84 | The night's wide glow reaches about two and a half times the bloom (a quarter of plan 51's), steady. | MVP |
| LOC-85 | **Download a map** (the map editor's Details tab), PNG or PDF: as the players see it (their fog, what's shared with them), without the weather. | MVP |
| LOC-86 | A lava lake's colours: molten (a little redder), highlights (orange to yellow), crust and shore (one colour); its crust in solid patches with sharp edges; its glow at night softer. | MVP |
| LOC-87 | Lakes: a surface twice as fine and in strong contrast, like a body of water. | MVP |
| LOC-88 | What glows by nature (fire, lava, magic) glows at every hour, less visibly by day; lights people turn on (windows, lanterns) glow at night. Only what lights itself glows (snow doesn't). | MVP |
| LOC-89 | Camp fires burn: an animated flame, sparks rising, no halo. | MVP |
| LOC-90 | Downloading a map: one button, a window with its options: resolution, PNG or PDF, the players' fog or none, the grid or none. | MVP |
| LOC-91 | Lakes are choppy water (short crossing chop, moving), built like the ocean. | MVP |
| LOC-92 | Effects → Lights: **Sparse fire** (a fire here and there) and **Wildfire**, with the camp fire's flame. | MVP |
| LOC-93 | Map Painter styles select named shader materials and tune their parameters in JSON, including animated effects and flowing liquids. Style changes preserve the saved painting and animation controls. WIP styles are available in development and can inherit new Storybook brushes. | MVP |
| LOC-94 | Map Painter styles select route tessellation and terrain-edge treatment. Organic artwork fades into the ground. Sprites omit baked ground shadows. | MVP |
| LOC-95 | Routes' **width**: a slider (5% to 100%; 25% the type's own, 100% four times it) for roads and rivers; a stream is a narrow river. A river opens into a lake or the sea to about a tile's edge, whatever its width. | MVP |
| LOC-96 | Routes of two widths that meet narrow or widen smoothly from one tile to the next (and of one width, without a bump); a route drawn into another leaves it as it is where they meet. | MVP |
| LOC-97 | A map grid's **style**: Solid, Dots (where lines meet) or Crosshairs (each side's ends, 20% from each: "+" on squares, "Y" on hexes). | MVP |
| LOC-98 | A map grid's **glow**: how far (0 to 24 px), colour and opacity; none on tiles the fog hides from the viewer. | MVP |
| LOC-99 | **Tile costs**: tiles are Blocked or cost 2 or 3 to move into (else 1), per layer, painted with the DM's **Movement** map tool; players get the costs of tiles they know. | MVP |
| LOC-100 | The Movement tool's costs: Normal, Double, Blocked, and Other (a slider dropping down: 1× to 10× by 0.5); a tile's cost is any of them, and routes count halves. | MVP |
| LOC-101 | A map grid's **layer** (plan 87: now two looks, LOC-192): **On top** (the default: over the whole map) or **Over terrain** (over a painting's terrain and routes, under its scenery, boundaries, effects and features; a map without painting keeps it on top). Highlights, previews and the map tools stay on top either way; in the fog editor, unknown tiles keep their lines. | MVP |
| LOC-102 | The Movement tool's **Elevation**: tiles' ground height (map units; 0 clears); a blocked tile's elevation is its height (a flyer above it passes; 0 unbounded). | MVP |
| LOC-103 | The Movement tool's **Walls**: blocked edges between tiles, drawn across a line or along the grid's lines, erased; **From the painting** turns the painted boundaries into walls (the DM's choice: terrain looks never decide movement). | MVP |
| LOC-104 | A region as a **temporary effect** on movement: a cost (1.5× to 10×) and On/Off; off restores the map's own costs. | MVP |
| LOC-105 | A token's **elevation** above its ground and **unblocking** (others pass through it), in its menu on a Map Set. | MVP |
| LOC-106 | One movement evaluator in the browser and on the server, the same rules: the server checks a member's planned move with the planner's mode and toggles; a flyer keeps its new height. | MVP |
| LOC-107 | Footprints: a token covers its size's tiles, every one passable; squeezing through a narrower footprint by the rules (extra cost, may end there or not). | MVP |
| LOC-108 | Other tokens whose tiles and height overlap are passed by the rules for allies (neutral counts as allied) and enemies, by size difference; unblocking ones never block. | MVP |
| LOC-109 | Step costs: diagonals (uniform, alternating along the whole move, a multiplier, none), corners, the vertical distance by the rules less the size's ignored elevation, terrain stacked with effects, a big token's tiles aggregated, plus passing and squeezing. | MVP |
| LOC-110 | Movement modes: walking, crawling, swimming (within the walking step), climbing (any height), flying (keeps its height, rises over higher ground and obstacles with a height); a mode without its own speed costs its multiplier. | MVP |
| LOC-111 | The planner's row in fixed places: **mode** (the allowed ones), **ignore tokens**, **ignore temporary effects** (icon toggles, off), **Undo** (greyed out when there's nothing to undo), **Move**, then the hint or what's wrong. | MVP |
| LOC-112 | The route's card: tiles and distance, vertical distance covered, what's left of the allowance or how far over, undo (the last point) and clear (all points; the token stays picked). | MVP |
| LOC-113 | With an allowance (the mode's speed, else walking's), the tiles the token can still reach are tinted and steps past it marked; without one, routes still work. | MVP |
| LOC-114 | Information (a route's card, a dragged token's distance) is drawn over map labels and features. | MVP |
| LOC-115 | A big token's footprint has no wall between two of its own tiles, and all of it crosses walls as its tile goes (square and hex): a walled channel or a door makes it squeeze (at the squeezing cost) or stops it. | MVP |
| LOC-116 | The route's card also has **✓** (make the move), last, when the move can be made. | MVP |
| LOC-117 | The planner's terrain: blocked tiles grey and walled in; costs written small, tinted by cost (2× yellow, 3× orange, 4×+ red); height changes too high for the token's size as dotted walls, walkable ones as ramps (a trapezoid, wide and light on the higher tile); only between tiles the viewer knows. | MVP |
| LOC-118 | The walking step (how far walking goes up or down in a step) is each size's; an older template's single value is every size's. | MVP |
| LOC-119 | A token above its ground shows its elevation, small, inside its bottom. | MVP |
| LOC-120 | A map Set's **minimap**, toggled by Ping (each viewer's): the whole map as the viewer sees it, a dot per creature's token in its group's colour (none for a token they can't tell), the box of what the Set shows; click or drag to look there. Its picture is made offscreen and cached by what it shows (not tokens). | MVP |
| LOC-121 | A map Set's **tactical map** (plan 65): the DM turns it on or off from the Map's menu (the Tactical button after the location and layer pickers; off by default) and everyone looking at the Set sees the map in 3D, square or hex. | MVP |
| LOC-122 | The tactical **board**: a block per tile, its top at its elevation (a tile's width is its distance per tile: 5 ft up on a 5 ft grid is one tile, times the map's height scale); blocked tiles are holes, walls stand on their edges. Plan 67: coloured by what moving into the tile costs (LOC-144), no longer the painting. Players get only the tiles they know; the DM all of them. | MVP |
| LOC-123 | Tactical **tokens**: a chess-piece-like piece on its tile (a pedestal and stem in its colour), its picture (else initials) on top, always facing the camera; an elevated token has a dashed line down to a ring on its tile. Clicked, a token does what it does in 2D (the DM's menu, a player's sheet, picking it to plan). | MVP |
| LOC-124 | The DM's **Move** tool drags tokens in 3D: the piece stands on the tile under the pointer while dragged (others see where it would land, as in 2D) and drops there. | MVP |
| LOC-125 | The **planner** in 3D: the same rules, checks and controls as in 2D; the route drawn over the tiles' tops, the reachable tiles tinted, and the route's card (its length, cost, warnings; ↶ ✕ ✓) past its end, on the side away from the route. | MVP |
| LOC-126 | The tactical **camera**: drag to turn around the board, right-drag (or two fingers) to move, wheel or pinch to zoom; it starts on the whole board from the south. It follows the Set's view (Focus on a token, a received Grab attention, a ping's notice, the minimap): it glides to its centre and zoom, keeping each viewer's own angle. The DM's Grab attention sends the 3D camera's centre and zoom. | MVP |
| LOC-127 | Two tactical **looks**, each map's own (plan 67; its editor's Tactical tab): **Board** (the default; shaded blocks, soft light, outlines) and **Radar** (LOC-149). (Plan 65 had them in the Saga template: TPL-25.) | MVP |
| LOC-128 | Without WebGL the Set says it can't draw the tactical map (the DM can turn it off; the 2D map always works). Not in 3D: labels, links' icons, paths and regions, the fog's look, pings' marks (pings still go out), the highlight, routes' animation. | MVP |
| LOC-129 | The tactical map is loaded only when shown (its own chunk); it draws only when something changes (the camera, the map, a route); its shaders are three.js's own, built by `make gpu-check` in each look, with and without shadows and anti-aliasing. | MVP |
| LOC-130 | In Play the DM sees a map Set's fog **as players do** (its look, nothing seen through). With the **Fog** tool picked, its **edit view**: no fog effect; visible tiles in colour, known ones grey, hidden ones a much darker grey; a thick grey line where visible meets known, a thick black line where hidden meets the others. | MVP |
| LOC-131 | The tactical camera's **buttons** (by Ping): **Home** (the picked token, else the whole map, from a corner, 45° up), **turn left / right** (a quarter around the vertical), and the **cube**: perspective or **isometric** (orthographic), each viewer's, kept in their browser. | MVP |
| LOC-132 | A map's **tactical settings** (its editor's **Tactical** tab, given with the map): its **look** (Board or Radar) and its **height scale** (×0.1 to ×4 by 0.1, ×0.2 by default: the terrain's heights, tokens' elevation and walls). (Plan 66's difficult terrain depth went with its inset, plan 67.) | MVP |
| LOC-133 | Players and viewers have their own **Tactical** button (their Set bar): 3D on their screen only; it holds until the DM changes the Set's. | MVP |
| LOC-134 | ~~Difficult terrain inset~~ (plan 66; replaced in plan 67 by the tiles' colours, LOC-144: the inset was confusing). | MVP |
| LOC-135 | Tactical **pieces**: size 2 and up stand on a base the shape of their tiles (not a disc); the picture sits close (half the former stem); an elevated token's line down is thick dashes. | MVP |
| LOC-136 | Pressing a token with **Move** in 3D never turns the camera; the piece stands where it would land while dragged. | MVP |
| LOC-137 | Planned moves **glide** in 3D (the Set's speed); routes and glides climb on the tile they leave and drop on the tile they reach; the route's card sits on the side that covers the least of the route. | MVP |
| LOC-138 | **A tile's info**: double-clicking a tile with Select in 3D opens a small window: its movement cost, temporary effects on it, its ground's height, its walls (what the viewer knows). | MVP |
| LOC-139 | In 3D the DM's Map menu keeps what works there (location, layer, Tactical, Grab attention, Selection); the edit tools, daytime and weather are left out. | MVP |
| LOC-140 | The **Highlight** tool works in 3D (brush strokes, regions, on/off); the board darkens the other tiles and tints the brush. | MVP |
| LOC-141 | The map editor **previews** the tactical map (its Tactical button, its Tactical tab), its tools left out meanwhile. | MVP |
| LOC-142 | In the DM's 3D, tiles players don't know are nearly black (plan 67: darker than known ones, which are darker than the rest). | MVP |
| LOC-143 | Tactical **pieces** (plan 67): a size 1 token's disc touches its tile's edges; an elevated token's mark on the ground, and a picked token's gold band, are its base's shape and size (a disc, or its tiles' outline). | MVP |
| LOC-144 | Tactical **tile colours**: what moving into a tile costs (its own cost and its active temporary effects, stacked as the movement rules do): **white** (normal), **yellow** (×2), **orange** (×3), **red** (×4 and more), blended between, in soft tones; known tiles out of sight darker, tiles players don't know (the DM's) darker still; a highlight darkens the others. | MVP |
| LOC-145 | The tactical camera's **− ＋** (zoom) and **Look closely** (a magnifier next to Home: close on the picked token, else the last tile clicked); the camera is **isometric by default** (each viewer may switch to perspective). | MVP |
| LOC-146 | Others' **drags in 3D**: the piece stands where it would land, as in 2D. | MVP |
| LOC-147 | The **auto camera** (map Sets, 2D and 3D; each viewer's toggle by Ping, kept in their browser): the view goes, about ten tiles around, to a token someone else drags, a move someone else plans (its route's end), a character an action runs on (its token). Grab attention and the viewer's own pans and zooms still work; the next event takes the view again. | MVP |
| LOC-148 | After an action runs on a character, every screen that sees the character (live link screens too) is told its id (`action_focus`), nothing else. | MVP |
| LOC-149 | **Radar**, readable first: tiles flat black with their outlines in the Board colours (cost, known, hidden); walls as in Board with a lighter wire contour; pieces as in Board but darker, with a contour in their colour. | MVP |
| LOC-150 | **Animated views** in 2D: the view glides (in the browser, nothing sent per frame) to a grab attention, a focus on a token, a ping's notice and the auto camera's events; the 3D camera glides too. | MVP |
| LOC-151 | The **minimap on the tactical map**: the board from above in the tactical map's colours (what moving in costs, the fog, the highlight; Radar: black tiles outlined in them), creatures' dots as in 2D. | MVP |
| LOC-152 | The minimap shows the ground the 3D camera sees (and its centre), following it; a click or drag there moves the camera's centre to that point, its turn, tilt and zoom kept. | MVP |
| LOC-153 | Scenery's **density**: a slider (1% to 100%) for how many of its pictures stand on each tile, up to packed; 100% is the same count for every type of a category (Forests 100 a tile, Mountains 30); a type starts at its own; its hint says about how many a tile. A village, town and city are one settlement type at different densities. | MVP |
| LOC-154 | The map painter's tools pick a **theme** (Fantasy, Modern, Future), then a category and a type; the theme is the map's, shown by every painting tool and kept with it. | MVP |
| LOC-155 | A painting type belongs to one or more themes (most terrain, water, forests and mountains to all three); its flags are data, apart from how the tools show them. Future has the generic Transit brushes, and Modern has its own streets and freight tracks. The Storybook atlas expansion adds Fantasy brushes for biomes, coasts, crossings, settlements, ruins and mythical landmarks. | MVP |
| LOC-156 | The map's World map or Local map setting filters the paint picker. Brushes may be shared across scales, and changing the setting preserves existing paint. | MVP |
| LOC-157 | Local maps can show a short variant of a tall feature near a visible character token and lower a wall on a bordering occupied tile. | MVP |
| LOC-158 | Storybook offers world and local map assets for Fantasy, Modern and Future. All use the painter's colours, variants and lighting controls. | MVP |
| LOC-159 | **The map editor's undo** (plan 75): one stack per map (the last 100 steps), shared by the location page's editor and the full editor opened from a map Set; ↶ ↷ in its bar, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. | MVP |
| LOC-160 | A map step is one tool use (a paint stroke, walls, elevation, costs, regions, links, paths, labels, the grid, fog painted in the editor, pictures, layers); the daytime and the weather aren't steps. Put back tile by tile, like the Stage's. | MVP |
| LOC-161 | Map edits are never in a Stage's stack; tokens and fog changed from a map Set (in play) are, and never in the map's. | MVP |
| LOC-162 | Local maps use strict vertical orthographic art at encounter scale. Natural terrain can use irregular inked margins. Cliff treatments stay within their assigned width. | MVP |
| LOC-163 | **The Features tool is a paint tool** (plan 78): Paint (a click places one, a drag places a row, one a snapped spot a width apart; the next one's outline follows the pointer), Erase (a click or a drag over features), Pick (a feature's type, colours, size, rotation, mirror and look), the type's colours; no list, no ＋. The same on world and local maps. | MVP |
| LOC-164 | Each feature has its own size (25% to 400% of its type's), rotation (degrees) and mirror, and stands on its tile's centre, an edge's middle or a corner, or anywhere on its tile (**Snap**: Tiles; Tiles, edges, corners; Free). When painting, **Size** and **Rotation** are ranges (From, To): each one placed takes a size and a rotation at random within them (its outline shows the next one); Mirror and Look as set. | MVP |
| LOC-165 | **Select** (Features): a click picks the feature in front under the pointer; it shows a dashed box with corner handles (size) and a knob (rotation, by 15°; Shift: free); a drag moves it. Its row: size, rotation, mirror, look, Snap, eye, delete, colours. Keys: `[` `]` size, R a quarter rotation (Shift+R back; painting: the range), M mirror, L the next look, Delete; Esc deselects. | MVP |
| LOC-166 | A feature's **looks** (its type's variants) are one click away: Look (Random, or one of them) for the next ones, the next look on a selected one. | MVP |
| LOC-167 | Features hidden from players show a dotted outline while the Features tool is open. | MVP |
| LOC-168 | Ground clutter can be painted as Scenery. Painterly Fantasy puts trees, large rocks, and other precisely positioned props in Features. | MVP |
| LOC-169 | Features have an **Offset X** and **Offset Y** (plan 78): from the tile's centre, ±100% its edges (half a tile; a hex's sides across, its corners down), measured from the point the feature stands on (an overhead picture's centre). When painting, ranges like Size's: each one placed is moved off its snapped spot at random within them (past its tile: on the tile it lands on). A selected feature's offsets are edited in its row (no handles). | MVP |
| LOC-170 | **The brush picker** (plan 79): every painter tool (Terrain, Routes, Boundaries, Scenery, Effects, Features) picks its brush in a window, **Pick a brush**, opened from the tool's first button (the brush's picture and name): the theme (the map's) and the tool's categories on top, then the category's brushes as cards in a scrollable tray, the current one marked; a card picks it and closes the window; Esc keeps the brush. | MVP |
| LOC-171 | A brush's card shows its **picture as the map draws it** (the painter's own shaders and sprites, the map type's art, the type's own colours): terrain and effects as a patch of tiles, scenery the same, a road or a river across, a boundary with a corner, a feature alone; effects seen only at night, at night. Pictures come as they're drawn; meanwhile, and where WebGL is missing, the card shows the brush's three colours. | MVP |
| LOC-172 | Each map kind has its own styles, brush keys and artwork. Local maps default to Painterly Fantasy. Existing paintings retain their marks during the catalogue change. | MVP |
| LOC-173 | Painterly Fantasy uses strict overhead geometry and painted textures. Scenery covers low ground clutter. Features place, rotate and resize trees and individual props. | MVP |
| LOC-174 | Large trees show their base and draw the canopy at 20% opacity while a visible character occupies the tree's tile or a neighboring tile. | MVP |
| LOC-175 | Painterly Fantasy supports Fantasy, Modern, and Future brushes in every painter tool, including cold terrain, lava and environmental effects. | MVP |
| LOC-176 | Local wall caps are 2.5 times thicker. A soft contact shadow falls on terrain and routes on both sides below scenery and features. | MVP |
| LOC-177 | Local lights are placed with the Effects tool. Walls stop grid light, tall features can attenuate it, and normal maps give materials directional shading. | MVP |
| LOC-178 | Doors can open or close. An open door passes light and walking characters. A closed door blocks both. A window passes light and blocks movement. | MVP |
| LOC-179 | Effect markers appear in the editor and Stage Select. Brushes can declare a toggle, with off state stored per tile. | MVP |
| LOC-180 | Local maps have dark nights, directional daylight, surface normals for broad relief and short ground shadows. Lava can emit grid light. | MVP |
| LOC-181 | Local doors, trees and rocks have their own brush categories and the local catalog includes more tree and rock treatments. | MVP |
| LOC-182 | Organic local terrain and shores form rounded contours between painted tiles. Engineered floors keep exact edges. | MVP |
| LOC-183 | Local wood, masonry, and features have visible directional relief. A placed light mainly illuminates the surfaces facing it. | MVP |
| LOC-184 | Local light falls off smoothly between tiles on both grids. Closed doors and walls interrupt the gradient. | MVP |
| LOC-185 | Local road surfaces use Terrain. Lane stripes, ruts, and luminous road edging use Routes. Vehicles use encounter-scale footprints. | MVP |
| LOC-186 | Local terrain uses restrained fine relief and visible transitions where built floors meet other surfaces. | MVP |
| LOC-187 | Painterly Fantasy emission eases out between 10:00 and 11:00, stays off through 13:00, and eases back in by 14:00. | MVP |
| LOC-188 | Painterly Fantasy floors use painted, recolorable textures at encounter scale. | MVP |
| LOC-189 | Painted floor normals respond at the important joints and recesses of each material. | MVP |
| LOC-190 | A dedicated Lights tool places and edits local point lights with independent switches, radius, animation, and Spot, Falloff, and Ambient colors. | MVP |
| LOC-191 | Local light presets vary their illumination after grid occlusion. Siren lights support alternating phases. | MVP |
| LOC-192 | A map's grid has two looks (plan 87): **on top of the map** and **over the terrain** (plan 61: on the painted ground and routes, under scenery, walls, effects and features), each shown or hidden, with its own colour mode, opacity, width, style and glow. With both shown, the top one shows only where something covers the terrain (the painting's things, pictures): the two never add up on a pixel. Without a painting (or while the painter gets ready) the shown look is drawn on top. | MVP |
| LOC-193 | A map's weather lands on what is there (plan 87): on the top of a thing (trees, roofs, walls, features: rain sprinkles, snow settles on top, embers shower sparks), on water (rain ripples, snow melts, leaves and ash float), on lava (a hiss of steam) or other ground (splashes, settled snow, leaves lying); above a world map, what lands behind a standing thing is hidden by it. Local maps are seen from straight above: their weather's marks are round and spread along the ground, lightning strikes from above. | MVP |
| LOC-194 | A new location's map starts with its Saga template's new maps settings (TPL-26): the grid's two looks and the tactical look (plan 94). | MVP |

## Relationships (REL)

See `concepts/relationships.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| REL-1 | Admins and players create relationships between any two resources. Relationships are not part of the ruleset. | MVP |
| REL-2 | Each relationship has a type; types are directed (with optional inverse label) or undirected. | MVP |
| REL-3 | The app ships a predefined list of relationship types; each group has its own extra types, which players add, edit and remove in their own groups (admins in any group). | MVP |
| REL-4 | Every relationship records who created it and their role (admin or player), shown as a mark. | MVP |
| REL-5 | Every relationship belongs to one group; members see only the relationships of groups they are in (admins see all), filtered on the server. Players add, edit and remove relationships in their own groups. | MVP |
| REL-6 | Relationships have a start date and an end date (each an in-world date or "always") and an optional short note. A start date links the relationship to an Event. | MVP |
| REL-7 | Creating a relationship is fast from a resource page, from the graph (drag node to node) and from an event; missing targets can be created on the fly. | MVP |
| REL-8 | The backend builds a relationship graph on demand from a query; the frontend renders it. | MVP |
| REL-9 | Graph queries: all connections between characters; connections within a chosen set of resources with N external hops; around one resource up to N hops. | MVP |
| REL-10 | Graph filters: resource kinds/types, relationship types, creator (admins, players, a member), in-world date. | MVP |
| REL-11 | Graph viewer screen for all members (each sees only what they can see). | MVP |
| REL-12 | Comparison view: player relationships that match admin ones, that don't, and admin ones still unknown to players; the DM can show it on a Stage. | Later |
| REL-14 | Admins reveal a relationship to a group in one action (add it to that group). | MVP |
| REL-13 | Quick text entry ("A killed B") parsed into a relationship; later from voice/AI. | Later |
| REL-15 | A relationship's resource a member can't see comes back masked ("???": no id, no name). | MVP |
| REL-17 | Graph nodes show the icon, else the picture's face crop, else the initial (map resources too). | MVP |
| REL-18 | A resource's relationships read one line each: both ends with their icons, the relationship and its direction (→, ↔), who knows it, and edit and delete on the same line; dates and note under it. From a sheet the window is wide (plan 89). | MVP |
| REL-19 | **System relationships** (plan 88): a document's main subject (**has main subject**) and its citations (**cited in**) are relationships the app keeps from the document, read by whoever sees the document (an end they don't see masked), never edited, deleted or revealed by hand, not offered as types. | MVP |
| REL-16 | Relationships are added from every resource page (⟷ Relationships), the graph (drag a node's "+" onto another), an event's page and the Lore tab, in one sentence-like form; types ranked by recent use and the kinds linked. | MVP |

## Events and timeline (EVT)

See `concepts/events.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| EVT-1 | Event is a resource kind. Events have one exact in-world date (no partial dates) and maybe an end date (EVT-18), title, description, involved resources, sub-events (one level), visibility and creator. | MVP |
| EVT-2 | Resource sub-events: a sub-event type from the resource type's list (e.g. Location: discovered). | MVP |
| EVT-3 | Each resource type has a list of sub-event types, predefined and editable by the Saga admin. | MVP |
| EVT-4 | Relationship sub-events: adding one creates the relationship (start date = event date); giving a relationship a start date creates (or joins) an event. One record, shown in both places. | MVP |
| EVT-5 | Each Saga picks a calendar: real (Gregorian) or fantasy (predefined or defined by the Saga admin). | MVP |
| EVT-6 | The Saga keeps a current in-world date, the default for new events. | MVP |
| EVT-7 | Timeline screen: events in date order, filtered by visibility, resource, event type, creator and dates (EVT-16). | MVP |
| EVT-8 | Timeline slider: sets the in-world moment for other views (e.g. the relationship graph shows relationships active at that date). | MVP |
| EVT-11 | Eras: named periods with a start and end date (end optional while ongoing), shown on the timeline (EVT-17) and usable as filters (an era picks its dates). | MVP |
| EVT-9 | Fantasy calendar editor (months, week days, eras, leap rules). | Later |
| EVT-10 | Timeline Set type for Stages. | Later |
| EVT-12 | Saga → Calendar (DM): Gregorian, Twelve Moons or the DM's own months; today in the story. Dates keep their day, month and year when the calendar changes; template files carry the calendar. | MVP |
| EVT-13 | Each type's sub-event list lives in the Saga template (editable on the Template page); resource sub-events take any text, the list being suggestions. | MVP |
| EVT-14 | The moment in the story (timeline slider) is shared with the relationship graph. | MVP |
| EVT-15 | Events show as a **timeline** or a **list** (EVT-19) (remembered); the filters on top serve both. Clicking an event (a list card, an expanded box) opens the whole event in a modal, with a link to its page. | MVP |
| EVT-16 | Date filters: from and to (each optional); an event counts when any of it is inside; an era's chip sets them to its period; "Clear filters". | MVP |
| EVT-17 | The **horizontal timeline**: a line with ticks by zoom (days, months, years); circles in the type's colour, bars for periods; what would touch piles up (periods first, circles over them); eras colour the line (two alternating colours) with long ticks at their ends; today and the moment as lines. Events start collapsed; clicking one (or Expand all) draws a dashed line up to a box (title, dates, the start of the description) placed left or right of it where it fits (a period's box covers the period). Wheel zoom, drag pan, Fit, Today; a **minimap** of the whole timeline shows the part in view and moves it. | MVP |
| EVT-18 | An event may have an **end date** (the event kind's Ends, the app's: never deleted; older templates get it): never before its date; such an event is a period on the timeline. | MVP |
| EVT-19 | The events **list** is plain: one row per event (date or span, icon, name, type colour, the start of what happened, resources and relationships involved, its eras), oldest or newest first; later than the moment dimmed. | MVP |

## Rulesets (RUL)

See `concepts/rulesets.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| RUL-1 | Rulesets are data definitions loaded by the app, not code. | MVP |
| RUL-2 | The **DnD Lite** ruleset (our light take on D&D 5e 2014) ships with the app. | MVP |
| RUL-4 | Resource pages and edit forms are built from the ruleset; members view/edit attributes according to its rules (e.g. a player changes their PC's HP). | MVP |
| RUL-5 | Derived values (formulas) computed from other attributes. Done by calculated variables (RUL-21). | MVP |
| RUL-6 | Attribute resets (short rest, long rest, per session...) defined by the ruleset. Rests done by actions (RUL-20); per session later. | Later |
| RUL-7 | Compendium content (spells, monsters, items) shipped as pre-made resources with the ruleset. | Later |
| RUL-8 | Ruleset versioning; Sagas pin a version. | Later |
| RUL-9 | **Ruleset editor** in the app: create, edit, validate, import/export rulesets. | Goal |
| RUL-10 | Ruleset extension (homebrew on top of a base ruleset). | Goal |
| RUL-11 | Share rulesets between users. | Goal |
| RUL-12 | A ruleset defines resource types under the resource kinds (Document, Character, Location, Item, Event). | MVP |
| RUL-13 | Types can have subtypes (e.g. Character → PC, NPC); subtypes inherit the parent's attributes and add their own. | MVP |
| RUL-14 | Attribute types are structures built from blocks (text, number, boolean, choice, counter, resource ref, member ref, list, file, struct); authors can define reusable named structures. | MVP |
| RUL-15 | Each attribute declares default visibility and edit rules per group, including the contextual `controllers` group. | MVP |
| RUL-16 | Structural references between resources are attributes (refs to resources or members) defined by the ruleset. Free relationships are not part of the ruleset (see REL). | MVP |
| RUL-20 | **Actions** in the Saga template (`actions`): a name, a description, what it's on (characters, items or groups; optionally only some types), who runs it (its players, its party's players, any player, only the DM; the DM always can, viewers never), **costs** (where from, variable, amount, spent or only checked, needed or not), **changes** (plan 37, were gains: where to, variable, **add**, **remove** or **set**, an amount or a counter's max) and **triggers** (another action on itself, its party or each of a group's characters, without its costs, changes or triggers if asked). Values are numbers and counters. | MVP |
| RUL-21 | **Calculated variables** (type `calculated`): a total, count, lowest, highest or average of a variable over a list (a character's inventory or groups, an item's owner, a group's characters; each optionally multiplied by another variable), or a formula of the thing's own numbers and counters (+ - * /, brackets, min, max, floor, ceil, round). The server works them out whenever it sends the thing (cards and sheets too); nobody writes them. | MVP |
| RUL-22 | Running an action is **one change**: its costs, changes and the actions it triggers, all saved or none (a needed cost short: refused, saying what's missing). A loop stops; chains go at most 8 deep. The result lists the changes the member may see ("Thorin · HP 4 → 9"). A number or counter a thing has no value for counts at the variable's default. | MVP |
| RUL-23 | Saga → Template → **Actions**: the actions by what they're on, add one, and its editor (name, description, types, who, costs, changes, triggers) with what it does in words; a calculated variable's calculation is edited in its panel. The server checks every change against the variables. | MVP |
| RUL-24 | Where actions run: the character and item editors' **Actions** tab (a character's party's actions too, those the member may run), the group editor and the group card's **Actions**, a character sheet's **Actions** (Characters, the Actors Scene; not an instance's sheet). | MVP |
| RUL-25 | DnD Lite's examples: **Hit dice** (characters), **Rations** (groups), **Short rest** (a hit die for 5 HP), **Long rest** (HP and hit dice to the max), the party's **Long rest** (a ration, then each character's long rest), **Weight carried** (the inventory's weight). | MVP |
| RUL-26 | **Template › Actions** is a page of action cards, filtered (search, what it's on, a type, who runs it); a card opens the action's window: **Settings** and **Mechanics**. | MVP |
| RUL-27 | An amount is **Fixed** (its field wide enough for big numbers), **Max** (adding to or setting a counter) or a **Formula** (with a builder) of the thing's numbers with **dice** (2d6, level d20 + int), rolled on the server each run; the result lists the rolls (a player's: on their things). | MVP |
| RUL-28 | An action may **come with archetypes** (plan 101): only characters with one of them, at a level at least, have it (`archetypes`, `min_level`); the actions stay in Template › Actions, one can come with several archetypes. | MVP |
| RUL-29 | Actions on **cues** (plan 101): an action names the turn controls' cues it's proposed on (a fight's start and end, a round's start, its bearer's turn start and end); it joins the DM's review, ticked, with the conditions' lines (RUL-43): the app proposes, the DM confirms. Cues the Saga template names and the DM gives (rests, dawn): later. | MVP |
| RUL-30 | **Conditions**: temporary archetypes put on in play (by the DM or an action), giving variables and actions, reacting to cues, lasting some rounds or turns; no advantage, saves or rulings worked out by the app. Parked 2026-11-24. Replaced by RUL-36 to RUL-49 (plan 76: conditions are their own thing, not archetypes; they modify values rather than give variables). | Goal |
| RUL-31 | An action's **Notify**: who ran it (default; the DM is always told), only the DM (a secret: a player isn't told the result), everyone; the others get a **notice** with what each may see. | MVP |
| RUL-32 | An action's **changes** add (a counter never passes its maximum; Max fills it), **remove** (never below 0; a counter never below its min) or **set** a value (a counter: between its min and its maximum; Max: to it). Actions written with gains read as changes that add (templates, files). | MVP |
| RUL-33 | Saga → Settings → **Actions**: "roll their dice" (on by default): an action's formula dice are thrown on the live Stage's dice rollers, in the dice of the character's player (else whoever ran it), each formula a result ("Short rest (1d8 + 1)") on their row; a secret action (only the DM is told) never is. | MVP |
| RUL-34 | A group's action on **each of its characters** runs, for an instanceable character, on each of its instances that came with the group (on any Stage; their own values change, the character doesn't); a character with no instances: itself. The result names them ("Goblin 2") and their Stages update. | MVP |
| RUL-35 | A **counter** has a **min** (0 unless set) besides its max, set with its starting value (Template) and in a character's or item's Variables. Its current value always stays between them: the server sets a value past one to it on every write (forms, cards and sheets on Stages, instances, actions' costs and changes), and the DM's card editors clamp it as they save. | MVP |
| RUL-36 | **Template › Conditions** (plan 76): the template's conditions as cards (a search), ＋ to add one by its name; a card opens its window (a draft, Save checked by the server): name, **icon** (an emoji or a few letters; plan 91: or a shape, RUL-50), colour (plan 91: two, RUL-51), description (its parameters shown in it, `{dc}`), **who sees it** (everyone or only the DM). Commands `condition.add`, `condition.update`, `condition.delete` (refused while an action uses it). | MVP |
| RUL-37 | A condition's rules: **unique** (one per creature: the default, put on again refreshes it or adds a level; one per source; one in the Saga: put on someone else, it leaves the first; or stacking), **levels** (1 to 10, unique ones), **parameters** (named numbers or texts with a default, asked when it's put on), **on a defeated creature** (paused: the default; fires; keeps its turn). | MVP |
| RUL-38 | **While it's on**: modifiers on characters' numbers and counters (a counter: its max; the current shown no higher): add, multiply, at least, at most, set; an amount fixed or a formula of its level and parameters; from a level. Layers: adds, multiplies, at least / at most, sets (the latest applied wins), rounded once (whole bases by the template's **rounding**: down, nearest, up; decimals to 2 places). | MVP |
| RUL-39 | **Effects** on a cue (put on; its bearer's or its source's turn start or end; a round's start or end; it ends): a **reminder** (its text with the parameters), a **change** on the bearer or the source (add, remove, set; a number, max, or a formula with dice of the parameters, the level and the target's values), or an **action** run (on characters, on the bearer or the source); from a level. | MVP |
| RUL-40 | **Ends**: after N rounds (counted on its source's turn starts; sourceless: each round's start), after N of its bearer's turns (at their ends), its source's next turn start or end (turn ends count only for turns begun since it was put on), ask the DM at a cue ("Does it end?"), the fight's end; none: until taken off. | MVP |
| RUL-41 | **Effective values**: every place that shows or reads a creature's values uses its conditions' modifiers (cards, sheets, tokens, calculated variables, turn order, the map's movement allowance, defeated checks); the editor and its forms keep the base. | MVP |
| RUL-42 | Applied conditions live on the creature: a character's own, an instance's on its card (its own, as its values). Each: its condition (or an ad-hoc name), its **source** (a creature, kept by name when it's gone), level, parameters, time left, a note (the DM's), hidden (the DM's only). | MVP |
| RUL-43 | **The turn controls fire cues**: Start (round 1's start, the first turn's start), Next (the turn's end; the round's end and the next round's start; the next turn's start), End (the turn's end, the round's, the fight's); Previous fires nothing and a Next after it doesn't fire again. Time passes at once; what conditions do becomes a **moment** for the DM's review (only reminders: told at once). | MVP |
| RUL-44 | **The review**: a moment's lines: changes (their dice already rolled; the amount editable, ½), ends (ticked), asks (Stays / Ends), reminders. **Confirm** applies its ticked lines and Ends answers as one change (one undo step), its dice thrown on the live dice roller (RUL-48), a notice to the DM and to players with what they may see; **Ignore** drops it. Moments pile up, oldest first (30 at most); Confirm all, Ignore all. | MVP |
| RUL-45 | **Defeated creatures**: their conditions' time runs; paused conditions fire nothing; a condition that **fires** holds the turn on it for its moment (Confirm: it plays on if it's up, else passes); one that **keeps its turn** (Dying) isn't skipped. | MVP |
| RUL-46 | Putting a condition on fires its "put on" effects at once, taking one off its "it ends" effects (the DM did it; a reminder is told). | MVP |
| RUL-47 | An action's **Conditions** lines: put on (a level, rounds), take off, a level more, a level less; on itself (an item: its owner), its party, each of a group's characters, or **picked creatures**: running it asks "On whom?" (the live Stage's creatures whoever runs it sees). Their source is the character it ran on. | MVP |
| RUL-48 | Saga → Settings → **Conditions**: **Review effects** (on by default; off: applied at once, asks still wait), **Throw effects' dice** (on by default). | MVP |
| RUL-50 | A condition's **icon** is its **letter** or a **shape** of the library (plan 91): 50 minimal glyphs (40 for any setting, 5 modern, 5 futuristic), each with a name and tags; picked in a **shape picker** searched by name, tags and era; picking Shape first takes the best match for the condition's name. | MVP |
| RUL-51 | A condition has **two colours** (plan 91): its **background**, and its **details** (the shape's colour and the border's). Letters stay light (dark on a light background). Older conditions keep their look (their background: their colour, dark). | MVP |
| RUL-52 | A condition's icon shows the same everywhere (chips on cards and sheets, the Conditions grid, tokens' edges); a shape the browser doesn't know shows the letter (plan 91). | MVP |
| RUL-53 | An archetype carries **rules text** (plan 100): its text (Markdown), **features** by level (name, text, how it's used), tags, a cost in points and how it's used (a label). | MVP |
| RUL-54 | An archetype's **requirements**: another archetype at a level, one of several, or a number of the character at least so high; each from one of its levels on. | MVP |
| RUL-55 | An archetype's **bonuses**: a number or a formula (the character's numbers and `level`) added to a number or a counter's maximum, from a level on. They are added into the stored values; the build remembers what it added, so taking the archetype off takes them back and the values stay editable. | MVP |
| RUL-56 | An archetype **comes with** others (at a level of each), without choosing. | MVP |
| RUL-57 | An archetype's **choices**: opened at a level; so many picks or points to spend on costs, more at later levels; from categories (with one of some tags) or named archetypes; optional; adding to what the character has; only raising what it has; at most so many of each. | MVP |
| RUL-58 | The template's **creation**: the choices every character makes, generated **scores** (the variables, what they hold before, methods: a set to place, points to spend by a cost table, typed in, rolled in the app: RUL-70). | MVP |
| RUL-59 | A character keeps its **build** (picks by choice, scores, archetypes given by hand). The server works out its archetypes, its open choices (every option, and why one isn't allowed) and its issues: **errors** and **todos**. The DM may save with errors; a player is refused, and builds only when the template says so. | MVP |
| RUL-60 | The character editor's **Build** tab (when the template has creation): steps with how each stands, the picked choice's options with text, requirements and cost; every change checked by the server, with the numbers that change; levelling up by raising the class's level; **By hand** for the DM. | MVP |
| RUL-61 | A character's **features** (its archetypes' text and features up to their levels) in the editor's Features tab and the sheet's ☰, for the DM and who may edit it. | MVP |
| RUL-62 | An archetype category may be **off the sheet**: its archetypes aren't in the character's archetype list on cards and sheets (skills, score increases). | MVP |
| RUL-63 | A character's Actions list holds only the actions it has (RUL-28); past eight, a search. | MVP |
| RUL-64 | An action says **how it's used** (a label: "Bonus Action", shown beside its name; nothing counts actions) and may have **no button** (only triggered or proposed). | MVP |
| RUL-65 | Template › Actions edits an action's archetypes and level, label, cues and button. | MVP |
| RUL-66 | Template › Archetypes: an archetype's **Rules** tab (text, tags, cost, features, requirements, bonuses, comes with, choices); Categories: off the sheet. Template › **Creation**: the choices, what a level is, the scores. | MVP |
| RUL-67 | The template says what a character's **level** is (plan 105): the levels it has in named choices of the creation, added up; none: the game has no levels. | MVP |
| RUL-68 | A **building session** on a character (plan 105), opened by the DM's tokens and kept by the server: creating, a level-up (what it chose before stays, its scores too), a reset (the character built again from the start); a level it may be built to; picks added to a choice. A player's build outside it, over its level, or undoing choices in a level-up is refused. The DM's builds are never limited. | MVP |
| RUL-69 | **Done** closes a player's session once nothing is wrong or left to choose: the choices are locked until another token. Saving before that keeps the session. | MVP |
| RUL-70 | A score method that **rolls in the app** (plan 106): dice, sides, how many of the highest are kept, an amount added, how many sets to pick from, placed freely or as they fell, a lowest total. | MVP |
| RUL-71 | The server rolls a character's score sets and keeps every die on it; a player rolls once per token (creating, or reset; a reset keeps the dice, to be placed again, unless the DM asks for new ones), the DM any time. The builder shows each set with its dice, dropped ones marked. **Typed-in scores are the DM's** where the template has another way of generating them: players don't see that way and the server refuses it from them (a character keeps the ones the DM typed). | MVP |
| RUL-72 | **Guidance** in the template (plan 109): themes (name, pitch, text, how hard, tags with weights, a plan of archetypes in order with levels and notes, suggested scores) and words for tags; checked with the template; archetypes fit a theme by their tags. | MVP |
| RUL-73 | Building with a theme: its plan's options first with their note, then what shares its tags with which ones, in every choice; its scores in one click. Advice only: the rules decide. | MVP |
| RUL-74 | **Fill in from its plan**: everything of the theme's plan the rules allow now, one pick at a time, never leaving the build with more wrong than before; what was chosen stays; to the level the token opened. | MVP |
| RUL-75 | DnD Twinterview Lite ships 31 themes with plans to level 11, scores and tagged archetypes, generated from the owner's guidance files; each plan fills legally at levels 1, 5 and 11. | MVP |
| RUL-76 | DnD Twinterview Lite's rolled scores: 4d6 keeping the highest 3, **two sets** to pick one from, placed freely. | MVP |
| RUL-77 | **Lists of members** in the template (plan 112): a named list written once (Skills: Perception, Stealth...), each member maybe on a **base** character variable (Perception on Wisdom). Characters only. | MVP |
| RUL-78 | **Variable categories** on a list: each gives every member one character variable, keyed `category.member` (`skill.perception`), a number (with its starting value, who sees and edits) or calculated, named from the category's pattern ("{member} save"). They are ordinary variables everywhere: sheets, cards, bonuses, conditions, formulas, roll requests. | MVP |
| RUL-79 | A calculated category's **formula is written once**: `base` is the member's base variable, another category's key (same list) that category's variable of the same member (`floor((base - 10) / 2) + skill * 2`). Formulas everywhere read a category's variable by its key. | MVP |
| RUL-80 | A category's **named rolls** (Normal, Advantage, Disadvantage): each one of the dice roller's roll types, with the variable's value added or not. No dice are written in the category. | MVP |
| RUL-81 | DnD Twinterview Lite 0.2.0: abilities and skills as lists; ability checks, save and skill proficiency marks (0 none, 1 proficient, 2 expertise) and save and skill modifiers as categories, the calculated ones rolled Normal, with Advantage or with Disadvantage. | MVP |
| RUL-82 | A template's creation names the **character types built with it** (plan 113; none named: every type). A character of another type has no Build tab: its values are typed, its archetypes given by hand. | MVP |
| RUL-83 | DnD Twinterview Lite 0.3.0: only players' characters (`pc`) are built; the DM's characters and NPCs are typed. | MVP |
| RUL-84 | The **D&D spells** pack (plan 121): the spells of the D&D books the app's owner holds, one module per book, each asking the declaration of owning it. The app is private to the owner's tables. | MVP |
| RUL-85 | **D&D Basic** 0.1.0: the light D&D chassis with modules: **D&D classes** (the twelve classes: Hit Points, saves, Hit Point Dice, ability score improvements, each class's counters with a button to spend one and their return on a Short or Long Rest), the spell books, and **Twilight Interview** (all DnD Twinterview Lite adds). | MVP |
| RUL-86 | D&D Basic casters: spell slots by level from the class's table (a warlock: pact slots and their level), spell save DC, spell attack, cantrips and spells known or prepared; **Cast with a Nth-level slot** spends one; a class's optional **Spells** choice picks from the books that are on. Nothing else of a spell is run. | MVP |
| RUL-87 | An action may say what it is **a way to use** (plan 122): `uses`, an archetype category and the level it uses it at (a number, or a character's value). An archetype's own level is its `data.level`. | MVP |
| RUL-88 | **Using an ability**: a character uses an archetype it has, through an action that uses its category at its level or higher (the action's costs are paid) or freely (level 0, a ritual, a category nothing pays for, the DM). The DM and the players in control may; not while the game is paused. The live Stage's Sets that show abilities are told. | MVP |
| RUL-91 | An archetype category may name the data its lists are ordered by (plan 129): `order`, a data key. A sheet's list of the category and the builder's options are in that order (numbers before words), then by name; a category naming none keeps the order things were picked or listed in. The spells pack orders by level. | MVP |
| RUL-90 | An archetype category may say what a long list of its archetypes is narrowed by (plan 126): `filters`, up to 6 data keys, each with its name and optional names for its values (`{"0": "Cantrip"}`); cleaned when the template is read. The spells pack names level, school and book. | MVP |
| RUL-92 | A filter's data may hold several values (plan 133): the list offers each, and an archetype is kept when the chosen value is among its own; words are offered in the order of the names they are shown with. The spells pack adds two filters read from each spell's sigil: **Purpose** (its intents, in a player's words: Damage, Protection and healing, Creation and summoning, Change, Movement, Knowledge, Influence) and **Essence** (what it is made of: Fire, Mind, Space...). | MVP |
| RUL-93 | A template's action may say its **kind** (plan 139): spell-like, ability-like, common (none said) or system; edited with the action. It says only how a Stage shows the action being run. Using an archetype is of the kind of the action it is used through when that says one, else spell-like for what draws a sigil and ability-like for the rest. | MVP |
| RUL-94 | A character counter may be marked as meaning **defeat at 0** (plan 140; edited with the variable, Hit Points in the built-in templates). Only marked counters make a creature defeated (skull, turn skipped, conditions paused); a template with none marked counts the type's first counter. Any other counter at 0 (spell slots) changes nothing. | MVP |
| RUL-95 | An archetype category may have a **colour** (plan 141; an archetype may say its own in its data): "the colour of what was used", which an action effect's layer may take. Edited with the categories, and on EFX → Action effects for every category in play (a pack's too). | MVP |
| RUL-96 | In the Stage's Action control the groups start with **All** (plans 144, 145): it offers every action some group it covers has, and Run runs it on each of them that has it in **one run**: one result, one undo step, and the live Stage told once, so every group's characters show together. | MVP |
| RUL-97 | **All** covers the groups with a character on the Stage the Action control is on (plan 145): one of their characters has a card or a token there, or an instance there came with them. With no such group, All is not listed. | MVP |
| RUL-89 | An archetype category may say what is shown of its archetypes' own data with their rules (plan 124): `facts` (up to 8 data keys, each with the name it is shown under) and `sigil` (the data key holding what a sigil is drawn from). The D&D spells pack shows a spell's casting time, range, components, duration and book, and its sigil. | MVP |
| RUL-49 | DnD Lite 0.7.0 (0.8.0: TPL-27): the 15 SRD 5.1 conditions (Blinded to Unconscious; Exhaustion's 6 levels halve speed at 2, HP max at 4, speed 0 at 5; speed 0 on Grappled, Paralyzed, Petrified, Restrained, Stunned, Unconscious), **Dying** (keeps its turn, a death saving throw reminder), **Concentrating**; its Long rest takes an Exhaustion level off; its display templates show @conditions. | MVP |

Removed IDs: RUL-3 (replaced by RUL-12 to RUL-16 on 2026-11-19).

## Saga templates (TPL)

See `concepts/rulesets.md` ("Saga templates").

| ID | Requirement | Priority |
|----|-------------|----------|
| TPL-1 | A **Saga template** holds: character, item, document and location **variables** (shared and per type), types (character types with their player and instanceable flags, item types...), who sees what per type, display templates (characters and items), starting groups, Actors Scene starting tabs, turn order, fog presets; in files also the Saga's EFX environments and Stages (TPL-21). | MVP |
| TPL-2 | Each Saga has its **own copy**, made when the Saga is (plan 41; before, it read the built-in one until its first change): changes apply to the Saga at once, and a built-in template changing never changes a Saga. | MVP |
| TPL-3 | The **Template** (DM; a section of the Saga page): per kind, shared variables, types and a type's own variables; the variable editor (name, who sees, who edits, starting value, options, sorting, order). | MVP |
| TPL-4 | New variables: text, long text, number, yes/no, choice, counter. Keys come from names and never change, nor types. | MVP |
| TPL-5 | Deleting a variable keeps saved values (hidden). The app's own variables (name, controllers, parent) stay; types in use stay. | MVP |
| TPL-6 | A type changes who sees a shared variable (overrides). | MVP |
| TPL-7 | Add, rename and delete types (item types, character types...). | MVP |
| TPL-8 | **Starting content**: Actors Scene tabs (names, layouts, turns: not layout settings), turn order, dice rolls. New Actors Scenes start with the tabs. The starting groups are the Saga's own groups (plan 41: an export takes them; no separate list to edit). | MVP |
| TPL-9 | **Export** a Saga's template as a JSON file in its parts (TPL-28), with what the Saga set up: display templates (and the types they're the default for), fog presets, EFX environments, Stages and character groups (TPL-21). | MVP |
| TPL-10 | A **new Saga from a template file** (system admins), starting with everything in it. | MVP |
| TPL-11 | **Import** a file into a Saga, part by part (TPL-30); refused if the result lacks a type in use. A file from before plan 40 has its character categories turned into types first. | MVP |
| TPL-12 | **Actions** in the template: group actions (short and long rests: consume supplies, recover HP) and world actions, as rules the DM defines. Character, item and group actions done (RUL-20 to RUL-25); world actions (a day passes) later. | MVP |
| TPL-13 | The Template page edits events too, adds **date** variables (any kind) and each type's sub-event list. | MVP |
| TPL-14 | The Saga template's **dice rolls** (starting content): the roll types new Dice rollers start with, edited on the Template page. | MVP |
| TPL-15 | The Saga template's **group variables** (`group_attributes`): the Template page's Groups tab adds, edits, moves and deletes them like a kind's shared variables (no types; no who-sees rules asked, groups being the DM's); exported and imported with the template. DnD Lite has *Shared gold*. | MVP |
| TPL-16 | **Template › Archetypes**: a page of archetype cards (search, category filter, Categories…, ＋ New archetype); each opens a window: settings, its variables by the level each comes at (the variable editor, plus the level it comes at and **the levels where it changes**, only those), and a **Progression** table (levels × variables). | MVP |
| TPL-17 | The Template page's tabs are in its address (`?tab=`, and Characters' and Items' sub-tab `&sub=`), so links open one (display templates: `?sub=displays`, `?tab=item&sub=displays`; the older `?tab=displays` still opens them). | MVP |
| TPL-18 | Every kind's tab has sub-tabs: **Variables** and **Types**; Characters and Items also **Display templates**. Types (item types were "categories" until plan 39; character categories became types in plan 40): a list and the one picked (name, plural, sub-events, delete while unused and not the last, add); character types also *player characters* and *new characters instanceable*. Which display template a type uses is set in Display templates only. The Characters page's Types button opens the character types. | MVP |
| TPL-19 | A kind's **Variables**: on top, whose variables (every resource of the kind, or one type); below, that one list (add; a type: who sees the shared variables for it) and the variable being edited. | MVP |
| TPL-20 | Lists sort by **any number, counter (current value) or calculated variable** of the context (the Characters page, the Actors Scene's order and order tray), in a dropdown; nothing is named in the code, and variables no longer carry a "sortable" flag. | MVP |
| TPL-21 | A Saga template file carries what the Saga set up, never its content: its **Stages** (layout, environment, controls; each Set's type, name, place, layer, toolbars, who sees it by member group, and its settings), its **EFX environments** (without uploaded pictures) and its **character groups** (name, colour, flags; without characters or values). Not: characters, items, documents, locations, relationships, events, pictures, what was put on Sets (cards, Desktop pieces, map tokens, rolls), turns, the live Stage. Settings that point to the Saga's own things (member groups, display templates, fog presets, environments) go by name. | MVP |
| TPL-22 | Each Set type says which of its settings a template keeps (`SetType.template_settings`, `template_config`, `config_from_template`): the Actors Scene its tabs' layout settings and templates per type; the map its players' interaction, grid, fog preset and tactical map (plan 65); the Dice roller its roll types, speed, size, tray edge and who rolls; the Desktop its layout, gap and panel; the Timeline and Relationship graph their settings without resources. A file's settings are checked like the DM's changes; a bad one stays at its default, an unknown Set type is skipped. | MVP |
| TPL-23 | The built-in **DnD Lite** (0.5.0; 0.8.0 again from the Test Saga: TPL-27) is the Saga the DM adjusted for play, as a template: types Player, DM and NPC (instanceable), its variables, actions (Long rest, Roll Initiative; each on a character and a group), archetype categories, display templates, fog preset, EFX environments (Abstract Cave, Dark Night), Stages (Exploration: map, dice, Desktop; Encounter: EFX layers, Actors Scene, dice, Desktop) and groups (Player Party, Enemy). | MVP |
| TPL-24 | The Saga template's **movement rules**, one set for world maps and one for local maps (Locations → World map, Local map): diagonals, corners, difficult terrain, sizes (tiles, height, ignored elevation; the size variable), other creatures, squeezing, height, movement modes (allowed, own speed variable, cost without it, terrain). DnD Lite 0.6.0 adds Speed and Size. | MVP |
| TPL-25 | ~~The Saga template's tactical map look, per map kind~~ (plan 65; plan 67 made it each map's own: LOC-127, LOC-132). | MVP |
| TPL-26 | The Saga template's **new maps** settings (plan 94; Template → Locations → New maps): the grid's two looks (on top of the map, over the terrain: shown, colour, opacity, line width, style, glow) and the tactical map's look and height scale, checked as a map's own; a new location's map starts with them, maps that exist keep theirs; exports and imports carry them. | MVP |
| TPL-27 | The built-in **DnD Lite 0.8.0** (plan 94) is the Test Saga as a template again: its variables plus Speed and Size (and the movement rules naming them), its 20 conditions (15 specific: the speed effects as modifiers; 5 placeholders: Buff, Debuff, Save ends, Ongoing damage, Marked), actions (Long rest takes an Exhaustion level off), display templates, groups, fog preset, 5 EFX environments, 13 world and 15 local map weathers, Stages Exploration and Encounter, new maps' crosshair grid on top (contrast, 25%) and solid one over the terrain (contrast, 20%), the tactical board at ×0.2. | MVP |
| TPL-28 | A Saga template file holds **four parts** apart, any of them (plan 99; format version 3): **rules** (kinds' variables and types, group variables, archetypes and categories, creation, rounding), **game** (actions, conditions, movement, who sees and edits each variable), **display** (display templates) and **starting** content (starting groups, tabs, dice rolls, calendar, new maps, fog presets, EFX environments, Stages). A Saga keeps one flat document; flat files are still read. | MVP |
| TPL-29 | **Export** asks which parts the file carries (all four ticked). | MVP |
| TPL-30 | **Import** opens a window: what each part of the file holds in numbers, and per part **Skip**, **Add** (the Saga keeps what it has and gets what it lacks) or **Replace**; it starts on rules and game replacing, display and starting content adding. The server previews the choice and says why one wouldn't work before anything changes. No confirmation dialog. | MVP |
| TPL-31 | The Template page's tabs are grouped by part: **Rules** (the kinds, Groups, Archetypes, Creation), **Game** (Actions, Conditions), **Starting** (Starting content); the display part is Characters' and Items' Display templates. | MVP |
| TPL-32 | The built-in **DnD Twinterview Lite** (plan 102): the user's *Twilight Interview* book as a template, generated from the book's data (`backend/scripts/build_twinterview_template.py`): its four classes built whole (abilities, saves, skills, lineages, backgrounds, genes, gifts, Dominions and spells, Disciplines and talents, secrets, nodes), their resources by level, and actions that track them (stamina, blood, supplies, analysis, Hit Dice, rests). It doesn't run the fight. | MVP |
| TPL-33 | **Import a built-in template** into a Saga (plan 104; the DM, Template page): a dropdown of the built-in templates with their versions opens the import window (TPL-30) on the one picked: the same parts, modes and checks as a file. | MVP |
| TPL-34 | Template › Creation: **What a level is** (the choices whose levels count), and score methods rolled in the app with their settings. | MVP |
| TPL-35 | Template › **Guidance**: themes and the words for tags, edited by hand (a theme's tags by weight, its plan in order, its scores); part of the template's rules when exported and imported. | MVP |
| TPL-36 | An archetype and a guidance theme may each have a **picture** (plan 110), set by hand in the template's editors (the app's uploader; ✕ takes it off). It shows on the builder's options and themes and beside the archetype in a character's Features. It is one of the Saga's uploads; every member of the Saga sees it; a picture of another Saga is refused. | MVP |
| TPL-37 | A template file's optional fifth part, **Pictures** (`art`): the pictures of the rules' archetypes and themes inside the file (base64, each under a key that the things showing it name), writable by hand. Export lists it with its count and size; it goes only with the rules, and without it the file has no pictures. At most 300 pictures and 40 MB a file. | MVP |
| TPL-38 | Importing a file or a built-in template, **Pictures** is **Skip** or **Add** (shown with its count and size): on Add each picture named by what the Saga's template becomes is made an upload of the Saga, checked as any upload (real picture, size and pixel limits), and what the Saga has of the same key without a picture gets the file's; a picture already there isn't made twice; one that is broken or over the limits is left out and named in the result. A new Saga from a file or a built-in gets its pictures the same way. | MVP |
| TPL-39 | **DnD Twinterview Lite** ships the book's own art for its four classes and its vampire lineages, put in the file by its generator. Bundled pictures are the owner's own or openly licensed. | MVP |
| TPL-40 | Template › Characters › **Categories** (plan 112): the lists of members (members, each one's base) and the categories (list, number or calculated, name pattern, starting value or formula with its written-out example, who sees and edits, named rolls), edited in place; an import that adds brings the lists and categories the Saga doesn't have. | MVP |
| TPL-41 | Template › Creation › **Who is built this way** (plan 113): one chip per character type, at least one on. | MVP |
| TPL-42 | A template names its **modules** (plan 121); archetype categories, archetypes, actions, conditions, creation choices and guidance themes may belong to one. A Saga plays only with what is core or of a module that is on; turning a module off keeps its content in the Saga's template and takes it out of play, with the choices and triggers that pointed at it. | MVP |
| TPL-43 | Template › **Modules**: the Saga's admins turn each module on or off. A module may require others (it goes off with them) and may ask for a **declaration** (owning the book it brings): it goes on only once the declaration is made. | MVP |
| TPL-44 | **Packs**: lists of archetypes kept once by the app and read by templates (never copied into a Saga); their entries belong to modules. Browsers read a pack once per version, signed in. An archetype may carry its own `data`. | MVP |
| TPL-45 | `make spells-pack` and `make dnd-basic` rebuild the spell pack and the D&D Basic template from their generators. | MVP |
| TPL-46 | The spellbook's source (page, data, scripts) lives in the app (`backend/sagacraft/spellbook/`), and the server makes its pages itself (plan 122): nothing is generated or run apart from the app. | MVP |
| TPL-47 | Importing a template into a Saga turns on the file's modules that hold what the Saga's characters have (plan 121: a Twilight Interview Saga taking D&D Basic gets its Twilight Interview module on), and says which. A Saga's template keeps every module's entries, on or off, whatever is changed in it. | MVP |
| TPL-48 | A spell's sigil is drawn from an **authored vector** (plan 123): an AI reads the spell and gives weights (1-10) to the essences it is made of and the intents it is for, its reach and its flow; the vectors, the symbols drawn (the strongest and those at least half of it; 3 essences and 2 intents at most), the noises, random factors and colours are worked out from those by code. A spell with no authored vector is estimated (TPL-51). | MVP |
| TPL-49 | The authored vectors are kept beside the spell data, each with the fingerprint of the spell text and of the symbol definitions it was made from (plan 123). A script says what needs authoring (no vector, the text changed, other symbol definitions, the spell gone) and writes it as work files for the AI; its answers are checked and kept all or none; the catalogue and the spells pack are rebuilt from the store (`make spells-check`, `spells-apply`, `spells-build`). | MVP |
| TPL-50 | The instructions the authoring AI follows are kept with the store (`spellbook/database/spells/authored/PROMPT.md`), so any AI can author the vectors again; the most capable one at hand does (plan 123). | MVP |
| TPL-51 | A spell with no authored vector is **estimated** from the authored ones (plan 123): the authored spells most like its text vote for its essences and intents, a damage type named counts for its essence, its reach is read from its range and the distances it names, its flow from the neighbours and the shapes it names. Nothing to install; a script measures how often the estimate agrees with the authors. A spell's sigil parameters say where they came from (authored, estimated, model). | MVP |
| TPL-54 | Authored sigil vectors are checked against their spell's own words (plan 127, `spell_vectors.py doubts`): a rolled damage kind that isn't drawn, a first essence the text never names, five kinds of damage to choose from without Magic alone, a reach two classes from the range line, a shape the range or name says. Doubts go to the author as a work file; an entry kept through a doubt records it (`kept`) and is asked again only when authored anew. No shipped vector is left in doubt. | MVP |
| SAGA-34 | A list of spells shows each spell's sigil small and still beside its name (plan 134: the builder's options). The pictures are made by one hidden sigil player, a few at a time, as the rows come into view, cut to what is drawn, and kept for the visit; a row's place is held while its picture is made, and a browser that can't draw them shows the list without. | MVP |
| SAGA-35 | A character sheet's list entry that has a sigil shows it (plan 136): small beside its name on screen, plain (its lines in the spell's colour, no glow); large and still, in the middle, when the entry is read whole; large at the right of its name and facts on paper. With the ink saver it prints as dark lines on white. Every sigil of the pages is there when they are printed, and the pages are measured the same with or without the pictures. | MVP |
| SAGA-36 | A sigil opened large is read with a legend (plan 138): its school, then a row for each symbol drawn, saying what the spell is made of (its essences), what it is for (its intents), its reach and its flow, each with the symbol's meaning, and what its runes spell (its name), taken from the definitions the vectors are authored against. | MVP |
| SAGA-37 | **Create a palette** (plan 142; Saga → Members, Player colours, under Add this colour): a window with a count of **hues** (2 and up, spread evenly round the colour wheel), of **saturation layers** (more than 1: paler colours) and of **brightness layers** (darker colours), each stepping evenly down from the full hues and never to none (2: full, then half), never both lowered at once; every other added layer (the 2nd, the 4th) sits between the hues, one colour between each two neighbours (10 hues: 9), the others on the hues again; it shows the palette (the full hues, then the paler, then the darker) and its number of colours, and replaces the Saga's swatches (at most 100). **Reset players' colours** (on by default) starts every player and viewer again on one of the new swatches; off, everyone keeps their colour until they pick another. | MVP |
| SAGA-33 | A sigil is centred and sized by what is drawn of it (plan 132): each school frame says the box its lines are drawn in, measured from the art's own points, the page adds the symbols placed outside the frame, and the sigil player fits that box to its frame. A triangle or a star fills its space like a circle does, at every spell level. | MVP |
| TPL-56 | The judgements already made are written out for the next author (plan 135): `authored/EXAMPLES.md`, made from the store whenever the catalogue is built, lists for every essence, intent, reach and flow a few spells an author gave it to (the simplest readings first, one per spell name) with their whole answer, and the spells of two natures. The authoring prompt has the author read it first. | MVP |
| TPL-57 | The Twilight Interview's spells have sigils (plan 137): a vector authored for each, with the school it would have, kept beside the template's generator; a sigil may say the level its frame is drawn at (a cantrip 0, Dominion ranks I to V the frames of levels 1, 3, 5, 7, 9) and is then drawn at that one only. A spell whose name or text changed is listed for the author and left without until answered. | MVP |
| TPL-58 | The built-in templates are **Simple Example** (`dnd_lite`) and **DnD Basic** (`dnd_basic`) (plan 139). The Twilight Interview is DnD Basic's module: its spells are cast from the sheet ("Cast a spell at rank N": the spells of that rank or lower), and the generated file the module is made from is kept in `rulesets/archive/`, not offered. The built-in templates' actions say their kinds. | MVP |
| TPL-59 | A template file carries the Saga's action effects with what they play for (plan 141), in its starting part; importing adds the ones the Saga lacks by name, or replaces them. | MVP |
| TPL-55 | Different spells whose sigils would draw the same are found (plan 131, `spell_vectors.py alike`): spells of one school and level with the same drawn essences and intents, reach and flow, editions of one spell counted once. The groups go to the author as a work file; spells are told apart only by what their own words give (a trace that is clearly part of the spell, a purpose left out), and a group of spells that are the same kind of thing is kept (`kept` lists `alike`), asked again only when a spell nobody looked at draws like it. No shipped group is left open. | MVP |
| DSP-63 | A sheet's list entry carries what its archetype's category shows of it (plan 128: `facts`, as text): a spell on the sheet is read with its casting time, range, components and duration, on screen and on paper, wherever the list shows more than names. Read whole (a click, also on a spell shown in full), it shows the facts and, with the Saga's template at hand, its sigil. | MVP |
| DSP-64 | An entry of a sheet that can be used ends with a button across its card, **Cast** (what draws a sigil) or **Use**; the entry read whole has the same button (plan 139). Small sigils (a sheet's entries, the builder's list) have no background and no glow; on paper an entry's sigil is large at its top right and the entry's text goes around it. | MVP |
| DSP-65 | Text drawn in a colour of the Saga's (a player's, a character's, a template's) always has an **outline outside its letters**, in that colour with its brightness moved by half the scale (darker around a bright colour, brighter around a dark one), by one rule everywhere (plan 145): a card's and a standee's name, the name under thrown dice, a ping's name, the words of EFX - Actions. | MVP |
| TPL-53 | A sigil has a frame for every spell level (plan 125). Levels 0 to 2 are drawn; levels 3 to 9 are made from the school's level 2 drawing, each with its own steps outwards: a **band** (the outer band of writing echoed one step larger) or a **rim** (the outline once more), lines only where a band would run into the figure or shrink the core too far. Every level differs from the one before; the view widens with the frame; a level drawn by hand replaces the made one. | MVP |
| TPL-52 | The spells pack tags each spell with what its sigil is drawn from (plan 123): its essences and intents, `reach_<reach>`, `flow_<flow>`, so a search by tag finds the fire spells or the touch ones. A frame with no large ornament place (Abjuration, Divination) draws a spell's second essence or intent in three of its medium places. | MVP |

## Items (ITEM)

| ID | Requirement | Priority |
|----|-------------|----------|
| ITEM-1 | **Items tab** for every member: the items they may see, search, type and tag filters; new item (DM) picks its type. | MVP |
| ITEM-2 | Items have shared variables and their **type**'s own (DnD Lite: weapon, armor, consumable, gear, treasure; "categories" until plan 39). | MVP |
| ITEM-3 | An item's page: its **sheet** (the item display template's) for everyone who sees it; the DM's form beside it. Item links and inventories open the same sheet. | MVP |
| ITEM-4 | **Item display templates**: per item type a default; built from the type; edited like character templates (sheet only). | MVP |
| ITEM-5 | A character's **inventory** lists items (add with the picker, remove). | MVP |
| ITEM-6 | Item quantities and per-owner copies (three potions; this character's longsword). | Later |
| ITEM-7 | The item editor is the same full-screen tabbed editor (Admin, Identity, Variables). An item with a counter (Uses, charges) can be **used** from a character's inventory: one less, by the DM or whoever may change that inventory. | MVP |

## Documents (DOC)

| ID | Requirement | Priority |
|----|-------------|----------|
| DOC-1 | **Documents tab** for every member: the documents they may see, search, type and tag filters; new document (DM). | MVP |
| DOC-2 | A document is **pages** in order, each a text (title, text) or a picture (title). | MVP |
| DOC-3 | The **reader**: one page at a time (arrows, the page list, ← → keys); the resource view opens documents in it. | MVP |
| DOC-4 | The DM adds text and picture pages, edits titles and text, reorders and deletes pages; picture pages count against the "document" upload category's limit. | MVP |
| DOC-5 | Per-page visibility (reveal a document page by page). | Later |
| DOC-6 | PDFs and other files as documents. | Later |
| DOC-7 | **Folders**: the DM files documents in folders (LORE-12); the Documents tab lists them (all grouped by folder, one folder, or those in no folder). | MVP |
| DOC-8 | The DM makes, renames and deletes folders (documents stay, out of any folder) and files documents by dragging their cards onto a folder or with the document page's folder picker; a new document made in an open folder goes in it. | MVP |
| DOC-9 | Members see a folder when it's shown to them or holds a document they can see, with the count of those only (LORE-12). | MVP |
| DOC-10 | A document can have a **main subject** (a character, a location, an item: About…), set by its writers; the subject's Documents (a character's or item's editor tab, a location's window) list the documents about it (new, read, write, delete) and those citing it (plan 88). | MVP |
| DOC-11 | The Documents list's sidebar: **All documents**, **By folder** (the folders) and **By entity** (the subjects of the documents this member sees, with counts), each part folding away; a card opens the viewer, its writers have ✎ to write it (plan 88). | MVP |
| DOC-12 | Text pages are **Markdown**, written **in place** (the page itself is the editor: headings show as headings), with a formatting bar (headings 1 to 3, bold, italic, lists, quote, divider, cite) and saving by themselves; no page title field (an older page's title becomes its first heading) (plan 88). | MVP |
| DOC-13 | **Citations**: in a text page, @ and three letters list the three best matching characters (a player character green, others red), locations and documents and More… (the picker); a citation shows as a chip and opens its resource; each cited resource gets the relationship "cited in" (removed with the citation) (plan 88). | MVP |
| DOC-14 | The **document viewer**: a window over nearly the whole screen; its tray: **Index** (headings by level, else the pages), **Bookmarks**, **Citations** (each resource, opening to its places), each item taking you to its place; on top the page controls (pages, zoom, Fit), Edit for its writers (plan 88). | MVP |
| DOC-15 | **Bookmarks**: players and the DM mark a passage of a text page (select it, Bookmark) or a region of a picture page; kept per member and document; each member picks who else sees their bookmarks on a document (the DM always does) (plan 88). | MVP |
| DOC-16 | **Players write documents**: their own (its owner), seen by them and the DM until they share it with the players; they write, title, share and delete them whatever the template's rules (plan 88). | MVP |
| DOC-17 | Comments on bookmarks; citing items and events; live collaborative editing. | Later |

## EFX: environment effects (EFX)

| ID | Requirement | Priority |
|----|-------------|----------|
| EFX-1 | An **EFX** page (top bar, DM only) where the DM builds **environments** (later other EFX, like sounds). | MVP |
| EFX-2 | An environment has three layers: **far background** (sky, space, colours, abstract, a picture; opaque), **near background** (landscape, fog, abstract, a transparent picture; can be empty) and **foreground** (weather, fog, abstract, vignette; procedural only). Each layer stacks up to 4 effects, in an order the DM sets. | MVP |
| EFX-3 | The effects: colours (plain, vertical, radial); a **sky** (time of day, sun or moon, stars, clouds, wind); **space** (nebulae, stars, a planet, drift); **abstract** (bokeh, aurora, silk, light rays, dust); a **picture** (uploaded, "Environment pictures"); a **landscape** (mountains, hills, forest swaying, water shimmering, buildings; colours, height, variation); **weather** (rain, storm with lightning, snow, hail, sandstorm, leaves, wind, embers as short strokes, dark motes, fireflies; wind, size, chaos, length, colour); **fog** (near or fore: sliding banks; speed and direction, size, opacity, how low it lies, colour; density is the intensity); a **vignette**. Animated. | MVP |
| EFX-4 | Animated effects have an **intensity range** and a **variation interval**. Each range eases to a new value on the shared clock. At 0 seconds it holds at its midpoint. | MVP |
| EFX-5 | A **live preview** of the three layers, with an optional sample Stage between near and fore, and full screen; changes save by themselves and show live on the Stages using the environment. | MVP |
| EFX-6 | Examples to start from (our own): Starry night, Stormy coast, Deep space, Autumn forest, Desert noon, Ember cave, Dreamscape; duplicate, delete. | MVP |
| EFX-7 | A Stage has one environment (Build's Stage panel). **EFX Sets**: far background, near background, foreground (each shows its layer of the Stage's environment; they never catch clicks; fill their box; added at the back or the front, full screen / covering the other Sets, frameless) and **EFX Controls** (the DM's, in the Set bar: the environment in a dropdown, an eye per EFX layer, a link to the EFX page; the Set see-through). | MVP |
| EFX-8 | Players get the layers' effects (pictures as signed URLs), never the environments or the DM's choices; the effects check against a catalog on the server. With reduced motion asked for, effects stay still. | MVP |
| EFX-9 | Sounds and music as EFX; environments per Actors Scene tab. | Later |
| EFX-10 | **Map weather** (EFX tab; plan 87: its own tab, World maps and Local maps): the Saga's list of map weathers (add, rename, delete, edit: effects over the map, like an environment's foreground); a Saga starts with presets (clear, light and heavy rain, thunderstorm, light and heavy snow, snowstorm, sandy wind, sandstorm, mist, falling leaves, emberfall, ashfall). | MVP |
| EFX-11 | Map weathers travel with the Saga's template like environments. | MVP |
| EFX-12 | Map weather is its own EFX tab (beside Environments and Fog presets), with two lists: **World maps** and **Local maps** (plan 87); a map's Weather tool lists its kind's. A Saga starts with each list's presets (local: clear, light and heavy rain, thunderstorm, light and heavy snow, snowstorm, sandy wind, sandstorm, mist, fog bank, falling leaves, fireflies, emberfall, ashfall), the local ones the first time Local maps opens. | MVP |
| EFX-13 | A map weather has two layers (plan 87): **At map height** (weather and fog among the map's things: under what stands taller than its **height**, 0.1 to 4 tiles, veiling what is lower: mist among the trees) and **Above the map** (weather, fog, light, a vignette: over everything, as before). | MVP |
| EFX-14 | The Map weather preview shows the weather over a sample map of its kind (a world map from the front, a local map from above) with a pond and trees: the layer at the map's height under the trees, the one above over them, landings on crowns and water. | MVP |
| EFX-15 | Map weathers' kinds and their height at the map's height travel with the Saga's template. | MVP |
| EFX-16 | Independently animate the numeric settings of an effect within dual-handle ranges. Fixed settings and existing environments keep their values. | MVP |
| EFX-17 | Open a Stage environment from a library with rendered scene previews. The editor keeps its live composition visible while the layer stack and effect settings cards scroll in their own pane. | MVP |
| EFX-18 | Compose painterly skies, varied terrain and settlements, moving water, weather, and abstract light. | MVP |
| EFX-21 | **Random environments** (plan 92): 🎲 beside the environment list (the Stage's EFX control, an EFX Set's panel, the EFX page) opens a matrix of 8 rows by 8 options: Setting, Place, Colours, Mood, Time of day, Weather, Magic, Energy; each option an icon over its name (Colours: the palette's colours); one pick per row; Fill the rest, Clear; Generate once all are picked. | MVP |
| EFX-22 | Generate makes the Saga's **"Random"** environment from the picks (each narrows the values the dice pick: settings, colours, amounts, speeds, how often they vary), replacing the last one; on a Stage, the Stage shows it at once; on the EFX page, it opens in the editor. Renamed (or duplicated), one is kept (plan 92). | MVP |
| EFX-23 | The picks are **remembered** in the browser (per Saga) as they're made: the window opens with them, and **↻** makes another from them in one click (plan 92). | MVP |
| EFX-24 | Whatever the picks, the environment is one the catalog accepts (at most its effects per layer, something behind the Stage, never one weather twice); the same picks and seed make the same one (plan 92). | MVP |
| EFX-25 | **Describe it** (plan 93): on top of the random environment window, the language (remembered), **Describe in text** and **Describe in voice** (listening at once, one click: the browser's speech recognition, live and editable; Stop reads it); the DM says or types the scene in **English or Brazilian Portuguese**; where the browser can't listen, it's typed. The picks read from the words pop in with a gold glow and keep a 🗣, with a line saying how much came from them. | MVP |
| EFX-26 | The description is read (no model: a deterministic interpreter on the server) into the eight rows (the rows it understood picked and marked; the rest kept) and **refinements**: details the matrix can't say, shown as removable chips (＋ to add one); the DM changes both before Generate (plan 93). | MVP |
| EFX-27 | Refinements are an allowlist (35: the sky's, the air's, the land's), each a defined change to the recipe (a range narrowed, an effect required or taken away), on the same roll; Generate and ↻ keep them with the picks (plan 93). | MVP |
| EFX-28 | Reading handles both languages' synonyms, stems and plurals, colour words, negation ("no lightning", "sem relâmpagos"), clauses ("but", "mas"), ties (the more specific phrase, then the last said; a scale's middle; a row nothing spoke of keeps its pick) and clashing refinements (the last said); equivalent English and Portuguese descriptions read the same (plan 93). | MVP |
| EFX-30 | The sky has a **Flat (storybook)** kind of cloud: round puffs on flat bottoms in two flat tones, crisp edges, no gradients; random scenes favour it for fairy-tale settings and colours. **Cirrus** is the usual kind in random scenes and new skies (plan 93). | MVP |
| EFX-31 | Descriptions set the clouds' **colour** (white, grey, pink, purple, golden, orange, red, blue) and **kind** (wispy, fluffy, flat) as refinements (plan 93). | MVP |
| EFX-32 | The examples ("From an example…") include the Test Saga's Stage environments: Abstract Night, Aurora Night, Cold Night, Desert, Other Planet (plan 94; kept as data). | MVP |
| EFX-33 | The sky's **moon** is painted like the other effects (plan 94): one flat tone, a few round craters a shade darker, a soft rim, a clean shadow for its phase. | MVP |
| EFX-34 | A template file's **map weathers** (world and local, by kind and name) are a new Saga's first ones: the app's presets come only for a kind the file doesn't bring (plan 94). | MVP |
| EFX-29 | Only the text reaches SagaCraft: the voice stays with the browser (and its speech service, or the device where it recognises locally) (plan 93). | MVP |
| EFX-20 | The Stage's EFX control (and the EFX Sets' inspector) lists the Saga's Stage environments only, never its map weathers (plan 91). | MVP |
| EFX-21 | **Action effects** (plan 141): on EFX → Action effects the DM builds what plays over a character when something is done: a stack of up to 6 layers (flame, fireball, wildfire (the three fires in crisp bands of colour, or softened), glow, magic circle, shockwave, rays, sparks with their thickness, trail on their path and flare, motes with their shape (round, star, diamond, ring, skull, bone, heart) and trail, drops, splashes of liquid, vines or tentacles growing from the bottom, mist, lightning), each with its colour (picked, or the character's player's, its group's, or the colour of what was used, with a colour for when there is none; shifted lighter/darker and in hue, each shift a range the layer runs through its own way: a fire's bands from edge to heart, a colour per particle, ray or lightning flash), its share of the effect's time, and its numbers as **ranges**: each play, on each character, draws its own values. Built by hand: nothing is derived, nothing reads a spell's sigil. Examples to start from; a preview that plays it. | MVP |
| EFX-22 | An action effect is **attached** on the EFX page to what it plays for (plan 141): an action of the template, an archetype category, or a whole kind of action; the most specific plays (action, category, kind); a target has one effect (attaching it elsewhere moves it). Actions hold nothing about effects. | MVP |
| EFX-23 | **Effect files** (plan 143): an open environment, map weather (world or local), action effect or fog preset has **Export** (a small file, named after it); each of their lists has **Import…**, which makes a new one from a file of its own kind (another kind is refused in words) and never replaces anything. A file leaves out the Saga's uploaded pictures and what an action effect plays for. The server checks an imported effect like any new one. | MVP |
| EFX-19 | Landscape composition uses fixed density and layer counts, depth-based size ranges, and horizontal placement with inverse spread. Mountains and hills have their own height and detail controls. Mountain ridges step down toward the foreground. Landscape sections have separate variation intervals for haze, forest wind, windows and current. | MVP |

## Non-functional (NFR)

| ID | Requirement | Priority |
|----|-------------|----------|
| NFR-1 | Real-time sync for Stage changes (target: under 1 s at the table). | MVP |
| NFR-2 | Works on desktop browsers and phones (responsive). | MVP |
| NFR-3 | Uploaded files stored outside the database (object storage), access-checked. For now in Postgres, served cacheable (NFR-9); object storage when the database grows past a few GB (plan 31). | Later |
| NFR-4 | Reconnecting players get the current live Stage state. | MVP |
| NFR-5 | Interface in English and Brazilian Portuguese. | Later |
| NFR-6 | Works on a poor connection for the DM. | Later |
| NFR-7 | The whole app runs locally with Docker, started by one command. | MVP |
| NFR-8 | The app deploys easily to Railway: Dockerfile per service, settings from environment variables, migrations on deploy, no local-only state. | MVP |
| NFR-9 | **Pictures are cached**: a picture keeps one signed URL for a window (6 h, then works 2 h more) and is served `public, immutable` until its URL stops working, with an ETag; composed map pictures too (their URL names the map's version). A CDN in front of the API can keep them. | MVP |
| NFR-10 | **Pictures at the size they show**: the frontend asks for the width a picture is drawn at; the server serves a smaller WebP copy (96 to 1536 px), made once and kept, deleted with its file. | MVP |
| NFR-11 | Pictures load **lazily** (off screen: when scrolled to), and only once their box is measured. | MVP |
| NFR-12 | **Compression**: API JSON is gzipped (not pictures); the frontend's code and styles are gzipped by nginx and its hashed files cached a year. | MVP |
| NFR-13 | **Code splitting**: pages load the first time they open; the 3D dice (three.js) with the first Dice roller. | MVP |
| NFR-14 | **Database**: a file's bytes load only when served; indexes on the hot lookups; lists read what calculated values need once; the schema matches the models (`alembic check` clean). | MVP |
| NFR-15 | **Platforms**: works in current Chrome, Edge, Firefox and Safari on Windows, macOS, Linux, iOS and Android (touch too). WebGL shaders build under every graphics backend (`make gpu-check`); where WebGL is missing, maps fall back to a plain 2D drawing and say so in the console. | MVP |
| NFR-16 | **Memory**: the server composes players' map pictures at most two at a time, and reuses the pictures between fog changes: painting fog never runs a small server out of memory. | MVP |
| NFR-17 | **Small changes stay small**: a change to the Saga (a member's colour, a setting) reads the Saga's overview again, and its template only when the template changed (the overview carries its version); refreshes asked for at the same time run as one. The same read asked for twice at the same moment (two parts of a page opening together) goes out once; a read asked later is always a new request. A player's screen reads a changed template once it has stopped changing for a few seconds. Plan 111. | MVP |
| NFR-18 | **Lean pushes**: a push to everyone reads the Saga once, whatever the number of members; whoever made a change gets their Stage before the others' are made; a screen isn't sent the live Stage it already has; the page that made a change and got the Stage in its answer doesn't read it again. Dice added to the tray show at once, ahead of the server, and reach it together: one request for the dice added in a row, once a second passes without another or at the next click on the tray; a member's tray clicks reach the server in order. Every answer says what it cost (`Server-Timing`: its time, the database's part), every push logs the same. A die's textures for a new colour are built in a few tens of milliseconds. | MVP |
| NFR-19 | **Only the shown part**: the DM's Stage comes with the content of the take and the desktop being looked at; the other takes and desktops come as a list (name, count), and their content when the DM picks one (plan 115). | MVP |
| NFR-20 | **Few reads per answer**: a Stage's answer reads the database a number of times that doesn't grow with its creatures; a row read once in a request isn't read again (plan 115). | MVP |
| NFR-21 | **Template edits are fast**: an edit parses the Saga template once and copies it cheaply, the big templates included (plan 115). | MVP |
| NFR-22 | **Pushes only when the live Stage changed**: a change to a Stage that isn't live tells the DMs' screens it changed, and makes nobody's live Stage again (plan 115). | MVP |

## Uploads (UPL)

See `implementation/02-picture-uploader.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| UPL-1 | One picture uploader for the whole app, used wherever a picture is needed. | MVP |
| UPL-2 | Upload limits per category (character, item, document, map): max size (MB) and longest side (px), set by system admins. A server setting is the hard ceiling. Defaults: the limits settled on while playing (plan 44; see `concepts/sagas-and-access.md`). | MVP |
| UPL-3 | The limits are shown before choosing a file. | MVP |
| UPL-4 | Pick by click, drag and drop, or paste. | MVP |
| UPL-5 | Crop (free or fixed ratios), rotate, mirror, before uploading. | MVP |
| UPL-6 | Light colour tools before uploading: brightness, contrast, saturation, hue, with a live preview. | MVP |
| UPL-7 | The browser resizes and compresses the picture to fit the category's limits before uploading. | MVP |
| UPL-8 | The server checks again: size, real image of an allowed format, pixel size. | MVP |
| UPL-9 | More tools (sharpen, presets, background removal...). | Later |
| UPL-10 | An **icon** category (small, round pictures of any resource: lists, pickers, maps): its size is the icon image size. | MVP |
| UPL-11 | Each category also has **how many pictures one resource holds** (a gallery, a location's map), set by system admins and checked by the server. | MVP |
| UPL-12 | Image attributes name their upload category; `many` image attributes are galleries. | MVP |
| UPL-13 | Characters: a main picture, other pictures (one click makes one the main picture) and an icon. Locations: an icon (their pictures are the map's). Items: an icon where linked, a picture when looked at in detail. | MVP |
| UPL-14 | Upload category **Token pictures** (custom map tokens; 0.3 MB, 512 px): temporary, deleted with their token. | MVP |
| UPL-15 | Upload category **Desktop pictures** (3 MB, 2560 px): temporary, deleted with their Desktop piece. | MVP |
| UPL-16 | Upload category **Saga covers** (2 MB, 1920 px, one per Saga), and a **3:1** crop ratio in the uploader. | MVP |

## User experience (UX)

UX is the top directive. See `concepts/ux.md`.

| ID | Requirement | Priority |
|----|-------------|----------|
| UX-1 | Frequent in-session actions (switch Stage, reveal, grab attention, change HP, add a relationship) take one or two actions. | MVP |
| UX-2 | Separate in-session (live) screens from prep screens for the DM. | MVP |
| UX-3 | Reversible actions have undo instead of confirmation dialogs (plan 75: the Stage's and the map editor's undo, STG-44..53, LOC-159..161). | MVP |
| UX-4 | New items are hidden from players by default; nothing is revealed by accident. | MVP |
| UX-5 | Player screens are designed for phones first and readable at a glance. | MVP |
| UX-6 | App actions are defined as named commands with parameters, so buttons, shortcuts and later voice/AI can trigger the same thing. | MVP (architecture) |
| UX-7 | Keyboard shortcuts for the DM's frequent actions. | Later |
| UX-8 | Speech recognition: the DM triggers commands by voice. | Goal |
| UX-9 | AI assistance (session summaries, lore search by meaning, prep help, suggestions). | Goal |
| UX-10 | The top bar has one tab per page (Stage, Stages, Characters, Locations, Items, Lore, Saga); a page's sections are in the **section bar** under it (UX-13). | MVP |
| UX-11 | The **Saga page** (DM) holds what's about how the Saga is set up: Members, Template (the Saga template), Display templates, Calendar; later Saga settings join it. | MVP |
| UX-12 | Moved pages keep working from old addresses (redirects). | MVP |
| UX-13 | The **section bar**: a second menu strip under the top bar, on every page of a top page with sections (Characters › Characters, Groups; Locations › Places, Fog presets; Lore › Documents, Events, Relationships; Saga › Members, Template, Display templates, Calendar, Settings, User; players: User only, so no bar). It names the page, underlines the current section (sub-pages too) and is left out when there's only one section; page headings name the section. | MVP |
| UX-14 | The **combo tray**: wherever several things are picked together (who can see, who can edit, members, groups), one button says the pick and opens a tray in sections (special cases, groups, people with a search). | MVP |
| UX-15 | **Colour theory** helpers (contrast, readable ink and complements) keep anything drawn in a member's colour readable. | MVP |
| UX-16 | **Controls show at once**: a tick box, dropdown, option row or slider shows what the user set immediately and keeps it while it is saved; a slider saves once, when it is let go; a refused change goes back to the server's value (plan 115). | MVP |
