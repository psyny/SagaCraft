# 79 - The brush picker

Status: Done (2026-11-30)
Requirements: LOC-170, LOC-171
Depends on: 72-map-painter-themes, 78-features-paint-tool

## Goal

Every painter tool (Terrain, Routes, Boundaries, Scenery, Effects, Features) picks its brush in a window instead
of three drop-down menus: the theme and the category on top, then a scrollable tray of cards, each with a picture
of the brush as the map draws it and its name. The DM sees what a brush looks like before placing it, and no longer
has to remember names.

## Out of scope

- Searching brushes by name, favourites and recently used ones.
- Pictures in the DM's own colours (cards show each type's own colours).
- The Stage (painter tools are the map editor's only).

## UX

The DM, preparing a map in the map editor. The tool's row starts with one button: the brush's picture, its name, ▾.
A click opens **Pick a brush**:

- On top: the **theme** (Fantasy, Modern, Future: the map's, as before; changing it changes the map's) and the
  **category** (the tool's categories in that theme and map type), as buttons.
- Below: the category's brushes as cards (picture and name) in a scrollable tray; the current one marked. A click on
  a card picks it and closes the window. Esc or ✕ closes it without a change.
- Pictures appear as they're drawn (a card shows the brush's three colours meanwhile; also where WebGL is missing).

## Design

- `painter/thumbnails.ts`: one hidden canvas and painter per page draw the pictures, one at a time, newest request
  first (the open category's cards before ones scrolled past): terrain and effects as a patch of 3 × 3 tiles,
  scenery the same, a road or a river across it, a boundary along an L of edges, a feature alone (framed by its box).
  Same shaders, sprites and map kind (local art on local maps) as the map, by day (night-only effects at night).
  Kept as data URLs per style, map kind and type.
- `painter/BrushPicker.tsx`: the button and the window; `useTypePick` (`painter/tools.tsx`) uses it in place of
  its Theme, Category and Type menus. Picking, the eyedropper and the colours work as before.

## Steps

- [x] The pictures (offscreen painter, queue, cache, fallback).
- [x] The button and the window, in every painter tool.
- [x] Tests, app check (each tool, a world and a local map), docs.

## Tests

- The window: themes and categories filter the cards; a click picks and closes; the theme is the map's.
- The tools' existing tests through the window.

## What was built

- `painter/thumbnails.ts`: `sceneOf` (what each kind's picture shows; roads and boundaries framed closer, a feature
  by its box), the hidden canvas and painter (`Painter.create`, then `setData`, waiting for `complete`, `render`,
  `readPixels`, rows flipped, opaque), the queue (newest first, 16 ms between pictures so the page stays responsive),
  `brushPicture`, `useBrushPicture`. No WebGL (tests, old devices): no picture.
- `painter/BrushPicker.tsx`: the toolbar button (`Type: <name>`, the picture at 24 px) and **Pick a brush** (Modal):
  the theme (segmented), the categories (chips), the tray of cards (the picture or the three colours, the name).
- `painter/tools.tsx`: `useTypePick`'s head is the picker (its Theme, Category and Type menus are gone).
- `toolbar/MapTools.tsx`: Esc while a window or tray is open asks for each one separately (jsdom missed a selector
  list's second selector, so a test saw the tool close under the window).
- `styles.css`: the button, the window, the cards.

## Checked

- Frontend: the pictures' scenes (each kind; night-only effects at night; nothing without WebGL), the window (the
  current category and brush marked, a card picks and closes, Esc keeps the brush, the theme is the map's and
  changing it in the window changes the map's), every tool's tests through the window; the whole suite, tsc, the build.
- In the app (Saga 4, a throwaway map, deleted after): each tool's window on a world map (terrain grounds, roads,
  walls with a corner, effects with fireflies at night, buildings) and on a local map (room furnishings drawn from
  overhead, trees and rocks one a tile); the toolbar button's picture.

## Changes from the draft

- The theme stays the map's: changing it in the window changes the map's (as the old menu did), for every tool.
- Cards show each brush in its type's own colours, not the colours the DM set.
- Pictures are drawn by the painter (the real look), not hand-made icons; meanwhile, and without WebGL, a card shows
  the brush's three colours.

## Not checked

- A real GPU (this machine's headless Chrome draws in software: about a picture every half second; with a GPU they
  should come at once). Touch screens and phones (the window's size, scrolling the tray).
- WIP styles' pictures (development only).
