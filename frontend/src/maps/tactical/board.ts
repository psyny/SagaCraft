/**
 * The tactical map's board (plans 65-67), pure: what the 3D view draws, from a map as this viewer has it.
 *
 * World units: a tile is 1 wide (a map's px divided by its tile size; x across, z down the map). Heights: a tile's
 * elevation in the map's units over its distance per tile (5 ft up on a 5 ft grid is 1), times the map's height scale
 * (its tactical settings, ×0.2 by default); walls' height too. Each tile is a block from the board's bottom to its top;
 * blocked tiles have none (a hole).
 *
 * Colours (plan 67: no longer the painting's) say what matters in play: what moving into a tile costs (its own cost
 * and its active temporary effects, stacked as the movement rules do): white (normal), yellow (×2), orange (×3), red
 * (×4 and more), blended between. Known tiles out of sight are darker, tiles players don't know (the DM's) darker
 * still; with a highlight, the other tiles darken. Players get only the tiles they know.
 */
import type { LocationMap } from '../../api/types'
import { edgeEnds, inGrid, tileCenter, tileKey, tilePolygon, type Tile } from '../geometry'
import { tileCost, worldOf } from '../movement'
import { directions } from '../painter/data'

export interface BoardTile {
  tile: Tile
  /** Its centre (world). */
  x: number
  z: number
  top: number
  /** #rrggbb: its cost's colour, its fog (and the highlight) applied. */
  color: string
  /** Its corners (world x, z), for outlines. */
  corners: [number, number][]
}

export interface BoardWall { a: [number, number]; b: [number, number]; base: number; top: number }

export interface Board {
  square: boolean
  tiles: BoardTile[]
  walls: BoardWall[]
  /** The blocks' bottom (under the lowest tile). */
  bottom: number
  /** The middle of the board and its size (world). */
  center: [number, number]
  extent: [number, number]
  /** A tile's top by "c,r" (tokens stand there). */
  tops: Map<string, number>
  /** Map units per world unit of height (the grid's distance per tile). */
  unit: number
  /** World height per map unit (the height scale over `unit`): a token's elevation in world units. */
  lift: number
}

/** How high walls stand over the higher of their two tiles (world, at a height scale of ×1). */
export const WALL_HEIGHT = 1.2
const THICK = 0.3
export const DEFAULT_HEIGHT_SCALE = 0.2

/** What moving into a tile costs, as colours (soft: plain without glaring): ×1, ×2, ×3, ×4 and more. */
export const COST_COLORS = ['#f2efe8', '#f0d36a', '#ee9f5b', '#dd665c'] as const

const hex = (n: number) => n.toString(16).padStart(2, '0')
/** Pure: a colour mixed toward another (t: 0 the first, 1 the second). */
export function mix(a: string, b: string, t: number): string {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0)
  const [x, y] = [p(a), p(b)]
  return `#${x.map((v, i) => hex(Math.round(v + (y[i] - v) * t))).join('')}`
}

/** Pure: a cost's colour (1 or less white, 4 or more red, blended between). */
export function costColor(cost: number): string {
  if (cost <= 1) return COST_COLORS[0]
  if (cost >= 4) return COST_COLORS[3]
  const i = Math.floor(cost) - 1
  return mix(COST_COLORS[i], COST_COLORS[i + 1], cost - Math.floor(cost))
}

type BoardMap = Pick<LocationMap, 'grid' | 'moves' | 'elevation' | 'walls'> & Partial<Pick<LocationMap, 'regions' | 'highlight' | 'tactical' | 'movement' | 'tokens'>>

/** Pure: the board for a map. `fog`: each tile's state for this viewer (0 unknown, 1 known, 2 visible; null: none);
 *  `dm`: the DM sees every tile. */
