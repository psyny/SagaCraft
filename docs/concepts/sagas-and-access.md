# Sagas, accounts and access

## One backend, many Sagas

SagaCraft has one hosted backend that holds many independent **Sagas**. A Saga is the main division
of concerns: everything game-related (members, groups, ruleset, Stages, lore, characters) belongs to
exactly one Saga, and nothing leaks between Sagas.

Everyone logs in with their own **account** and device. An account belongs to the whole server (plan 42): one login
(not case sensitive) and a password, for one person, who is in any number of Sagas with a role, a **display name**,
a colour and dice options in each (an account has no name of its own):

- The **DM** runs the Saga from a laptop (and maybe a TV/second screen at the table).
- **Players** and **viewers** join from phones, tablets or laptops.

Remote play through Stages is possible, but the main use is at the table.

## The home page

Signing in lands on the home page (plan 119), unless the account has one Saga and no tool of its own (one not every account has): then it goes
straight into that Saga. Coming back to the home page (the SagaCraft name at a Saga's top left) always shows it. The page is sections of wide cards, two to a row:

- **Tools**, first: what an account does outside any Saga (someone in no Saga may have some). Each is a card with a
  square icon, a name and a line about what it's for, and each says who gets it: **System administration** is a
  tool, the system admins'; the **Spellbook** is every account's.
- **Your sagas**: a card per Saga, its **cover** behind it (a picture the Saga's admins set on Saga → Settings; without
  one, colours made from the Saga's name). The card says the Saga's name, its DMs, how many players and viewers it
  has, the account's name and role there, and **Live now** while a Stage is live.

### The Spellbook tool

(Plan 122.) Every account keeps **spellbooks** here, one per character of theirs, outside any Saga: the spells it
knows and prepares by class and book, its sheet and slots, casting with each spell's sigil, and the spellbook's own
options. A spellbook opens filling the window and is saved to the account as it changes. Making the first one asks
the account to declare it owns the books whose spells it uses. Spellbooks are the account's alone: nobody else
reads them, and the server keeps what a spellbook holds without reading it.

## Two levels of administration

```
System (the backend instance)
├── System admins          manage the instance, with granted permissions
└── Saga (many)
    ├── Saga admins (DMs)  manage the Saga
    ├── Players
    ├── Viewers
    ├── Member groups      default: admins, players, viewers + custom groups
    └── Characters         by type and in (character) groups: see characters.md
```

### System level

- A **root system admin** is created when the instance is set up (bootstrap: command or env settings).
- System admins can create other **system admins** and choose their **permissions**. First permission list
  (to refine):

  | Permission | Allows |
  |------------|--------|
  | `system_admins.manage` | Create, edit, disable system admins and grant permissions (only permissions they hold themselves) |
  | `sagas.create` | Create a Saga |
  | `sagas.manage` | Edit, archive, delete any Saga; replace its admins |
  | `saga_admins.assign` | Create a Saga admin for a Saga |
  | `users.manage` | System → **Users**: look accounts up, create, rename, turn off, set a new password, delete |
  | `rulesets.manage` | Install / remove rulesets available to the instance |
  | `system_settings.manage` | Change instance settings: upload limits per picture category, the storage cleanup's days, Clean up now |

- **Instance settings** (v1: upload limits per picture category: character, item, document, map; size in MB
  and longest side in px) are edited in System administration. `MAX_UPLOAD_MB` (server setting) caps them.
  Defaults (plan 44: the limits settled on while playing): Character pictures 4 MB, 2048 px, 8 each; Icons 1 MB,
  256 px; Item pictures 1 MB, 768 px, 4 each; Document images 3 MB, 2048 px, 100 each; Location map pictures 8 MB,
  4096 px, 100 each; Environment pictures 6 MB, 4096 px, 12 each; Token pictures 0.3 MB, 512 px; Desktop pictures
  3 MB, 2560 px, 5 each.
- System admins don't see a Saga's content (lore, Stages) just for being system admins. Whether they
  can is an open question (support vs. privacy).

- **Storage cleanup** (plan 95): deleting in SagaCraft is immediate, so what lingers in the database is the **undo
  history** (each step keeps the rows it changed or deleted, so undo can bring them back) and **unused pictures** (a
  replaced portrait, a deleted character's pictures, an upload never saved). Each is kept for its own number of days,
  set by system admins (defaults: undo history 30 days, unused pictures 14). A cleanup runs by itself once a day
  (`CLEANUP_AUTOMATIC`) and from System → Storage (**Clean up now**, after naming what goes): it deletes the steps
  older than their days (a step in Redo counts from when it was undone), marks the pictures nothing uses (no saved
  data names them: a `file_id` key anywhere, or an EFX picture setting), unmarks those used again, and deletes those
  unused for their days, with their smaller copies. Token and Desktop pictures still go at once with their piece
  (UPL-14, UPL-15). Postgres reuses the freed space; the database's file doesn't shrink.
- **System administration** (plan 43) is in tabs: **Sagas**, **Users**, **System admins**, **Upload limits**,
  **Storage** (plan 95: the database's size, pictures and undo history kept, unused and due; the cleanup's days, its
  last run, Clean up now).
- **Sagas**: 5 at a time, found by name, All / Active / Inactive, ordered by **last login** (the latest a member
  opened it; default), name, newest or oldest; ＋ New saga (a window). A Saga opens **its page**: numbers, never content
  (DMs, players, viewers and each one's last login; player characters, NPCs, items, documents, events, locations, maps,
  relationships, Stages; files per upload category and their size), **Turn off / Turn on** (`sagas.manage`: off, its
  members can't open it, it leaves their Sagas list and its live link stops; system admins still see it), **Add a DM**
  (`saga_admins.assign`: an existing account or a new one) and **Delete** (`sagas.manage`: everything in it, for good;
  its name typed to confirm; its members' accounts stay).
- **System → Users** (plan 42, `users.manage`): every account, found by login, with its Sagas (role and display name
  in each). A system admin creates an account (in no Saga yet), renames its login, turns it off (it's signed out
  everywhere and can't sign in; its Sagas keep it) or on, sets a new password, makes it a **system admin** and picks
  its permissions or removes that (with `system_admins.manage`: only permissions they hold; there's no separate form
  for new system admins: any account becomes one), or deletes it (it leaves every Saga;
  what it made stays without its name). Never the root admin's (only the root changes its login or password), never
  your own, nor a Saga's only DM (make someone else DM there first).

### Saga level

- A system admin creates a Saga and its first **Saga admin** (DM), the same two ways as a DM adds someone: an
  **existing account** (looked up by login) or a **new account** (login and password), with the DM's display name in
  the Saga.
- The Saga admin adds people on Saga → Members, **Add someone**, two ways: an **existing account** (looked up by
  login: two letters or more; those already in the Saga aren't offered), or a **new account** made for this Saga (a
  login and password they'll sign in with). Each gets a role and a display name in this Saga (their login until
  set).

| Role | Can |
|------|-----|
| **Admin (DM)** | Everything in the Saga: members, groups, Stages, lore, visibility, characters, ruleset. A Saga can have several admins (co-DMs). |
| **Player** | See the live Stage and what was shared with them; edit their own character(s); later, private notes. |
| **Viewer** | See the live Stage and whatever players see (plus what's shared with them by name). No character, never edits. |

## Your account (Saga → User)

Everyone has the Saga page's **User** section (for players and viewers it's the Saga page's only one): their
account's **password** (with the current one), and in this Saga their **display name** (each Saga's: plan 42),
**colour** (their characters' token borders, pings, dice; picked under the Saga's player colours, below) and **dice style**
(ten, from Minimalist to Nature, with a live 3D preview in their colour: see `stages.md`, "Dice roller").
Their **tactical map options** (plan 65; their screen only, off by default): smooth edges (anti-aliasing) and
contact shadows on the 3D map (`locations.md`, "Tactical map").
**Sign out** is there too, under the account ("Signed in as …"): a member of one Saga (not a system admin) never sees
the Sagas list, which sends them straight into their Saga.

## Player colours (Saga → Members)

The DM decides how members get their colour (plan 108), in the **Player colours** card:

- **Swatches** (the default): players pick one of the Saga's swatches on Saga → User. It starts with ten (red,
  orange, yellow, lime, green, teal, blue, violet, pink, brown); the DM adds and removes them (1 to 100), or
  replaces them all with **Create a palette** (plan 142: a count of hues spread round the colour wheel, in layers
  of saturation (paler) and of brightness (darker), never both at once, every other layer sitting between the
  hues to tell them further apart; shown before
  it is kept; players' colours reset to the new swatches unless the DM unticks it), and decides
  whether **players may share a colour** (off: one player per swatch; a taken one shows whose and can't be picked).
  **Black and white are the DMs'** and never swatches: a DM picks one of the two, or any colour they like, whatever the mode (on maps, white is also a token of
  several players and black one of nobody). Viewers pick any swatch and hold none.
- **Custom**: everyone picks any colour; nothing is checked.

In swatches, a new DM starts white and a new player on the first free swatch (all taken: the one the fewest have);
a role change gives a colour the new role can pick. Nobody's colour changes otherwise: a member on a removed
swatch, or on a colour picked in custom, keeps it until they pick another, and the card shows them as "custom
colour". The server checks every pick. These settings are the Saga's and don't go in a Saga template file.

## Member groups

> Two kinds of groups exist. **Member groups** (this section) are sets of Saga *members*, used for
> visibility. **Groups** in the UI (Characters → Groups) are sets of *characters* (the party, an encounter): see
> `characters.md`. In code, member groups are `Group`; character groups are `CharacterGroup`.

- Member groups are sets of Saga members, used in visibility and permission settings.
- Every Saga has three **default groups**: `admins`, `players`, `viewers`. Every member is
  automatically in the default group of their role. Default groups can't be deleted and their
  membership follows the role.
- Saga admins create **custom groups** (e.g. "Party A", "The Thieves' Guild", "Elves") with any members.
  A member can be in many groups.
- Groups belong to one Saga.
- Each group also holds its own **relationships** and **relationship types**: what that group knows.
  Players add, edit and remove them in their own groups.

## Visibility

Every shareable thing in a Saga (resource, Set, Actor, later Stage-level items) has a visibility,
expressed as a list of **groups and/or individual members** that can see it.

- Default: `admins` only (hidden from everyone else).
- "All players" = the `players` group. **Viewers see what players see** (and never edit anything), so "all viewers"
  is no choice: a viewer counts as being in the `players` group for seeing (resources, relationships, fog, ruleset
  rules).
- **Owner** (resources and folders): the resource's owners (a character's Players in control; other resources'
  Owner field) see it.
- A **folder** can decide who sees what's in it, overriding its resources' own choice (see `rulesets.md`, "Folders").
- Who can see (and who can edit) is picked in the **combo tray** (`ux.md`).
- Admins always see everything in their Saga.
- Filtering happens on the server: a client never receives hidden data, including file URLs.
- Revealing is an admin action (one click from anywhere the item appears).
- Inside a resource, each attribute also has its own visibility (defaults from the ruleset, see
  `rulesets.md`), so a player can know an NPC's name but not their HP.
- **Relationships are the exception**: each relationship belongs to one group, and its group *is* its
  visibility. Members see the relationships of the groups they are in (see `relationships.md`).
- Later: reveal history.

## Saga content

- its **Ruleset** (one per Saga),
- **Stages** (see `stages.md`),
- its **resources**, the Saga's lore: Documents (text, images, PDFs; files in object storage),
  Characters (PCs, NPCs), Locations (nested into a world map, each with its map: see `locations.md`) and
  Items, all shaped by the ruleset and linked to each other (see `rulesets.md`).

Members browse and search the resources visible to them. Visibility works at three levels: the whole
resource, each attribute inside it (defaults from the ruleset), and inside a location's map, the fog of war
per member group and each path's own visibility. The DM **tags** resources (free words, e.g. "dungeon",
"capital"); whoever sees a resource sees its tags.
