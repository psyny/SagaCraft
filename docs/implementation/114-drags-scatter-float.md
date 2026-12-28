# 114 - Drags that stay put, the Scatter layout, floating cards

Status: Done
Requirements: SET-138, SET-139, SET-140, STG-68
Depends on: 03-build-and-play, 97 (boundary clusters), 113-takes-layout-pause-desktops

## Goal

1. **Dragging feels the same every time.** What the DM drops stays where it was dropped, also when they drag again
   before the server answered the first drag.
2. A new Actors Scene layout, **Scatter**: the cards spread over the scene at random.
3. Cards that **float**: each drifts slowly around its place, for a sense of movement.

## Out of scope

- Players' own moves of map tokens (the planner and its route): unchanged.
- A float on the turn bar, and a float that is the same on every screen.

## UX

- **Drags**: a drop shows at once and stays. A second drag of the same thing starts from where it is on screen.
  Nothing springs back to its earlier place and out again. If the server refuses a change, the thing goes back to
  the server's place.
- **Scatter** (the scene's ⚙, with the other layouts): each card at a random place of the room inside the
  margins, none over another, the same on every screen. When the cards don't fit at the card size they all get
  smaller (down to 30 %), then overlap as little as they can. Options: space between cards, a **seed** (a number,
  default 1234) and a **Shuffle** button that picks another seed. Cards aren't reordered by drag in Scatter, and it
  has no order option.
- **Float** (every layout but the turn bar): **Float distance** (0-60 px, default 0) and **Float speed** (0-100 %,
  default 30). Either at 0: no float. Each card has its own direction, reach (half the distance to the whole of
  it) and pace. The drift is drawn by each browser on its own: nothing about it is sent, and two screens don't
  show the same drift. A card stops while the pointer is over it, while it is dragged and while its menu is open;
  none float in Build or for people who asked their system for reduced motion.

## Design

- `frontend/src/stage/held.ts`, `useHeld<T>()`: a map of what was dropped, by id, and `hold(entries, send)`. Sends
  go one after the other, in the order made; an id is let go when the answer to its last change is back (or
  failed). Views draw the held value over the server's and start drags from it.
  - Actors Scene: Free places (`tab.place`) and dragged orders (`order.set`), each tied to its take and tab.
  - Desktop: pieces' boxes; arranging by hand out of Auto holds every piece where it is on screen.
  - Stage canvas: a Set's place, size or screen share (merged, so a move then a resize keeps both).
  - Panels: a moved or resized shape.
  - Map Set: the DM's token stays on the tile it was dropped on (the `remoteDrags` entry other people's drags
    use), until the map has it there.
- Scatter: `layout.ts` `scatterRects`: a seeded generator per card (the seed and the card's id), up to 60 tries
  for a free place, the scale stepping down by 10 % when a card finds none. Tab setting `seed` (0-999999).
- Float: tab settings `float_distance`, `float_speed` (saved with the layout, players get them);
  `layout.ts` `floatOf(id, distance, speed)` gives a card's two swings; two nested wrappers in the card slot run
  one CSS animation each (x and y), with their own durations and starts.
- Backend (`set_types/actors_scene.py`): shape `scatter`; `seed`, `float_distance`, `float_speed` in the tab's
  layout settings (clamped, defaults for older tabs, part of a tab's template settings).

## Tools

None new.

## Steps

1. Backend tab settings and shape, with a test. Done.
2. Scatter and float in `layout.ts`, the menu's options, the float's wrappers and CSS, with tests. Done.
3. `useHeld` and its use in the five drags, with tests. Done.
4. Docs. Done.

## Changes from the plan

None.