export function buildBoard(map: BoardMap, fog: Uint8Array | null, dm: boolean): Board {
  const { grid } = map
  const size = grid.size || 1
  const unit = grid.unit_size > 0 ? grid.unit_size : 5
  const scale = map.tactical?.height_scale ?? DEFAULT_HEIGHT_SCALE
  const lift = scale / unit
  const moves = (map.moves ?? {}) as Record<string, number | 'x'>
  const elevation = map.elevation ?? {}
  const world = worldOf(map as LocationMap)
  const lit = map.highlight?.length ? new Set(map.highlight.map(tileKey)) : null
  const top = (t: Tile) => (elevation[tileKey(t)] ?? 0) * lift
  const tiles: BoardTile[] = []
  const tops = new Map<string, number>()
  let minTop = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const tile: Tile = [c, r]
      const key = tileKey(tile)
      const state = fog ? fog[r * grid.cols + c] : 2
      if (!dm && state === 0) continue
      const h = top(tile)
      tops.set(key, h)
      if (moves[key] === 'x') continue
      let color = costColor(tileCost(world, tile))
      if (state === 1) color = mix(color, '#000000', 0.5) // known, not in sight: darker
      else if (state === 0) color = mix(color, '#000000', 0.93) // the DM: tiles players don't know, nearly black
      if (lit && !lit.has(key)) color = mix(color, '#000000', 0.6) // a highlight: everything else darkens
      const [px, py] = tileCenter(grid, c, r)
      const corners = tilePolygon(grid, c, r).map(([x, y]) => [x / size, y / size] as [number, number])
      tiles.push({ tile, x: px / size, z: py / size, top: h, color, corners })
      minTop = Math.min(minTop, h)
      for (const [x, z] of corners) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z) }
    }
  }
  const walls: BoardWall[] = []
  const wallHeight = Math.max(0.12, WALL_HEIGHT * scale)
  for (const w of map.walls ?? []) {
    const [c, r, d] = w.split(',').map(Number)
    const ends = edgeEnds(grid, c, r, d)
    if (!ends || !inGrid(grid, [c, r])) continue
    const a: Tile = [c, r]
    const [dc, dr] = directions(grid, r)[d]
    const heights = [a, [c + dc, r + dr] as Tile].filter((t) => tops.has(tileKey(t))).map((t) => tops.get(tileKey(t))!)
    if (!heights.length) continue
    walls.push({ a: [ends[0][0] / size, ends[0][1] / size], b: [ends[1][0] / size, ends[1][1] / size],
      base: Math.min(...heights), top: Math.max(...heights) + wallHeight })
  }
  if (!tiles.length) { minX = 0; maxX = 1; minZ = 0; maxZ = 1 }
  return { square: grid.type !== 'hex', tiles, walls, bottom: minTop - THICK, tops, unit, lift,
    center: [(minX + maxX) / 2, (minZ + maxZ) / 2], extent: [maxX - minX, maxZ - minZ] }
}

/** Pure: a route or a glide over the board, from points at their heights (world [x, y, z]): a climb goes up on the
 *  tile it leaves, then across; a drop goes across, then down on the tile it reaches. */
export function stepped(points: [number, number, number][]): [number, number, number][] {
  const out: [number, number, number][] = points.length ? [points[0]] : []
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, az] = points[i - 1]
    const [bx, by, bz] = points[i]
    if (by > ay + 1e-6) out.push([ax, by, az])
    else if (by < ay - 1e-6) out.push([bx, ay, bz])
    out.push(points[i])
  }
  return out
}

/** Pure: where along a stepped path a glide is, `u` from 0 (its start) to its points' count minus one (its end): each
 *  tile's step takes the same time, its climb or drop included. */
export function alongSteps(points: [number, number, number][], u: number): [number, number, number] {
  if (!points.length) return [0, 0, 0]
  const i = Math.max(0, Math.min(points.length - 2, Math.floor(u)))
  if (u >= points.length - 1 || points.length < 2) return points[points.length - 1]
  const part = stepped([points[i], points[i + 1]])
  const lengths = part.slice(1).map((p, k) => Math.hypot(p[0] - part[k][0], p[1] - part[k][1], p[2] - part[k][2]))
  let left = (u - i) * lengths.reduce((a, b) => a + b, 0)
  for (let k = 0; k < lengths.length; k++) {
    if (left <= lengths[k] || k === lengths.length - 1) {
      const f = lengths[k] ? Math.min(1, left / lengths[k]) : 1
      const [a, b] = [part[k], part[k + 1]]
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
    }
    left -= lengths[k]
  }
  return points[points.length - 1]
}
