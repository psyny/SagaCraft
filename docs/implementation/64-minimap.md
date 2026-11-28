# 64 - The map Set's minimap

Status: Done
Requirements: LOC-120
Depends on: 52 (offscreen map pictures), 62 (tokens' sides)

From the draft `docs/drafts/next_steps.md` (the user's standing draft: emptied, not deleted, once everything in it is
done).

## Design

- **Where**: the map Set's zoom toolbar (− Fit ＋ Ping) gets a minimap button, by Ping; each viewer's choice (kept in
  their browser, per Set). On, the minimap sits over the toolbar (under it when the toolbar is near the screen's top),
  220 px on its long side.
- **What it shows**: the whole map as the viewer sees it (players: their fog and composed picture, their tiles'
  painting; the DM: everything), a dot per creature's token (not items) in its **group's colour** (its first group in
  the DM's order; a player character in none: the player parties'), else its player's colour, else a neutral one;
  the **box** of what the Set shows now. Click or drag on it to look there (the same zoom).
- **The picture, made and cached** (`maps/minimap.ts`): drawn offscreen by the map's renderer (`download.mapPicture`,
  480 px, no grid, no labels), turned into a PNG and kept in memory (up to 12, freed when dropped) by a key of what it
  shows: the location and layer, the pictures (by file and placement, not their signed addresses), the painting, the
  fog, the no-map colour, the painter's settings, the hour, regions and paths. Tokens aren't in the key (they're live
  dots), so moving one never redraws it. One picture is made at a time (each uses a WebGL context for a moment); a
  changed map keeps its last picture until the new one is made, a moment after the changes stop.
- **Server**: tokens carry `group_color` (the minimap's dots); a token a player can't tell ("?") gets none.

## Checked

- The DM's live Stage: the minimap over the zoom toolbar, the whole map, three dots in their groups' colours, the view's
  box. A player's: their fog on it, the dots, and a click on it moved the view.
- Tests: the cache key (not tokens, not the signed address; fog, layer, painting change it), the dots' colours, the
  group colour (and none for a "?" token).

## Changes from the draft

- The minimap also shows the box of what the Set shows, and clicking or dragging on it looks there.
- The cache is the browser's memory (per page): a reload makes the picture again (a moment, the first time).
