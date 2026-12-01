# 89 - The sheet on a click, a clearer value editor, relationships in one line

Status: Done (2026-11-30)
Requirements: STG-62, STG-63, STG-64, REL-18
Depends on: 58 (the sheet from the Stage), 76 (card menus), 13 (relationships)

From the draft `docs/drafts/next_steps.md` ("General UI/UX", "Relationship display"; the user's standing draft).

## Goal

- A click on a card (Actors Scene) or a character's token (map Sets) opens its **character sheet** at once, for the
  DM too. The card's or token's menu moves to a **right click**, or a **two-finger tap** on touch screens. The sheet
  modal's header gets cleaner.
- The **value editor** (a card's or sheet's number) shows the value itself, big and editable: − and + change it
  directly, typing replaces it (or "+3", "-7"), OK applies.
- A resource's **relationships** read as one line each: `[icon] From — relationship → [icon] To`, with edit and delete
  on the right of the same line. From a sheet, the relationships window is as wide as in the editor.

## UX

- **The DM in Play**:
  - a card: click → its sheet; right click (two-finger tap) → its menu (sheet, conditions, actions, the scene's
    commands); a drag still moves it;
  - a map token, with Select: click a character's token → its sheet; right click (two-finger tap) → its menu;
  - other tokens (items, custom ones), which have no sheet: a click still opens their menu.
- **Build**: unchanged (a click selects).
- **Players**: unchanged (a click opens the sheet).
- **The value editor**: the number in the middle is the value it will have (big, typed into directly). − and + on its
  sides change it (big steps on the outside); under it, "was 12 · −3"; OK and Enter apply, Esc closes.
- **The sheet modal**: the title row holds the character's name; one row of compact buttons (icons with labels on wide
  screens): Relationships, Actions, Conditions (DM), Edit; the Immersive / Informative switch is a small toggle.

## Design

- `stage/sets/actorsScene/ActorsSceneView.tsx`: in Play a still click opens the sheet. `onContextMenu` and a second
  finger down on the card open the menu (the drag is dropped).
- `maps/MapTokens.tsx`: an `onMenu` (right click, a second finger), passed through MapOverlay.
- `stage/sets/maps/MapSetView.tsx`: with Select, a click on a character's token opens the sheet, any other token's
  click and every token's `onMenu` open the menu. The tactical view (3D) gets the same click rule.
- `ValueEditor.tsx`: rewritten around the pending value (an input showing it); the same props.
- `saga/lore/RelationshipsPanel.tsx`: one line per relationship (both ends, their icons, the arrow of its direction,
  dates and note under it, small); `RelationshipsButton` opens a wide window.
- `saga/sheet/CharacterSheet.tsx`: the header's controls tidied up.

## Steps

- [x] Cards and tokens: click → sheet, right click / two fingers → menu; tests.
- [x] The value editor; tests.
- [x] Relationship rows, the wide window; tests.
- [x] The sheet modal's header.
- [x] The full suites, the app check, docs.

## Tests

- Cards: a click in Play opens the sheet; a right click opens the menu; Build still selects.
- Tokens: `onMenu` on a right click; a character's token click → the sheet, an item's → the menu.
- The value editor: ± change the shown value, typing a number or "+3" replaces it, Enter and OK commit, nothing changed
  commits the current value.
- Relationship rows: both ends with their names and the arrow; edit and delete only when editable.

## What was built

- `stage/sets/actorsScene/ActorsSceneView.tsx`:
  - in Play a still click opens the sheet (without a Saga, the menu as before);
  - `onContextMenu` and a second finger on the card open the menu (the drag is dropped);
  - drags follow their own pointer.
- `maps/MapTokens.tsx`: `onMenu` (a right click; a second finger), passed by `MapOverlay`. `maps/tactical/TacticalView.tsx`:
  `onMenu` on a right click.
- `stage/sets/maps/MapSetView.tsx`: with Select, `clickToken` opens a character token's sheet (any other token: the
  menu), and `onMenu` opens the menu (with Move too, in 2D and 3D).
