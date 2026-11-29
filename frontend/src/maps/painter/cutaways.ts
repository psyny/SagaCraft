import type { MapGrid, MapToken } from '../../api/types'
import { anchorFor, tokenTiles } from '../MapTokens'
import { inGrid, type Point, type Tile } from '../geometry'

/** Use the same character footprints and displayed anchors as the token overlay. */
export function occupiedCharacterTiles(grid: MapGrid, tokens: readonly MapToken[], drag?: { id: string; tile: Tile },
  remote?: Record<string, { tile: Tile }>, glide?: Record<string, Point>): Set<number> {
  const occupied = new Set<number>()
  if (grid.type === 'none') return occupied
  for (const token of tokens) {
    if (token.kind !== 'character') continue
    const centre = glide?.[token.id]
    const tile = drag?.id === token.id ? drag.tile : remote?.[token.id]?.tile
      ?? (centre ? anchorFor(grid, centre, token.size) : null) ?? token.tile
    for (const [c, r] of tokenTiles(grid, tile, token.size)) {
      if (inGrid(grid, [c, r])) occupied.add(r * grid.cols + c)
    }
  }
  return occupied
}
