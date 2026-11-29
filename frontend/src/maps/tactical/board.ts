/**
 * The tactical map's board (plans 65, 66), pure: what the 3D view draws, from a map as this viewer has it.
 *
 * World units: a tile is 1 wide (a map's px divided by its tile size; x across, z down the map). Heights: a tile's
 * elevation in the map's units over its distance per tile (5 ft up on a 5 ft grid is 1), times the map's height scale
 * (plan 66: its tactical settings), so the board keeps the map's proportions unless the DM stretches them. Each tile is
 * a block from the board's bottom to its top; its colour is the painted terrain's (its palette entry's first colour),
 * white where nothing is painted; blocked tiles have none (a hole). Players get only the tiles they know (known ones
 * greyed); the DM all of them, the ones players don't know nearly black. Walls stand on their edges, from the lower
 * tile's top to a little over the higher one's. Difficult terrain (a tile costing more, an active temporary effect)
 * is marked for its inset; with a highlight, the other tiles darken.
 */
import type { LocationMap } from '../../api/types'
import { edgeEnds, inGrid, tileCenter, tileKey, tilePolygon, type Tile } from '../geometry'
import { directions, rleDecode } from '../painter/data'

export interface BoardTile {
  tile: Tile
  /** Its centre (world). */
  x: number
  z: number
  top: number
  /** #rrggbb, its fog (and the highlight) already applied. */
  color: string
  /** Its corners (world x, z), for outlines. */
  corners: [number, number][]
  /** Difficult terrain: it costs more to move into (its inset). */
  difficult: boolean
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
  /** How deep difficult terrain's inset sinks (world). */
  depth: number
}

/** How high walls stand over the higher of their two tiles (world). */
export const WALL_HEIGHT = 1.2
const THICK = 0.3
export const DEFAULT_HEIGHT_SCALE = 1
export const DEFAULT_DEPTH = 0.08

const hex = (n: number) => n.toString(16).padStart(2, '0')
/** Pure: a colour mixed toward another (t: 0 the first, 1 the second). */
export function mix(a: string, b: string, t: number): string {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0)
  const [x, y] = [p(a), p(b)]
  return `#${x.map((v, i) => hex(Math.round(v + (y[i] - v) * t))).join('')}`
}
const grey = (c: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0)
  const l = Math.round(r * 0.3 + g * 0.59 + b * 0.11)
  return `#${hex(l)}${hex(l)}${hex(l)}`
}

type BoardMap = Pick<LocationMap, 'grid' | 'moves' | 'elevation' | 'walls' | 'paint'> & Partial<Pick<LocationMap, 'regions' | 'highlight' | 'tactical'>>

/** Pure: the board for a map. `fog`: each tile's state for this viewer (0 unknown, 1 known, 2 visible; null: none);
 *  `dm`: the DM sees every tile. */
export function buildBoard(map: BoardMap, fog: Uint8Array | null, dm: boolean): Board {
  const { grid } = map
  const size = grid.size || 1
  const unit = grid.unit_size > 0 ? grid.unit_size : 5
  const lift = (map.tactical?.height_scale ?? DEFAULT_HEIGHT_SCALE) / unit
  const moves = (map.moves ?? {}) as Record<string, number | 'x'>
  const elevation = map.elevation ?? {}
  const count = grid.cols * grid.rows
  const terrain = map.paint?.tiles ? rleDecode(map.paint.tiles, count) : null
  const palette = map.paint?.palette ?? []
  // Difficult terrain: a tile costing more than normal, or under an active temporary effect that does
  const effects = new Set((map.regions ?? []).filter((r) => (r.move_cost ?? 0) > 1 && r.move_on !== false).flatMap((r) => r.tiles.map(tileKey)))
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
      const cost = moves[key]
      if (cost === 'x') continue
      const entry = terrain ? terrain[r * grid.cols + c] : 0
      let color = (entry && palette[entry - 1]?.colors?.[0]) || '#ffffff'
      if (state === 1) color = mix(grey(color), '#4a4a4a', 0.35) // known, not in sight: greyed and darker
      else if (state === 0) color = mix(color, '#050407', 0.86) // the DM: tiles players don't know, nearly black
      if (lit && !lit.has(key)) color = mix(color, '#000000', 0.6) // a highlight: everything else darkens
      const [px, py] = tileCenter(grid, c, r)
      const corners = tilePolygon(grid, c, r).map(([x, y]) => [x / size, y / size] as [number, number])
      tiles.push({ tile, x: px / size, z: py / size, top: h, color, corners, difficult: (typeof cost === 'number' && cost > 1) || effects.has(key) })
      minTop = Math.min(minTop, h)
      for (const [x, z] of corners) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z) }
    }
  }
  const walls: BoardWall[] = []
  for (const w of map.walls ?? []) {
    const [c, r, d] = w.split(',').map(Number)
    const ends = edgeEnds(grid, c, r, d)
    if (!ends || !inGrid(grid, [c, r])) continue
    const a: Tile = [c, r]
    const [dc, dr] = directions(grid, r)[d]
    const heights = [a, [c + dc, r + dr] as Tile].filter((t) => tops.has(tileKey(t))).map((t) => tops.get(tileKey(t))!)
    if (!heights.length) continue
    walls.push({ a: [ends[0][0] / size, ends[0][1] / size], b: [ends[1][0] / size, ends[1][1] / size],
      base: Math.min(...heights), top: Math.max(...heights) + WALL_HEIGHT })
  }
  if (!tiles.length) { minX = 0; maxX = 1; minZ = 0; maxZ = 1 }
  return { square: grid.type !== 'hex', tiles, walls, bottom: minTop - THICK, tops, unit, lift,
    depth: map.tactical?.depth ?? DEFAULT_DEPTH,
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