- `stage/sets/actorsScene/ValueEditor.tsx`:
  - the value it will have, in a big field: typed into ("15", "+3", "-7"); a wrong entry is marked;
  - − and + around it (big steps outside), arrow keys too;
  - "Was … · change" or "Now …"; OK, Enter.
- `saga/lore/RelationshipsPanel.tsx`:
  - `RelationshipEnd` (icon, name, link);
  - one line per relationship (ends, label, → or ↔, who knows it, creator, Reveal, ✎, ✕), dates and note under it;
  - system relationships marked "its document's";
  - `RelationshipsButton` opens a wide window (`compact`: its icon alone).
- `saga/sheet/CharacterSheet.tsx`: the header's controls in one row (`sheet-tools`: the mode, then icon buttons:
  Relationships, Actions, Conditions, Edit). The name isn't repeated when the immersive sheet shows it.
- `test/setup.ts`: a PointerEvent for jsdom (which pointer, what kind) and pointer capture.

## Checked

- Tests:
  - cards: a click opens the sheet in Play, a right click and a two-finger tap open the menu, Build selects;
  - tokens: a right click and a second finger open the menu, a click stays a pick;
  - the value editor through the scene and the sheet (−/+ by their names, the value shown, typed changes);
  - relationship rows: both ends, the arrow, links, edit and delete only when editable.
  - The whole suite (418), tsc and the build pass.
- In the app (Saga 4, its "Table view" made live for the check, then Journey again):
  - a click on Thorin's card opened his sheet, with the one-row header;
  - a right click opened the card's menu;
  - a value click opened the new editor (HP: −5 − 10 + +5, "Now 10", OK);
  - Aldric's relationships in one line each, Reveal to… compact, the system ones marked.

## Changes from the draft

- **Tokens without a sheet** (items, custom tokens) keep their menu on a click: there's no sheet to open.
- **The 3D (tactical) view**: a click on a character's token opens the sheet, a right click opens the menu. It has
  no two-finger tap (its two fingers turn the board).
- **The sheet window's review**: the controls became one row of icon buttons (named in tooltips) after the mode
  switch, and the window doesn't repeat the name the immersive sheet shows. The sheet's own layout stays the display
  templates'.
- **Relationship rows** show both ends (the resource's own too, not a link), with the arrow of the type's direction.

## Not checked

- A real touch screen: the two-finger tap (by the tests only), and how far fingers may move.
- Firefox and Safari's context menu on cards and tokens (prevented, then our menu).

## Follow-up (2026-12-01)

The user's notes after using it:

- **The value editor on negative values**: − on a value already below zero added amounts that made no sense. The
  field's text was always read as typed, so a value shown as "-3" read as "3 less than now" (and stepping below
  zero did the same). Now the field reads its text two ways (`ValueEditor.tsx`):
  - as the **value itself** while it shows the value: as it opened, after − / +, or edited in place;
  - as **typed over** once the whole text was selected (it opens selected) or the field was empty: "-7" is then a
    change from now.
  - "=-7" sets a negative value whatever the field shows (`parseValueInput`; with `changes` false a sign is the
    number's own). A sign alone isn't marked wrong.
  - The field's `autoFocus` never took (the popover is hidden while it's placed): with a mouse it's focused once
    the popover shows; on touch screens it waits for a tap.
- **The sheet window**:
  - ✎ Edit next to the close opens the character's editor (the full-screen one, over the sheet; back on the sheet,
    reloaded, when it closes; the sheet closes if the character is deleted);
  - it shows for the DM and for players who may edit something of the character;
  - a page with its own editor (Characters) still opens that one;
  - a 📜 Documents icon (the character's documents, as in its editor's tab) next to Relationships.
- Checked:
  - tests: stepping from a negative value and across zero, typed over vs edited in place, "="; Edit next to the
    close opening the editor, for whom; Documents; the whole frontend suite, tsc and the build;
  - in the app (Saga 4, "Table view" made live for the check, then Journey again):
    - the value editor stepped 10 → −10 → −11 → −10;
    - "-3" typed over read as "Was 10 · −3";
    - the field was ready to type into;
    - Thorin's sheet window showed ✎ Edit beside ✕, which opened his editor;
    - the Documents window.
- Not checked: a real touch screen; a player's Edit in the app (tests only).
