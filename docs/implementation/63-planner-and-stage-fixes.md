# 63 - Planner and Stage fixes

Status: Done
Requirements: LOC-115..LOC-119, STG-40..STG-43, CHR-30, SET-114, SET-115 (STG-35, TPL-24 changed)
Depends on: 62-movement-and-alliances

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted).

## What was fixed and built

1. **Squeezing charged nothing through walled channels** (LOC-115): a big token's footprint only squeezed for blocked
   tiles; walls were checked only where the token crossed them, so a channel walled in on both sides (a wall line
   running through the token) let it through at full size, free. Now a footprint must have no wall between two of its
   own tiles, and every one of its tiles crosses walls the way its own tile goes (on hex grids too, by the same cube
   step: they were checked on the token's own tile only). The first size that fits is taken (the whole token, else
   narrower ones by the squeezing rule), and a squeezed step pays the squeezing cost. Both evaluators
   (`domain/movement.py`, `maps/movement.ts`); tests for a walled channel, a door and a hex token.
2. **The planner, and tools in the Set bar** (STG-40): the Map's Plan stayed on (its route shown, map clicks taken)
   when another map tool was picked, another Selection mode, or the Map's menu closed. Sets now get `menuOpen` (their
   menu open in the Set bar; undefined without a Set bar): when it turns false the view goes back to its first tool.
   The Map: back to Select, a planned move ended (and its shared route dropped); Panels: back to Select, a line being
   drawn dropped. Another map tool or Selection mode ends a planned move too. It replaces plan 62's `SET_OPENED` event.
3. **Notices behind the Set bar** (STG-41): the Map's notices (a move that can't be made, grab attention) were inside
   the Set, under the Set bar; they're now on top of the screen (a portal), as are ping notices.
4. **Move on the route's card** (LOC-116): ✓, last after ↶ and ✕, when the move can be made.
5. **Back from a player view, the Stage was smaller** (STG-42): the Stage measured its box (and listened to the wheel)
   once, on the element it first drew; the player view replaced that element, so coming back it kept a stale size.
   The player view now sits outside the Stage (`StageCanvas` picks one or the other), so coming back draws the Stage
   afresh.
6. **The player view does things** (STG-43): it was inert. The player's controls now work as if the DM were that
   player (pan and zoom, the player's Set bar, Move with what the player knows, Ping). What they do is done as the DM.
7. **A group's Active** (CHR-30): on its card, a row with **Active**, **Edit** and **Actions** under **Add creatures**
   (with Delete).
8. **The planner's terrain** (LOC-117), for a role-playing table: blocked tiles grey and walled in; costs written at
   60% of their size, tinted 2× yellow, 3× orange, 4×+ red (the Movement tool's too); heights: a dotted wall where the
   change is more than the planned token's size walks (none picked: the default size's), a ramp where it can walk it
   (a trapezoid across the edge, half the edge long on the higher tile, a quarter on the lower, a gradient dark to
   light toward the higher side). `maps/movement.planTerrain` (pure, tested), drawn by the overlay while planning.
9. **The walking step is each size's** (LOC-118): the Sizes table's "Walks up or down" (Tiny 2.5, Small and Medium 5,
   Large 10, Huge 15, Gargantuan 20); the Height section's single field is gone; an older template's value becomes
   every size's. Tokens carry their size's (`walk`); both evaluators use it.
10. **A token's elevation mark** (LOC-119): ⇡ and the height, small, inside its bottom.
11. **The dice tray** (SET-114, SET-115): at the end of your waiting dice, **Roll** and **Call off** (a new act,
   `tray.clear`: your waiting dice out, your rolls stay); the DM sees a picked number over its die. The scene projects
   the row's end and the dice to the screen (`DiceScene`'s `trayActions`, `forcedLabels`).

## Checked in the running app (Test Saga; nothing of it changed in the end)

- The planner's notice ("No way there…") shows over the Set bar; the route card has ↶ ✕ ✓.
- Planning, then picking Fog and going back to Selection: no route left, Select on. Planning, then closing the Map's
  menu: the route gone; a click on the map then adds nothing.
- The DM's map 1438 × 783 before a player view, in it, and after coming back. In Beta's view the map zooms (one wheel
  step from fit: 1.43×, as the DM's).
- Groups: the new row; Active toggled on a card (and back).
- The planner's terrain on the live map: 17 blocked tiles grey and walled in, 3× tiles orange with a small "3×", a
  staircase of heights as dotted walls (steps of 10 for a step of 5), walkable steps as ramps.
- The template's Sizes table with "Walks up or down" (Test Saga's older single 5 now every size's).
- The dice tray: two d20s waiting with Roll and ✕ at the end, the DM's 17 over one; ✕ took them back (the tray
  empty again). A goblin raised 10 showed ⇡10 (put back on the ground after).

Not checked by eye: squeezing through walls in the app (the tests cover both evaluators); making a move from a player
view (not to move the Saga's tokens); Panels going back to Select; Roll from the dice's own button (the same act as
the tray's).

## Changes from the draft

- **The player view acts as the DM**: the server has no way to act as another member, so moves, pings and rolls from
  it are the DM's, and a sheet opens as the DM sees it.
- **Tools off when the menu closes** is the Set contract's (`menuOpen`), applied to the two Set types with tools (the
  Map, Panels).
- Near the screen's edge the route's card can be cut (it's centred on the route's end): not changed.
