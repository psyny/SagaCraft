# Glossary

Use these terms in code, UI and docs.

| Term | Meaning |
|------|---------|
| **Account** | One person on the server: a login (not case sensitive) and a password, in any number of Sagas (each a membership with its role, display name, colour, dice options). Managed by system admins in System → Users. In code `User`. |
| **Active player party** | A group marked both *player party* and *active*: preselected when adding creatures to a scene. |
| **Active tab** | The Actors Scene tab the players see. The DM switches it at the table. |
| **Actor** | Something placed inside a Set: a creature on a grid, a node on a relationship graph, a pin on a map. Can link to a Saga resource. |
| **Actors Scene** | The main Set type for showing characters: cards in tabs; the scene has one cast (its creatures), each tab its own shown/hidden cards, layout, order and turns. Replaces the first version's Creature panel. Key `actors_scene`. |
| **Ad-hoc condition** | A condition put on by its name only, with no template definition ("Covered in honey"); its tray can add it to the template. |
| **Alliance** | Between two character groups (plan 62): allies or enemies; none set is neutral. Only direct ones count; for movement neutral counts as allied. A token's side is its character's groups. |
| **Allowance** | How far a token can move in a planned move (plan 62): its movement mode's speed (else walking's), in the map's units. Only a warning: routes past it are marked, not refused. |
| **Anchor** (Set) | In the interface layout, where a Set holds on to the screen: top-left, top, top-right, left, centre, right, bottom-left, bottom, bottom-right. |
| **Action** | A rule of the Saga template run in one click on a character, item or group: its **costs** (values it spends or checks), **changes** (values it adds, removes or sets; were *gains*) and **triggers** (actions it runs too, "Then"). All or nothing. |
| **Action notice** | What others are told when someone runs an action (its Notify): who ran what on what, with what each may see. |
| **Action control** | The Stage's own control to run actions: what kind of thing, which one, the action, Run. The DM's in the Set bar; players' at the bottom left of their live Stage. |
| **Applied condition** | A condition on one creature (a character's own, an instance's on its card): its source, level, parameters, time left, a note, hidden. |
| **Archetype** | What a character is besides its type (a race, a class, a talent), in a category the Saga template names; it has levels and adds character variables level by level ("Warrior 4" has its level 1 to 4 variables); a variable may change at later levels. It may carry rules: text and features, requirements, bonuses, archetypes that come with it, choices (plan 100). |
| **Attribute** | A piece of data on a resource type (Name, HP, Inventory...), with an attribute type and per-group visibility and edit rules. |
| **Attribute type** | The shape of an attribute's data: a structure built from blocks (text, number, counter, resource ref, member ref, list, struct...). |
| **Auto camera** | A map Set's view going by itself to what happens (plan 67; each viewer's toggle by Ping): others' drags, planned moves, characters an action runs on; about ten tiles around. |
| **Bearer** | The creature a condition is on (its source is who put it there). |
| **Border (display template)** | A display mode's frame (plan 59): its style (Flat, Gradient, Chip, Neon; framed: Electric, HUD, Light frame, Mayan, Noble, Roses, Vines), colour (owner, group, custom) and width, on the template's **Visual** tab. |
| **Boundary** | Actors Scene layout: player characters in a cluster centred on the left, the others in one on the right, each shrinking its cards to fit; a neutral zone in the middle and a scatter (px). |
| **Float** | Actors Scene cards drifting slowly around their place (a layout's float distance and float speed; plan 114), drawn by each browser on its own. |
| **Portrait picture** | A character's picture for cards, sheets and lists; it has several and one is in use. |
| **Fill colour** | A picture's colour for its transparent parts, drawn behind it wherever a picture needs a background (cards, sheets, tokens, lists); a standee doesn't use it. A new picture starts with its average colour, a little darker. |
| **Scatter** | Actors Scene layout: cards at random places of the scene, from a seed (plan 114). In the Boundary layout, "scatter" is each card's random shift. |
| **Build view** | The DM building a Stage: Sets on the canvas, settings of the selected thing in a side panel. |
| **Calculated variable** | A variable whose value the server works out (a total over the inventory, a formula), never typed. |
| **Calendar** | The date system of a Saga: real (Gregorian) or fantasy (custom months, week days, eras). |
| **Card ratio** | 5:7, the shape of a full card. A character picture is shown either in the card ratio or as its face crop (1:1). |
| **Cast** | The creatures of an Actors Scene: the same in every tab; each tab shows or hides each of them to players. |
| **Building session** | (Plan 105.) What a token opened on a character for its players: creating it, a level-up, or a reset; closed with Done. |
| **Reset (character)** | (Plan 105.) The DM's token that clears a character down to its name, pictures and players, to be built again to a level. |
| **Character token** | (Plan 105.) What the DM gives a player so they can create a character, to a level. Not the map **Token**. Also given: a **level-up**, a **reset**, a pick in a choice. |
| **Guided / Advanced** | (Plan 105.) The editor's two views of a built character: steps one after another (players build there), or the tabs (the DM's Advanced; a player's Sheet). |
| **Art part** | (Plan 110.) A template file's optional fifth part, shown as **Pictures**: the pictures of the rules' archetypes and guidance themes, inside the file, each under a key that what shows it names. On import it's skipped or added: added pictures become the Saga's uploads. |
| **Plan** (of a theme) | (Plan 109.) The archetypes a theme takes, in order, each with a why: a ready-made build the builder can fill in. Not an implementation plan. |
| **Theme** (guidance) | (Plan 109.) A kind of character a player may want to be, in the Saga template's guidance: its tags, plan and scores. Not the map painter's theme. |
| **Build** | (Plan 100.) What a character chose: its picks by choice, its generated scores and what the DM gave by hand. The server works out its archetypes and numbers from it and says what's wrong or left to choose. |
| **Category** | Until plan 40, how a Saga organized its characters, each based on a type; merged into the character **types**. (Archetypes and upload categories are other things.) |
| **Change by level** | An archetype variable's new value from a later level of its archetype (a counter: its new max); only the levels where it changes are listed. Crossing one when a character's level changes sets it. |
| **Character** | Resource kind: PCs, NPCs, monsters. |
| **Character view** | A character in the resource view: its sheet. |
| **Composed picture** | What players get of a map: the map's pictures in one picture, made by the server for their fog (black outside the tiles they know). |
| **Choice (slot)** | (Plan 100.) What an archetype or the template's creation lets a character pick: so many archetypes, or points spent on their costs, from categories or a list. |
| **Condition** | (Plan 76.) The Saga template's condition (Poisoned, Burning, Exhaustion): its icon, rules (unique, levels, parameters), what it changes while on (modifiers), what it does on cues (effects) and when it ends. Put on creatures by the DM or an action; the app proposes, the DM confirms. |
| **Flat clouds** | (Plan 93.) The Sky effect's storybook kind of cloud: round puffs on flat bottoms in two flat tones, no gradients; for scenes of flat colours and fairy tales. |
| **Refinement** | (Plan 93.) A detail of a random environment the 8 x 8 matrix can't say (a distant storm, warm windows, a castle, no lightning...), from the allowlist (`efx_random.TAGS`): a defined change to the recipe on the same roll. A description gives them; the DM removes or adds them. |
| **Random environment** | (Plan 92.) The Saga's environment named "Random", made from the DM's picks in the 8 x 8 matrix (Setting, Place, Colours, Mood, Time of day, Weather, Magic, Energy): each pick narrows what the dice choose. Generate (or ↻) replaces it; duplicate it to keep one. |
| **Condition shape** | (Plan 91.) One of the shape library's 98 small glyphs a condition can show instead of its letter, drawn in its details colour on its background; picked in the shape picker, searched by name and tags. |
| **Value icon** | (Plan 149.) A shape of the library beside a bar, a number or discrete icons in a display template: its colour, style (flat or gradient) and side; it says what the value is where its name takes too much room. |
| **Action icon** | (Plan 149.) A shape of the library, in a colour, drawn before an action's name wherever it is listed or rolled. |
| **Conditions grid** | The DM's picker for putting a condition on a creature: the template's icons (recent first), a search, an ad-hoc one, ⋯ for its time, level, parameters, source and hidden. |
| **Controllers** | Contextual group: the members in control of a given resource (e.g. a PC's player). |
| **Counter** | Attribute block with `current`, `max` and an optional `min` (0 unless set), e.g. HP; `current` always stays between min and max. |
| **Created by (mark)** | The member and role (admin or player) that created a relationship or event. |
| **Cue** | (Plan 76.) A point in turns a condition reacts to: put on, a turn's start or end (its bearer's or its source's), a round's start or end, it ends. The turn controls fire them (Start, Next, End; never Previous). Not "trigger" (the actions an action runs next). Actions running by themselves on cues are still parked. |
| **Current-turn highlight** | The frame on the creature whose turn it is, and the "Turn" tag above the card, in the card's group color (theme blue without a group; the DM's highlight is gold). |
| **Default groups** | The default **member groups** `admins`, `players`, `viewers`: exist in every Saga; each member is in the one matching their role. |
| **Display name** | What a member is called in a Saga (each Saga's, plan 42: an account has no name of its own); their login until set. |
| **Display template** | How a kind's resources (characters) are displayed in each display mode (cards: face, full, none; the standee; the sheet; the token), for players and for the DM. Each type has a default; a Set may pick another. |
| **DM** | Dungeon Master / Game Master. In the app, the DM is a Saga member with the **admin** role. |
| **DnD Lite** | Our light take on D&D 5e (2014): the reference ruleset during development. Its built-in template is named **Simple Example**. |
| **DnD Basic** | The built-in template with modules: the D&D classes, the spell books, the Twilight Interview. |
| **Action effect** | What plays over a character when something is done, in the Simplified style of EFX - Actions: layers built by hand on EFX → Action effects and attached there to an action, an archetype category or a kind of action. |
| **Action kind** | What a template's action is like: spell-like, ability-like, common or system. It says how EFX - Actions shows the action being run. |
| **EFX - Actions** | The Set type that shows what is done on the live Stage (a spell cast, an action run), each action kind its own way. |
| **Document** | Resource kind: text pages, images, PDFs, handouts. |
| **Edge ring** | The unknown tiles touching a member's known or visible tiles: their picture is in the member's composed picture, and the immersive fog's soft edge is drawn there. |
| **Echo** | A control showing what the user just set while the server saves it (`useEcho`, plan 115). |
| **Citation** | A resource named in a document's text with @ (plan 88): written `@[Name](id)`, shown as a chip; it makes the system relationship "cited in". |
| **Bookmark** | A member's mark in a document (plan 88): a passage of a text page or a region of a picture page; seen by them, the DM, and whoever they share their bookmarks on that document with. |
| **Document viewer** | Where a document is read (plan 88): nearly full screen, a tray (Index, Bookmarks, Citations) and the page with its controls. |
| **Main subject** | What a document is about (plan 88: a character, a location, an item); the system relationship "has main subject". |
| **System relationship** | A relationship the app keeps from a document (plan 88: its main subject, its citations), read by whoever sees the document, never edited by hand. |
| **Effect (EFX)** | One item of an environment's layer: a kind from the catalog (sky, weather…) with its settings, their ranges and a variation interval. |
| **Defeated** | A creature with a counter at 0 that the template marks "at 0, the creature is defeated" (Hit Points); with none marked, its type's first counter. Shown with a skull, its turn skipped. |
| **Effective value** | A creature's value with its conditions' modifiers (shown on cards, sheets and tokens, read by turn order, movement and defeated checks); the editor keeps the base. |
| **EFX** | Environment effects: what helps immersion on Stages (environments now; sounds later). The EFX page is the DM's. |
| **EFX Set** | A Set showing the Stage's environment: far background, near background, foreground (let clicks through), and EFX Controls (the DM's switch). |
| **Element** | One item of a display template region: a value (attribute) or a system element (Name, Type, Group), with its value style and view style. |
| **Elevation** | A tile's ground height (the Movement tool) or a token's height above its ground (its menu), in the map's units (plan 62). A blocked tile's elevation is its height. |
| **Environment (EFX)** | Three layers of effects (far background, near background, foreground) built by the DM; a Stage shows one through its EFX Sets. |
| **Creation** | (Plan 100.) The Saga template's rules for making a character: the choices every one makes, how scores are generated (rolled in the app too), what a character's level is. |
| **Extras (template)** | What a Saga template file carries besides its definitions: the Saga's display templates, fog presets, EFX environments, Stages (their Sets' settings) and groups (as starting groups), added to a Saga made from the file or importing it where it has none with the same name. |
| **Era** | A named in-world period with a start and end date ("The Long War"). Colours the timeline's line. |
| **Event** | Resource kind: something that happened at one exact in-world date (maybe lasting until an end date: a period), with resources and sub-events. |
| **Evidence card** | The Actors Scene card in evidence (the turn bar's current creature), drawn in its tab's evidence card style. |
| **Fog display** | How a map Set draws the fog: flat (tile by tile), immersive (soft organic edges) or immersive animated (drifting). |
| **Fog edit view** | How the DM sees a map Set's fog while the Fog tool is picked (plan 66): no fog effect, visible tiles in colour, known grey, hidden darker grey, thick lines between states. Otherwise the DM sees the players' fog. |
| **Fog of war** | On a location's map: per member group, each tile unknown, known (greyed) or visible. A member sees the best of their groups. |
| **Fog preset** | How map Sets draw the fog of war (display, style, colours, size, intensity, motion, edge, known tiles), built by the DM on the Locations tab; a World map picks one. Every Saga starts with "White mist". |
| **Fog style** | A fog preset's look: mist, smoke, clouds, ink, parchment, void, nebula, embers, blizzard, depths; with three colours, a size and an intensity. |
| **Active** | A character in play; an inactive one stays off Actor Sets and out of groups added to Sets. |
| **Group variable** | A variable every group of characters has (the Saga template's Groups tab), e.g. a party's shared gold; each group's value is set in its editor. |
| **Modifier** | What a condition changes while on: add, multiply, at least, at most or set a number (a counter's max), from a level. |
| **Moment (conditions)** | Everything one turn-control click makes conditions do (Next: a turn's end, a round's, the next turn's start), waiting as one item of the review. Not the Lore's "moment in the story". |
| **Moved by (token)** | Who moves a map token on the live Stage besides the DM (plan 58): DM only, Players, Its players (a character's players in control, an item's owners) or Anyone (viewers too); with **When**: Always, or **On its turn** (its character has the turn in an Actors Scene on the same Stage). |
| **Movement mode** | How a token moves in a planned move (plan 62): walking, crawling, climbing, swimming, flying; the Saga template allows them and gives each its speed variable and cost. |
| **Movement rules** | The Saga template's rules for planned moves on world maps and on local maps (plan 62): diagonals, corners, difficult terrain, sizes, other creatures, squeezing, height, modes. `domain/movement.py`. |
| **Panels (Set)** | A Set of rectangles and lines the DM draws in Build to frame or divide the Stage (plan 60); live, only shown or hidden. |
| **Pause (Stage)** | The DM's ⏸ on the Set bar (plan 58): while the live Stage is paused, players and viewers can't act (dice, pings, token moves, sheet values, actions) and keep the Stage as it was when the pause began (plan 113); a badge says so. |
| **Player colour** | A member's colour in a Saga (Saga → User): their characters' token borders and frames, pings, dice. Picked from the Saga's swatches, or any colour when the DM set custom; DMs use white, black or any colour they pick. |
| **Swatch** | One of the colours a Saga's players pick theirs from (Saga → Members, Player colours): the DM's list, one player each unless sharing is on. |
| **Formula** (amount) | An action's amount worked out each run: the thing's numbers with dice ("level d20 + int"), rolled on the server. |
| **Frame** | The thin gradient border of a card or sheet, in its token colour. |
| **Review** | The DM's list of conditions' moments (the Turns toolbar's "⚑ N"): their lines to edit, tick or answer, then Confirm or Ignore. |
| **Shown (path)** | How much of a path is drawn from its start (0–100%): progress on a route; players get only that part. |
| **Ping notice** | The top-right notice of a ping (who pinged); clicking it centres the map on the tile. |
| **Fold (controls)** | Folding a Set's toolbars on the Stage away (the DM, from the Set bar); per Set and per browser. |
| **Set bar** | The DM's bar across the top of a Stage: the Stages selector, the Stage's controls (Actions, EFX), then a button per Set (its icon); the open one's menu row holds its eye, ⚙, fold and main options (a control's: the control), and its tool row (under it) the tools of what the main options picked. |
| **Source (condition)** | The creature that put a condition on (a hunter's mark's hunter): its turns count the condition's rounds; kept by name when it's gone. |
| **Step** | One entry of an undo stack (plan 75): one command that changed things, with who did what. Undo takes it back by the undo rules (numbers by their change; things added or removed; the rest only where still as left). |
| **Temporary effect** | A region that changes movement (plan 62): a cost to move into its tiles, on or off. |
| **Tool row** | The Set bar's third row: the open Set's tools for what its menu row picked (`<Toolbar id="sub">`; the Map's tools). |
| **Map weather** | One of the Saga's weathers for maps (EFX → Map weather; plan 48): world maps' or local maps' (plan 87), picked with a map's Weather tool. Two layers: **at map height** (among the map's things, up to its height: mist among the trees) and **above the map** (over everything). It lands on what is there (a **landing**: sprinkles on things, ripples on water, steam on lava, splashes on ground). |
| **At map height** | A map weather's layer drawn among the map's things (plan 87): under what stands taller than its **height** (tiles), veiling what is lower. In code `near`. |
| **Above the map** | A map weather's layer drawn over everything on the map (plan 87); light and a vignette there stay screen effects. In code `fore`. |
| **Top grid, terrain grid** | A map's two grid looks (plan 87): on top of the map, and over the painted terrain (plan 61: under scenery, walls, features). With both shown, the top one shows only where something covers the terrain. |
| **Map painter** | Painting a map on its grid (plans 47 to 51): terrain, routes (roads and rivers), boundaries, scenery, effects, features; a style for the map's kind; kept as data and drawn by each browser. |
| **Theme** (map painter) | Fantasy, Modern or Future (plan 72): what a painting tool offers; a map's own, shared by its tools. A type belongs to one or more themes. Not a style (how it's drawn). |
| **Route** | A painted map's road or river: connections between neighbouring tiles (plan 48), at a **width** (plan 56: the tray's 25% is its type's own, 100% four times it). |
| **Scenery** | The painter's scattered sprites. On world maps these include forests and settlements. Painterly Fantasy uses Scenery for low ground clutter. Density is measured in sprites per tile. |
| **Local map** | A location's overhead encounter map. Its map type sets the brush scale, character cutaways and movement rules. |
| **Painterly Fantasy** | The local map style. It uses strict overhead art, painted surfaces, and separately placed features at encounter scale. |
| **Local light** | A color and radius painted with the Effects tool. The light propagates through the grid and is blocked by structural boundaries. |
| **Effect marker** | A painted effect's tile icon in the location editor and on Stage with Select active. Switchable markers pause or resume their effect. |
| **Door** | A painted boundary the DM can open or close. Its edge admits movement and light while open. |
| **Window** | A painted boundary that admits light and blocks character movement. |
| **Boundaries** (map painter) | A painted map's layer of walls, fences, cliffs, hedges and barriers, each on an **edge** between two tiles (plans 49, 50; one per edge). Not the Actors Scene's *Boundary* layout. |
| **Slope** (map painter) | A boundary of the Cliffs: an inclined face reaching out from its edge toward its low side, seen on every side (plan 51). A cliff's face is vertical. |
| **One perspective** (map painter) | How every asset is drawn: standing things from the front and a little above, the ground tilted (lying marks foreshortened, `FORE` 0.62), routes thinner across the screen; see `docs/concepts/map-painter-art.md` (plan 51). |
| **Unblocking** | A token others move through freely (plan 62), set in its menu. |
| **Undo stack** | A Stage's Play or Build stack, or a map's (plan 75): its last steps, kept on the server, the DM's. |
| **Wall** | A blocked edge between two tiles (plan 62), drawn with the Movement tool; nothing moves across it. |
| **Waterfall** (map painter) | Where a river crosses a boundary, it falls: drawn by the river (its look and colours), the same over any boundary (plan 50). |
| **Effects** (map painter) | Environmental effects: a painted map's layer of fireflies, mist, smoke, embers, falling leaves, bubbles..., painted on tiles; particles in the scenery's depth order (plan 49). |
| **Feature** | A painted map's thing placed one by one (a tower, a windmill, birds, a table, a car...): its own size (25% to 400% of its type's), rotation, mirror, look among its type's, three colours; on its tile's centre, an edge or a corner, or anywhere on its tile (were landmarks, plan 47; a paint tool since plan 78). |
| **Brush picker** | The painter tools' window for picking a brush (plan 79): the theme and the categories on top, the brushes as cards with their picture as the map draws them. |
| **Offset** (features) | How far a feature stands from its tile's centre, across (X) and down (Y): ±100% its edges (plan 78). |
| **Snap** (features) | Where the Features tool puts and moves features: tiles' centres; centres, edges' middles and corners; or free (plan 78). |
| **One a tile** (scenery) | Scenery painted as one sprite at each painted tile's centre, a little off it: a placement mode used by the older Storybook local catalog (plan 78). |
| **Cutaway** | A local-map feature's or tree's short drawing, or a lowered wall segment, shown near a visible character. |
| **Style** (map painting) | How a painted map looks, such as Storybook or Low Poly. A folder of JSON and SVG sprites with art and shader materials for the shared paint types (plans 48 and 55). |
| **Map tools bar** | The map's tools, the same on a Map Set (menu row and tool row) and in the map editor (over the map): Selection, Fog, Links, Tokens, Paths, Regions, Labels; ☰ a kind's list, ＋ add one, then the selected one's tools. |
| **Row (dice)** | One roll on a Dice roller: its roller's results across the roll types; it stays until its roller (or the DM) clears it. |
| **Roll request** | (Plan 107.) The DM asking characters for a roll on a Dice roller: a roll type, maybe a variable whose value is added, and who (characters, character groups). Over once every prompt is rolled or called off. |
| **Roll prompt** | One character's roll in a roll request, waiting in the tray: its players in control click it to roll (the DM, for them); the DM may pick, unseen, what its dice land on. |
| **Roll as** | (Plan 120.) The character a member's roll is made as and named after: one they control, the first by default (the DM: themself, or any character). |
| **Roll over the character** | A Dice roller setting (plan 147): a character's dice land by its card in the Actors Scene. |
| **Spotlight (dice)** | How every screen marks the rolled dice, in the mode the DM picks in the tray: Disabled, Names (who rolled, by their dice), SpotRing (and a ring of light), FullSpot (and the Stage dark under them). It stays, roll after roll. |
| **Runs after** | (Plan 146.) An action's list of the actions it follows: whenever one of them runs, it runs too, on the same thing. A trigger is the other link: a line of an action that runs another. |
| **Trigger chain** | (Plan 146.) The graph of what ends up running an action and what it ends up running, in the action's window. |
| **Token** | A character on a map: its icon in a border of its player's colour, drawn by its display template's *Token* mode (border style, values on it and in hover trays). |
| **Combo tray** | The picker for "several things together" (who can see, who can edit, members, groups): a button saying the pick opens a tray in sections. `components/ComboTray.tsx`. |
| **Owner** | A resource's owners: a character's Players in control, else the DM's Owner field. "Owner" in who can see / who can edit means them. |
| **Who can edit** | A character's list of who changes what the Saga template opens to "its players" (Owner by default). In code `Resource.editors`. |
| **Timeline Set** | A Set type showing the Saga's timeline (the knowledge of the groups the DM picks). |
| **Folder** | Where the DM files documents, items and locations (one level, no sub-folders). Its who can see is Inherit (each keeps its own) or overrides its resources'. Members see a folder when it's shown to them or holds something they see. In code `ResourceFolder`. |
| **Gallery** | An image attribute with several pictures (`many`): a character's other pictures. |
| **Grab attention** | Admin action that centers members' Stage view on a chosen point/area and brings them to the Stage tab. |
| **Graph query** | A request the backend turns into a relationship graph (e.g. a set of resources + N hops). |
| **Group** | A set of **characters** that go together (sometimes a **party**): the party, an encounter's enemies. Has a name, *player party*, *active* and *favorite* flags, and creatures (instanceable ones with a count). Managed under Characters → Groups; DM only. In code `CharacterGroup`. Not to be confused with **member groups**. |
| **Group action** | An **action** on groups (a party's long rest: a ration, then each character's long rest). |
| **Group color** | Each group's color: its cards' current-turn highlight and Turn tag, and elements colored "group". |
| **Header** | The sheet's region by the picture (at most 12 elements, bigger). It stays on screen while the pages change; on paper it opens the first page. |
| **Highlight zone** | Tiles a map Set highlights: everything else darkens, the tiles get a splined border. |
| **Hover tray** | A panel that opens beside (left, right) or under a creature card (or a token) on hover, with its hover regions' elements; 5 px away, tied to the card by a line from its centre. |
| **Icon** | A resource's small round picture (lists, pickers, map tiles); an upload category of its own. |
| **Icon logic** | Where a discrete element's icons go (plan 57): **Precise** (even breakpoints around the icons: the min, the points between, the max), **Full variant** (each breakpoint between the icons moved a little, seeded per creature; the default) or **Soft variant** (the same, the breakpoint at half fixed: with 4 icons 0, 25, 50, 75, 100, 50 never moves). |
| **Initiative flow** | How a layout follows turns: **static** (cards stay, the current one is highlighted) or **rotate** (the current creature is always first / on top). |
| **Instance** | An Actor made from an instanceable character, with its own current values and a number ("Goblin 2"). Changing it doesn't change the character. |
| **Inactive (Saga)** | A Saga a system admin turned off (`sagas.is_archived`): its members can't open it and it leaves their Sagas list until it's turned on; nothing in it is lost. |
| **Instanceable** | A character parameter: when true, each time it's added to a Set an instance is created. Player characters never are. |
| **Intensity range** | The low and high intensity of an EFX effect. It follows the effect’s variation interval, like its other numeric ranges. |
| **Composition range (EFX)** | A landscape span whose endpoints describe size by depth or horizontal placement. |
| **Spread (EFX)** | The horizontal span for placing a forest or settlement. Inverse spread reserves that space. |
| **Interface layout** | A Stage layout where Sets are fixed to the screen: each anchored (a corner, an edge's middle, the centre) with a width and height in % of the screen. The other layout is the **canvas** (a world to pan and zoom). |
| **Item** | Resource kind: equipment, treasure, keys... Can sit in a Character's inventory. |
| **Item category** | Former name (until plan 39) of the item **types** (weapon, armor...). |
| **Kind** | Top-level category of resource known by the app: Document, Character, Location, Item, Event. |
| **Label** (map) | A marker on a location's map: a pin and a text, maybe shown only on click; seen by members it's shared with, on places they know. |
| **Layer** | A Set's z-order on its Stage. |
| **Link (map)** | A resource placed on a map tile, shown as a round icon; members click it to open the resource. |
| **Map (Set)** | The Set showing a location's map on a Stage: locations shown one at a time, fog, highlight, tokens, pings. Key `world_map` (the World map and Local map were merged into it). |
| **Layer (map)** | One of a map's layers (a floor, a cave below): its pictures, tokens, links, paths, regions and labels; see-through lets the layers under it show. The grid and the fog are the whole map's. |
| **No-map colour** | What shows on a map where no picture covers it (black by default). |
| **Mobile token** | A character, item, group or custom piece on a map's tile; the DM drags it; it snaps to tiles. |
| **Ping** | A member pointing at a map tile on the live Stage: it glows in their colour with their name for a few seconds. |
| **Last login** | When an account last signed in; a Saga's: the latest time one of its members opened it (System administration). |
| **Live Stage** | The single Stage currently shown to the Saga's members. |
| **Live take** | The Actors Scene take the players see (plan 96); the DM switches it from the take dropdown in Play. |
| **Desktop (Set)** | A Set where the DM lays pieces for the players (characters, items, documents, pictures), arranged Auto, Free or Focus. It holds a list of desktops (plan 113), each with its own pieces and arrangement; players see the one the DM shows. |
| **Order by group** | An Actors Scene order (plan 113): cards by their character group's name, then by the character's. |
| **Focus (Desktop)** | The Desktop layout with one piece big in the middle and the others in a row at the bottom; ‹ › go through them. |
| **Piece** | Something on a Desktop: a character, an item, a document or a picture (an actor of the Desktop). |
| **Dice roller** | A Set with roll types, a shared tray and 3D dice rolls. |
| **Roll type** | A named roll: dice (count × sides), how they're read (sum, highest, lowest, sum above/below X) and a modifier. |
| **Dice style** | How a member's dice look (Minimalist, Ember, Brushed metal…), always in their colour. A continuous one shows one material over faces, edges and corners. |
| **Live link** | A secret web address (`/live/<token>`) showing the live Stage as a viewer, with no sign-in; the DM turns it on, off or makes a new one (Saga → Settings). |
| **Location** | Resource kind: places, each with a map (pictures, grid, fog, links, paths). Locations contain other Locations (part of), building the world map. See `concepts/locations.md`. |
| **Location map** | Locations → Location map: the places as a graph: links on their maps, "part of", places of the same place in one coloured region. |
| **Lore** | The Saga's resources as a whole: what the DM keeps and reveals. |
| **Lore** (tab) | Documents, Events (the timeline) and Relationships (the graph). |
| **Map** | A location's map: its pictures, grid, fog, links and paths. Not a ruleset attribute. |
| **Member** | An account in a Saga, with one role (admin, player or viewer), a display name, a colour and dice options there. In code `SagaMember`. |
| **Member group** | A set of Saga members, used as a target of visibility (and later permission) settings. Default (`admins`, `players`, `viewers`) or custom. In code `Group`. |
| **Minimap (timeline)** | The strip under the timeline: the whole timeline, lightly drawn, with the part in view marked; click or drag it to move. |
| **Moment in the story** | A date the Lore views share: the timeline dims what comes after, the relationship graph keeps what was true then. |
| **Neutral zone** | Boundary layout: the middle of the scene (a % of its width) where no cards go. |
| **Order tray** | The Actors Scene tray to edit a tab's order: cards in order with move up/down and the sort value (initiative) editable in place. |
| **Origin** | A grid's top left corner: tiles are counted (column, row) from it, so things stay on their tiles when the grid changes. |
| **Block (sheet)** | Values of the sheet's page body drawn together: what is between a **Block start** and a **Block end**, as a stat block (one value big, the others small under it), a table or a box. |
| **Page (document)** | One page of a document: a text (title and text) or a picture. |
| **Page body** | The sheet's main region: a list of elements, in pages. A page break starts a page; what doesn't fit a page moves to the next. |
| **Page break** | A special element of the sheet's page body: what follows starts a new page. |
| **Part of** | A location's parent location (the ruleset's parent attribute). Its children are its places inside, or sub-locations. |
| **Party** | Another word for a group, usually the players' (see **player party**). A character's party (for actions): the active player party it's in, else its first player party, else its first group. |
| **Path** | Tiles in order on a map (a journey, a trail), drawn as a line (poly or spline) with a body, head and tail; with its own visibility. |
| **PC / NPC** | DnD Lite Character types: player character / non-player character. |
| **Period (event)** | An event with an end date: a bar on the timeline, from its date to its end. |
| **Permission** | A named right granted to a system admin (e.g. `sagas.create`). Later also per group inside a Saga. |
| **Play view** | The DM using a Stage at the table: what players see, plus popups to act (change values, arrange, highlight). |
| **Player** | Saga role: plays a character and sees what was shared with them. |
| **Player party** | A group flag: this group is the players' party. The default group "Player Party" is one. |
| **Player view / DM view** | The two views of a display template, with the same options: what players see and what the DM sees (each region's elements and their styles). |
| **Put away (Set)** | A Set the DM hid with the eye on its toolbar: drawn for no one (players aren't sent it) until the DM brings it back. |
| **Reference** | A structural link defined by the ruleset as an attribute (inventory, parent location, players in control). |
| **Region** (display template) | A place in a display mode that holds a list of elements: cards' top, bottom and hover trays; the standee's bottom and hover; the sheet's header and page body; the token's. |
| **Region** (map) | A named group of tiles on a location's map (a kingdom, a forest), shown filled, outlined or both; with its own visibility. |
| **Relationship** | A user-created, typed link between two resources ("A killed B"). Belongs to one group (its visibility), has a creator mark and start/end dates (or "always"). Not part of the ruleset. |
| **Relationship graph** (Set) | A Set showing a graph query of the groups the DM picks, with a layout the DM places. |
| **Relationship type** | Label and direction of a relationship (directed with optional inverse label, or undirected). Predefined list + each group's own types. |
| **Resource** | Anything in a Saga described by the ruleset: a Document, Character, Location, Item or Event. (Not a counter: HP is an attribute.) |
| **Resource picker** | The modal to pick resources: kinds offered, favorites on top, search by name or tag. |
| **Resource type / subtype** | A ruleset-defined type under a kind (Character → PC, NPC). Subtypes inherit their parent's attributes. |
| **Resource view** | Any resource in a modal, as the member may see it (character view, location map, pictures and values). |
| **Reveal** (relationship) | The DM copies a relationship into a member group: what that group now knows. |
| **Root system admin** | The first system admin, created at instance setup. |
| **Ruleset** | Data definition of a game system: resource types and subtypes, their attributes, visibility/edit rules and relationships. |
| **Saga** | The main division of the system: one game world/campaign with its own members, groups, ruleset, Stages and resources. Nothing is shared between Sagas. |
| **Saga admin** | Saga role (the DM): full control of the Saga. A Saga can have several. |
| **Saga cover** | (Plan 119.) A Saga's picture, set by its admins on Saga → Settings: the background of its card on the home page. |
| **Saga date** | A date in the Saga's calendar; the Saga also keeps a current in-world date. |
| **Saga page** | The DM's page for how the Saga is set up: Members, Template (the Saga template), Display templates, Calendar. |
| **Module** | A part of a Saga template the Saga keeps on or off (Template › Modules): classes, a book's spells, Twilight Interview. What isn't of a module is the template's core. |
| **Pack** | A big list of archetypes the app keeps once and templates read (the D&D spells), instead of every Saga holding a copy. |
| **Spellbook** | One of an account's spellbooks in the home page's Spellbook tool: a character's spells, slots and sigils, outside any Saga. |
| **Sigil** | A spell's drawing, made from the spell's own traits; the Set type EFX - Actions draws it when the spell is cast. |
| **Sigil frame** | The school's figure a sigil is drawn on, with the places of its symbols; one per spell level, richer as the level rises. Levels 0 to 2 are drawn, 3 to 9 made from the level 2 drawing (plan 125). |
| **Sigil vector** | What a spell's sigil is drawn from: how much of each essence it is made of, what intents it is for, its reach and its flow. **Authored** by an AI reading the spell (plan 123); **estimated** from the authored ones for a spell nobody authored. |
| **Use (an ability)** | A character using an archetype it has from its sheet (casting a spell), freely or through an action that pays for it; the live Stage shows it. |
| **Saga template** | What a Saga is built on: variables per kind and type (character types: player characters, instanceable), display templates, starting groups, Actors Scene tabs, turn order, fog presets; in files also EFX environments and Stages. Each Saga owns its copy, made when the Saga is (Saga page → Template); exported and imported as a JSON file, which carries what the Saga set up but never its content. |
| **Section bar** | The second menu strip under the top bar: a page's sections (Lore › Documents, Events, Relationships), the current one underlined. |
| **Set** | A component placed on a Stage (image, map, battle grid, relationship graph...), with position, size, layer and visibility. |
| **Set type** | A kind of Set, implemented as a module following the shared Set contract. |
| **Sheet** | The character view: the modal that opens when you click a character (a Stage card, a map icon), laid out by the display template's Sheet mode. Two presentations of the same template: on screen (the header stays, the pages change) and on paper (Print / Save as PDF). |
| **Sheet look** | How a template draws its sheet (its Visual tab): header, columns, value layout, titles, lists, paper. |
| **Smaller copy** | A picture made smaller (WebP, 96 to 1536 px wide) for where it shows small (cards, lists, tokens): asked for with `?w=`, made once and kept. In code `FileVariant`. |
| **Stage** | A canvas of Sets that a Saga admin prepares and can make live. |
| **Standee** | A character's standee in use (one of its standee pictures, or one of the app's two silhouettes), standing on an Actors Scene's bottom as a cutout, sized by the character's height (the Standee layout); also the display mode for the values under it. |
| **Token order** | The order a character's token and round icon look for a picture in: its portrait, its standee, its icon by default; the first it has is used. |
| **Stage control** | A control a Stage offers without a Set: Stages (make any Stage live, the DM's), EFX (the environment and its layers, the DM's) and Actions (the Action control); each on or off in Build's Stage panel. |
| **Stage tab** | The tab that always shows the live Stage to players and viewers. |
| **Starting content** | What a Saga made from a template starts with: groups, Actors Scene tabs, turn order, dice rolls (and, from a file or a built-in template, display templates, fog presets, EFX environments and Stages: the template's **extras**). |
| **Sub-event** | A part of an event (one level): a resource sub-event (Location X: discovered) or a relationship sub-event (A killed B). |
| **Sub-event list** | What can happen to a resource of a type in an event (a Location: discovered, conquered); in the Saga template, suggested when adding a sub-event. |
| **Sub-event type** | Something that can happen to a resource type (Location: discovered). Predefined, editable by Saga admins. |
| **Storage cleanup** | Deletes what lingers in the database after its days (plan 95, System → Storage): the undo history and unused pictures. Once a day by itself, or Clean up now. |
| **Sub-location** | A location that is part of another. |
| **System admin** | Manages the backend instance (Sagas, Saga admins, other system admins) through granted permissions. |
| **Tactical map** | A map Set's map in 3D (plan 65; the DM's toggle, for everyone; plan 66: players' own too): a block per tile at its elevation (times the map's height scale), coloured by what moving in costs (plan 67), tokens as pieces, the same planner, drags and highlight. Its look (Board, Radar) is each map's; isometric or perspective is each viewer's. |
| **Take** | One staging of an Actors Scene (plan 96): its own creatures, where each is shown, the order, turns, highlight and notes; the tabs and their layouts are the scene's, unless the take keeps its own layout (its type and all its settings) or its own order for a tab. The DM prepares several and switches the players between them. |
| **Take notes** | An Actors Scene take's notes (title and text, plan 96), the DM's only: listed by title in the scene's Notes toolbar. |
| **Tab** | A part of an Actors Scene with the take's creatures (each shown or hidden there), its own layout, order and turn. Defaults: Exploration, Dialog, Combat. |
| **Tag** | A free word the DM puts on resources ("dungeon", "capital") to find them; seen with the resource. |
| **Template color** | A display template's color, used by elements colored "template". |
| **Tile** | One cell of a map's grid (square or hex), addressed by column and row from the origin. |
| **Timeline** | Lore → Events as a horizontal line of events (circles; bars for periods), eras and ticks, with a minimap; or as a list. Its slider sets the in-world moment for other views. |
| **Today in the story** | The Saga's current in-world date (`sagas.story_date`): new events' date, marked on the timeline. |
| **Tool (home page)** | (Plan 119.) Something an account does outside any Saga, a card with an icon in the home page's Tools section; each says who gets it (System administration: system admins). |
| **Toolbar (Set)** | A group of a Set's controls (the Actors Scene's turn controls, a map's tools, its zoom, the dice tray) that the DM places: an anchor, across or down, a distance, a size, shown or hidden; on a canvas Stage inside or outside the Set, on an interface Stage on the screen. Every Set's main toolbar (its main options) is in the Set bar instead. |
| **Top margin** / **sides margin** | An Actors Scene tab's space from the scene's top (every layout) and from its edges (layouts that start from an edge) to the cards. |
| **Turn bar** | Actors Scene layout: cards in order in a bar at the top; the current creature is drawn to the centre, scaled up. |
| **Turn controls** | Start, previous, next, end (and the round) for a tab's turns; a tab option, DM only, in the scene's *Turns* toolbar. |
| **Type** | What a resource is within its kind (a character's: Player, Major NPC, Minor NPC; an item's: weapon, armor...), from the Saga template: its own variables and who sees the shared ones; a resource has exactly one. A character type also says whether its characters are **player characters** and whether new ones are **instanceable**; types drive the Characters page's sections and default display templates. |
| **Unused picture** | An upload no saved data names anymore (a replaced portrait, a deleted character's pictures, an upload never saved). A storage cleanup marks it and deletes it once unused for the days set (`files.unused_since`). |
| **Upload category** | Kind of picture (character, icon, item, document, map, efx), each with its own limits: size, pixels, and how many pictures one resource holds. |
| **Value style** | How an element's value is drawn: bar, number or discrete (counters), number, or text. Formerly "style"; "balls" are now **discrete**. |
| **Variable** | An attribute in the Template page's words: a value every resource of a kind has (shared) or a type's own (an item type's). |
| **Variable category** | (Plan 112.) A template's rule giving every member of a list one character variable, keyed `category.member` (`skill.perception`): a number, or a calculated value whose formula is written once for all. |
| **List of members** | (Plan 112.) What a variable category has one variable of, named once in the template (Skills: Perception, Stealth...); a member may have a base variable (Perception: Wisdom). |
| **Named roll** | (Plan 112.) One way a category's variables are rolled (Normal, Advantage): a roll type of the dice roller, the value added or not. Whoever rolls picks. |
| **View style** | How an element looks: bar shape (round, rounded, flat) and gradient; what a bar or a counter's number writes (its **value**: none, current / max, percentage); discrete icons (balls, hearts, diamonds, squares, stars, bars; how many, their spacing, their **icon logic**, hidden when full); color (theme, group, template, player), number color, whether its name shows. |
| **Viewer** | Saga role: sees the live Stage and whatever players see; no character, never edits. |
| **Visibility** | Who can see an item: a list of groups and/or members. Default `admins` only. Applies to whole resources and to each attribute. Enforced on the server. |
| **World action** | (Later) An action of the Saga template on the world (a day passes). |
