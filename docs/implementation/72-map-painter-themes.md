# 72 - Map painter themes

Status: Done
Requirements: LOC-154, LOC-155
Depends on: 71-storybook-painter
Draft: `docs/drafts/map_painter_themes.md`

## Goal

Picking what to paint goes **theme ▾, category ▾, type ▾**. The themes are **Fantasy**, **Modern** and **Future**.
What exists today is Fantasy's, much of it shared with the other two (grounds, grass, water, forests, mountains,
cliffs, mist...). Routes' "Modern" category (highway, railway, light road) belongs to Future. No new art yet.

## UX

The DM, painting a map in the editor. Every painter tool (Terrain, Routes, Boundaries, Scenery, Effects, Features)
starts its row with **Theme ▾**; its categories and types are the theme's. The theme is the map's (kept with its
painting settings, default Fantasy): changed in one tool, every tool shows it, and the map opens on it next time.
Pick (the eyedropper) on something of another theme switches to a theme that has it. What's already painted never
changes or hides: themes only filter the picker.

## Design

- Themes are data: `map_painter/themes.json` (their keys, names and order, Fantasy first), shared by every style
  and sent in each style's pack.
- How an asset is flagged is apart from how the UI shows it: each type has a list of themes (one, two or all three).
  A category's `themes` in the style's JSON is its types' default; a type's own `themes` overrides it. The server
  resolves each type's themes in the pack (and the catalogue); the picker shows a category in a theme when it has a
  type of that theme.
- The map's painting settings get `theme` (`painter.set`); unknown themes read as Fantasy.
- Routes: the category `modern` becomes `transit` ("Transit": highway, railway, light road), Future's.

Flags (category default, then exceptions):

| Layer | Category | Themes | Exceptions |
|---|---|---|---|
| Terrain | Ground | all | Farmland: Fantasy, Modern. Ash and cinders, Lava field: Fantasy, Future |
| Terrain | Grass | all | |
| Terrain | Pavement | all | Cobblestone, Flagstones: Fantasy, Modern |
| Terrain | Liquids | all | Lava lake: Fantasy, Future |
| Routes | Roads | Fantasy, Modern | |
| Routes | Transit | Future | |
| Routes | Rivers | all | Lava river: Fantasy, Future |
| Boundaries | Walls | Fantasy, Modern | Palisade, Castle wall: Fantasy. Ruined wall: all |
| Boundaries | Cliffs | all | |
| Boundaries | Hedges | Fantasy, Modern | |
| Boundaries | Barriers | Fantasy, Future | |
| Scenery | Forests, Mountains | all | |
| Scenery | Settlements | Fantasy | Farms, Ruins: Fantasy, Modern. Camp: all |
| Effects | Lights | all | Magic motes, Glowing mushrooms: Fantasy, Future. Will-o'-wisps: Fantasy |
| Effects | Mist and smoke, Falling, Rising | all | |
| Features | Buildings | Fantasy | Windmill, Lighthouse: Fantasy, Modern |
| Features | Places | all | Mine, Standing stones: Fantasy, Modern. Portal: Fantasy, Future |
| Features | Sky | all | |

## Steps

- [x] A. Themes' data: the file, categories' and types' flags in every style, resolved in the pack; the map's theme.
- [x] B. The tools: Theme ▾ first, categories and types by theme, Pick across themes.
- [x] C. Docs, checks (in the running app: Fantasy's and Future's routes, the theme kept after a reload, Modern's
  buildings). The draft is still in `docs/drafts/` (it has the user's unsaved edits): the user deletes it.

## Changes from the draft

- The theme is the map's (its painting settings), not each tool's own: chosen once, every tool shows it and the map
  opens on it. Pick on a type of another theme switches the theme.
- Routes' Modern category is Future's only, as the draft asks, and renamed **Transit** (a "Modern" category under
  Future read wrong). Highways and railways could also be Modern's when Modern gets its own art.
- Each type's themes are a first pass (the table above): a judgment per asset, data the user can change in the
  styles' JSON. No new art: Modern offers only what it shares with Fantasy or every theme.
