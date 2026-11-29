/**
 * Movement on maps (plan 62): the evaluator, the same rules as backend/sagacraft/domain/movement.py (the server checks
 * a member's move with it: keep the two the same), plus what only the browser does: the cheapest route (A*), the tiles a
 * token can still reach with what's left (budget-limited Dijkstra), a route's summary.
 *
 * A step goes to a touching tile and says whether it can be taken, what it costs (tiles), the vertical distance it
 * covers (map units, less the size's ignored elevation) and whether a move could end there. Spatial only: SagaCraft
 * never decides gameplay.
 */
import type { LocationMap, MapGrid, MapToken, MoveMode, MovementRules } from '../api/types'
import { edgeEnds, inGrid, neighbours, tileCenter, tileDistance, tileKey, type Tile } from './geometry'
import { tokenTiles } from './MapTokens'
import { directions, edgeSlot, ownEdges } from './painter/data'

export const MODE_NAMES: Record<MoveMode, string> = { walk: 'Walking', crawl: 'Crawling', climb: 'Climbing', swim: 'Swimming', fly: 'Flying' }
const SURFACE: MoveMode[] = ['walk', 'crawl', 'swim']

/** The rules' defaults (domain/movement.DEFAULT_RULES): a map from before plan 62, or without its rules. */
export const DEFAULT_RULES: MovementRules = {
  diagonals: 'uniform', diagonal_multiplier: 1.5, corners: true, stacking: 'highest', footprint: 'highest',
  sizes: [
    { key: 'tiny', name: 'Tiny', tiles: 1, height: 2.5, ignore: 0, walk: 2.5 }, { key: 'small', name: 'Small', tiles: 1, height: 4, ignore: 0, walk: 5 },
    { key: 'medium', name: 'Medium', tiles: 1, height: 6, ignore: 0, walk: 5 }, { key: 'large', name: 'Large', tiles: 2, height: 10, ignore: 0, walk: 10 },
    { key: 'huge', name: 'Huge', tiles: 3, height: 15, ignore: 0, walk: 15 }, { key: 'gargantuan', name: 'Gargantuan', tiles: 4, height: 20, ignore: 0, walk: 20 },
  ],
  default_size: 'medium', size_variable: null,
  passage: {
    ally: { smaller: true, equal: true, larger: true, min_diff: 0, cost: 1, stop: false },
    enemy: { smaller: true, equal: false, larger: true, min_diff: 2, cost: 1, stop: false },
  },
  squeeze: { allowed: true, sizes: 1, cost: 1, stop: true },
  vertical: { distance: 'uniform', step: 5 },
  modes: [
    { key: 'walk', on: true, speed: null, cost: 1, terrain: true }, { key: 'crawl', on: true, speed: null, cost: 2, terrain: true },
    { key: 'climb', on: true, speed: null, cost: 2, terrain: true }, { key: 'swim', on: true, speed: null, cost: 2, terrain: true },
    { key: 'fly', on: false, speed: null, cost: 1, terrain: false },
  ],
}

/** What a move is evaluated against: a map's layer as the viewer has it. */
export interface MoveWorld {
  grid: MapGrid
  rules: MovementRules
  moves: Record<string, number | 'x'>
  elevation: Record<string, number>
  walls: Set<string>
  /** Active temporary effects: their tiles and cost. */
  effects: { tiles: Set<string>; cost: number }[]
  tokens: { id: string; tile: Tile; size: number; size_index: number; height: number; elevation: number; unblocking: boolean }[]
  /** Tiles the mover's member knows (players); none: all. */
  known?: (tile: Tile) => boolean
}

export interface Mover {
  id: string
  tile: Tile
  size: number
  size_index: number
  height: number
  ignore: number
  /** How far its walking goes up or down in one step (its size's, plan 63). */
  walk: number
  elevation: number
  mode: MoveMode
  /** It has the mode's own speed (else the mode's cost multiplier applies). */
  own_speed: boolean
  enemies: string[]
}

export interface MoveFlags { ignoreTokens?: boolean; ignoreEffects?: boolean }
export interface MoveState { tile: Tile; z: number; parity: number }
export interface StepResult extends MoveState { cost: number; vertical: number; stop: boolean; squeezed: boolean }
export type StepFail = 'far' | 'diagonal' | 'unknown' | 'blocked' | 'steep' | 'wall' | 'creature' | 'mode'

export const REASONS: Record<StepFail | 'stop', string> = {
  far: 'Each step goes to a tile touching the last one',
  diagonal: 'No diagonal steps here',
  unknown: 'Only through tiles you know',
  blocked: 'Blocked',
  steep: 'Too steep to walk (climb or fly)',
  wall: 'A wall is in the way',
  creature: 'A creature is in the way',
  mode: "That movement mode isn't allowed here",
  stop: "Can't end its move there",
}

/** The world a map gives: its layer's costs, elevations, walls, active effects (unless off), its tokens. */
export function worldOf(map: LocationMap, known?: (tile: Tile) => boolean): MoveWorld {
  return {
    grid: map.grid,
    rules: map.movement ?? DEFAULT_RULES,
    moves: (map.moves ?? {}) as Record<string, number | 'x'>,
    elevation: map.elevation ?? {},
    walls: new Set(map.walls ?? []),
    effects: (map.regions ?? []).filter((r) => r.move_cost && r.move_on !== false).map((r) => ({ tiles: new Set(r.tiles.map((t) => tileKey(t))), cost: r.move_cost! })),
    tokens: (map.tokens ?? []).map((t) => ({ id: t.id, tile: t.tile, size: t.size, size_index: t.size_index ?? sizeIndexOf(map.movement ?? DEFAULT_RULES, t.size),
      height: t.height ?? 6, elevation: t.elevation ?? 0, unblocking: Boolean(t.unblocking) })),
    known,
  }
}

/** A token of `tiles` without a size category from the server: the first that covers its tiles (the default first). */
export function sizeIndexOf(rules: MovementRules, tiles: number): number {
  const def = Math.max(0, rules.sizes.findIndex((s) => s.key === rules.default_size))
  if (rules.sizes[def]?.tiles === tiles) return def
  const found = rules.sizes.findIndex((s) => s.tiles === tiles)
  return found >= 0 ? found : def
}

/** The modes these rules allow. */
export const allowedModes = (rules: MovementRules) => rules.modes.filter((m) => m.on)

/** A token as a mover, in a mode. */
export function moverOf(token: MapToken, mode: MoveMode, rules: MovementRules): Mover {
  const index = token.size_index ?? sizeIndexOf(rules, token.size)
  const size = rules.sizes[index] ?? rules.sizes[0]
  return {
    id: token.id, tile: token.tile, size: token.size, size_index: index, height: token.height ?? size.height,
    ignore: token.ignore ?? size.ignore, walk: token.walk ?? size.walk ?? 5, elevation: token.elevation ?? 0, mode,
    own_speed: token.speeds?.[mode] != null, enemies: token.enemies ?? [],
  }
}

/** How far it can go in this mode (tiles): its own speed, else its walking speed (the mode's cost counted in each
 *  step); null: unknown (routes still work, without range or warnings). */
export function allowance(token: MapToken, mode: MoveMode, grid: MapGrid): number | null {
  const speed = token.speeds?.[mode] ?? token.speeds?.walk ?? null
  if (speed == null) return null
  return speed / (grid.unit_size || 1)
}

const key = tileKey

function direction(grid: MapGrid, [c, r]: Tile, [c2, r2]: Tile): number | null {
  const dirs = directions(grid, r)
  const i = dirs.findIndex(([dc, dr]) => c + dc === c2 && r + dr === r2)
  return i >= 0 ? i : null
}

/** The wall key of the edge between two touching tiles ("c,r,d" on the tile that keeps it; domain/movement.wall_key). */
export function wallKey(grid: MapGrid, a: Tile, b: Tile): string | null {
  const d = direction(grid, a, b)
  if (d === null) return null
  const slot = edgeSlot(grid, [a[0], a[1], d])
  if (!slot) return null
  return `${slot[0] % grid.cols},${Math.floor(slot[0] / grid.cols)},${ownEdges(grid)[slot[1]]}`
}

/** A wall's ends, as [c, r, d] of the tile that keeps it. */
export const wallEdge = (wall: string) => wall.split(',').map(Number) as [number, number, number]

function ground(w: MoveWorld, tiles: Tile[]): number {
  let g = -Infinity
  for (const t of tiles) if (inGrid(w.grid, t)) g = Math.max(g, w.elevation[key(t)] ?? 0)
  return g === -Infinity ? 0 : g
}

function blocked(w: MoveWorld, t: Tile, fly: boolean): boolean {
  return inGrid(w.grid, t) && w.moves[key(t)] === 'x' && !(fly && (w.elevation[key(t)] ?? 0) > 0)
}

function wall(w: MoveWorld, a: Tile, b: Tile): boolean {
  if (!inGrid(w.grid, a) || !inGrid(w.grid, b)) return false
  const k = wallKey(w.grid, a, b)
  return k !== null && w.walls.has(k)
}

function terrain(w: MoveWorld, t: Tile, ignoreEffects: boolean): number {
  const cost = w.moves[key(t)]
  const base = cost === undefined || cost === 'x' ? 1 : cost
  const mults = ignoreEffects ? [] : w.effects.filter((e) => e.tiles.has(key(t))).map((e) => e.cost)
  if (!mults.length) return base
  if (w.rules.stacking === 'add') return base + mults.reduce((s, m) => s + m - 1, 0)
  if (w.rules.stacking === 'multiply') return mults.reduce((p, m) => p * m, base)
  return Math.max(base, ...mults)
}

/** Plan 67: what moving into a tile costs, its own cost and its active effects stacked by the rules (the tactical
 *  map's colours). */
export const tileCost = (w: MoveWorld, t: Tile): number => terrain(w, t, false)

/** Can a footprint stand there: none of its tiles blocked, no wall between two of them (null: yes). */
function standOn(w: MoveWorld, tiles: Tile[], fly: boolean): StepFail | null {
  if (tiles.some((t) => blocked(w, t, fly))) return 'blocked'
  const own = new Set(tiles.map(key))
  for (const t of tiles) for (const n of neighbours(w.grid, t[0], t[1])) if (own.has(key(n)) && wall(w, t, n)) return 'wall'
  return null
}

/** A tile moved the way the token's own tile moves (square: by the same columns and rows; hex: the same cube step, so
 *  odd and even rows agree). */
function moved(grid: MapGrid, [c, r]: Tile, from: Tile, to: Tile): Tile {
  if (grid.type !== 'hex') return [c + to[0] - from[0], r + to[1] - from[1]]
  const q = (cc: number, rr: number) => cc - (rr - (rr & 1)) / 2
  const dq = q(to[0], to[1]) - q(from[0], from[1]), dr = to[1] - from[1]
  const nr = r + dr
  return [q(c, r) + dq + (nr - (nr & 1)) / 2, nr]
}

/** Does a footprint of `n` cross a wall going from its tile to the next (every one of its tiles moves the same way)?
 *  A diagonal (square grids) passes a corner by the rules: cutting it allowed while one side is open, else both. */
function crossing(w: MoveWorld, here: Tile, to: Tile, n: number, diagonal: boolean, fly: boolean): StepFail | null {
  const from = tokenTiles(w.grid, here, n)
  const own = new Set([...from, ...tokenTiles(w.grid, to, n)].map(key))
  for (const a of from) {
    const b = moved(w.grid, a, here, to)
    if (!diagonal) { if (wall(w, a, b)) return 'wall'; continue }
    const x: Tile = [b[0], a[1]], y: Tile = [a[0], b[1]]
    const openX = !wall(w, a, x) && !wall(w, x, b) && !(!own.has(key(x)) && blocked(w, x, fly))
    const openY = !wall(w, a, y) && !wall(w, y, b) && !(!own.has(key(y)) && blocked(w, y, fly))
    if (!(w.rules.corners ? openX || openY : openX && openY)) return 'wall'
  }
  return null
}

/** Where a mover stands: its tile, its height (its ground and its elevation over it), the diagonals' count. */
export function startState(w: MoveWorld, m: Mover): MoveState {
  return { tile: m.tile, z: ground(w, tokenTiles(w.grid, m.tile, m.size)) + m.elevation, parity: 0 }
}

/** One step to a touching tile (domain/movement.step). */
export function step(w: MoveWorld, m: Mover, state: MoveState, to: Tile, flags: MoveFlags = {}): StepResult | StepFail {
  const { grid, rules } = w
  const here = state.tile
  const d = direction(grid, here, to)
  if (d === null || !inGrid(grid, to)) return 'far'
  const square = grid.type !== 'hex'
  const diagonal = square && d % 2 === 1
  if (diagonal && rules.diagonals === 'forbidden') return 'diagonal'
  if (w.known && !w.known(to)) return 'unknown'
  const mode = rules.modes.find((x) => x.key === m.mode)
  if (!mode || !mode.on) return 'mode'
  const fly = mode.key === 'fly'
  // The footprint: the whole token where it stands on its tiles and crosses no wall getting there, else (squeezing)
  // the first narrower one that does. A wall between two of its own tiles counts too: a channel walled in on both
  // sides is too narrow for a big token (plan 63)
  const sizes = [m.size]
  if (rules.squeeze.allowed) for (let n = m.size - 1; n >= Math.max(1, m.size - rules.squeeze.sizes); n--) sizes.push(n)
  let size = m.size, tiles: Tile[] = [], fail: StepFail | null = null
  for (const n of sizes) {
    const at = tokenTiles(grid, to, n)
    const why = standOn(w, at, fly) ?? crossing(w, here, to, n, diagonal, fly)
    if (why) { fail ??= why; continue }
    size = n; tiles = at; fail = null
    break
  }
  if (fail || !tiles.length) return fail ?? 'blocked'
  const squeezed = size < m.size
  // Height: on the ground (its elevation over it kept); a flyer keeps its height, rising over higher ground
  const g = ground(w, tiles)
  const z = fly ? Math.max(state.z, g) : g + m.elevation
  const dz = z - state.z
  if (SURFACE.includes(mode.key) && Math.abs(dz) > m.walk + 1e-9) return 'steep' // its size's walking step
  // Other tokens whose footprint and height overlap: the passage rules by relation and size
  let extra = 0, stop = true
  if (!flags.ignoreTokens) {
    const mine = new Set(tiles.map(key))
    for (const o of w.tokens) {
      if (o.id === m.id || o.unblocking) continue
      const theirs = tokenTiles(grid, o.tile, o.size)
      if (!theirs.some((t) => mine.has(key(t)))) continue
      const base = ground(w, theirs) + o.elevation
      if (!(base < z + m.height && z < base + o.height)) continue
      const p = rules.passage[m.enemies.includes(o.id) ? 'enemy' : 'ally']
      const diff = o.size_index - m.size_index
      const ok = diff === 0 ? p.equal : (diff > 0 ? p.larger : p.smaller) && Math.abs(diff) >= Math.max(1, p.min_diff)
      if (!ok) return 'creature'
      extra = Math.max(extra, p.cost)
      stop = stop && p.stop
    }
  }
  if (squeezed) { extra += rules.squeeze.cost; stop = stop && rules.squeeze.stop }
  // What it costs: its distance (diagonals; height by the rules) × the terrain × the mode, plus passing and squeezing
  let parity = state.parity
  let h = 1
  if (diagonal) {
    if (rules.diagonals === 'multiplier') h = rules.diagonal_multiplier
    else if (rules.diagonals === 'alternating') { h = parity ? 2 : 1; parity ^= 1 }
  }
  const vertical = Math.max(0, Math.abs(dz) - m.ignore)
  const v = vertical / (grid.unit_size || 1)
  const policy = rules.vertical.distance
  const distance = policy === 'additive' ? h + v : policy === 'uniform' ? Math.max(h, v) : policy === 'euclidean' ? Math.hypot(h, v) : h
  let t = 1
  if (mode.terrain) {
    const costs = tiles.filter((x) => inGrid(grid, x)).map((x) => terrain(w, x, Boolean(flags.ignoreEffects)))
    if (costs.length) t = rules.footprint === 'highest' ? Math.max(...costs) : costs.reduce((s, c) => s + c, 0) / costs.length
  }
  const multiplier = m.own_speed ? 1 : mode.cost
  return { tile: to, z, parity, cost: distance * t * multiplier + extra, vertical, stop, squeezed }
}

/** A route's evaluation: each step's cost and the running total, the vertical distance covered, whether it may end
 *  there; or where and why it fails. */
export interface RouteCheck {
  ok: boolean
  cost: number
  vertical: number
  /** The running total after each step. */
  totals: number[]
  stop: boolean
  end: MoveState
  /** The step that fails (its index) and why. */
  failAt?: number
  reason?: StepFail
}

export function checkRoute(w: MoveWorld, m: Mover, path: Tile[], flags: MoveFlags = {}, from?: MoveState): RouteCheck {
  let state = from ?? startState(w, m)
  let cost = 0, vertical = 0, stop = true
  const totals: number[] = []
  for (let i = 0; i < path.length; i++) {
    const r = step(w, m, state, path[i], flags)
    if (typeof r === 'string') return { ok: false, cost, vertical, totals, stop: false, end: state, failAt: i, reason: r }
    cost += r.cost; vertical += r.vertical; stop = r.stop
    totals.push(Math.round(cost * 1000) / 1000)
    state = r
  }
  return { ok: true, cost: Math.round(cost * 1000) / 1000, vertical: Math.round(vertical * 1000) / 1000, totals, stop, end: state }
}

/** A small binary heap (A*, Dijkstra). */
class Heap<T> {
  private items: [number, T][] = []
  get size() { return this.items.length }
  push(p: number, v: T) {
    const a = this.items
    a.push([p, v])
    for (let i = a.length - 1; i > 0;) {
      const j = (i - 1) >> 1
      if (a[j][0] <= a[i][0]) break
      ;[a[i], a[j]] = [a[j], a[i]]; i = j
    }
  }
  pop(): [number, T] | undefined {
    const a = this.items
    if (!a.length) return undefined
    const top = a[0], last = a.pop()!
    if (a.length) {
      a[0] = last
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1
        let s = i
        if (l < a.length && a[l][0] < a[s][0]) s = l
        if (r < a.length && a[r][0] < a[s][0]) s = r
        if (s === i) break
        ;[a[i], a[s]] = [a[s], a[i]]; i = s
      }
    }
    return top
  }
}

const stateKey = (s: MoveState) => `${s.tile[0]},${s.tile[1]},${s.parity},${Math.round(s.z * 100)}`

/** The cheapest route from a state to a tile (A*; the steps, not the start; null: no way there). Its heuristic is the
 *  tiles left (every step costs at least one tile's distance), so it never overestimates. */
export function findPath(w: MoveWorld, m: Mover, from: MoveState, goal: Tile, flags: MoveFlags = {}, limit = 8000): Tile[] | null {
  if (!inGrid(w.grid, goal)) return null
  if (from.tile[0] === goal[0] && from.tile[1] === goal[1]) return []
  const best = new Map<string, number>([[stateKey(from), 0]])
  const came = new Map<string, { prev: string; tile: Tile }>()
  const states = new Map<string, MoveState>([[stateKey(from), from]])
  const open = new Heap<string>()
  open.push(tileDistance(w.grid, from.tile, goal), stateKey(from))
  let seen = 0
  while (open.size && seen++ < limit) {
    const [, k] = open.pop()!
    const here = states.get(k)!
    if (here.tile[0] === goal[0] && here.tile[1] === goal[1]) {
      const path: Tile[] = []
      for (let at: string | undefined = k; at && came.has(at); at = came.get(at)!.prev) path.unshift(came.get(at)!.tile)
      return path
    }
    const g0 = best.get(k)!
    for (const next of neighbours(w.grid, here.tile[0], here.tile[1])) {
      const r = step(w, m, here, next, flags)
      if (typeof r === 'string') continue
      const nk = stateKey(r)
      const total = g0 + r.cost
      if (total < (best.get(nk) ?? Infinity) - 1e-9) {
        best.set(nk, total)
        came.set(nk, { prev: k, tile: next })
        states.set(nk, r)
        open.push(total + tileDistance(w.grid, next, goal), nk)
      }
    }
  }
  return null
}

/** The tiles a mover can reach from a state with a budget (tiles), where it could stop: tile key → least cost. */
export function reachable(w: MoveWorld, m: Mover, from: MoveState, budget: number, flags: MoveFlags = {}, limit = 20000): Map<string, number> {
  const out = new Map<string, number>()
  if (budget <= 0) return out
  const best = new Map<string, number>([[stateKey(from), 0]])
  const states = new Map<string, MoveState>([[stateKey(from), from]])
  const open = new Heap<string>()
  open.push(0, stateKey(from))
  let seen = 0
  while (open.size && seen++ < limit) {
    const [cost, k] = open.pop()!
    if (cost > (best.get(k) ?? Infinity) + 1e-9) continue
    const here = states.get(k)!
    for (const next of neighbours(w.grid, here.tile[0], here.tile[1])) {
      const r = step(w, m, here, next, flags)
      if (typeof r === 'string') continue
      const total = cost + r.cost
      if (total > budget + 1e-9) continue
      const nk = stateKey(r)
      if (total < (best.get(nk) ?? Infinity) - 1e-9) {
        best.set(nk, total)
        states.set(nk, r)
        open.push(total, nk)
        if (r.stop) {
          const tk = key(next)
          if (total < (out.get(tk) ?? Infinity)) out.set(tk, total)
        }
      }
    }
  }
  out.delete(key(from.tile))
  return out
}

/** What the planner draws of the terrain (plan 63: for a role-playing table, not a technical one): blocked tiles grey
 *  and walled in (a wall on every edge between a blocked tile and an open one), steps too high to walk as dotted
 *  walls, and walkable changes of height as ramps (a trapezoid across the edge, wide on the higher tile). */
export interface PlanTerrain {
  blocked: Tile[]
  walls: [Point, Point][]
  steep: [Point, Point][]
  /** The ramp's higher side and lower side (segments parallel to the edge), and the gradient's ends (low to high). */
  ramps: { high: [Point, Point]; low: [Point, Point]; from: Point; to: Point }[]
}

type Point = [number, number]

/** Pure: the planner's terrain marks for a map, a walking step (the planned token's size's) and the tiles the viewer
 *  knows (both tiles of an edge must be known). */
export function planTerrain(map: Pick<LocationMap, 'grid' | 'moves' | 'elevation'>, walk: number, known: (tile: Tile) => boolean = () => true): PlanTerrain {
  const { grid } = map
  const moves = (map.moves ?? {}) as Record<string, number | 'x'>
  const elevation = map.elevation ?? {}
  const out: PlanTerrain = { blocked: [], walls: [], steep: [], ramps: [] }
  if (grid.type === 'none') return out
  const isBlocked = (t: Tile) => moves[key(t)] === 'x'
  const height = (t: Tile) => elevation[key(t)] ?? 0
  const seen = new Set<string>()
  const tiles: Tile[] = [...new Set([...Object.keys(elevation), ...Object.keys(moves).filter((k) => moves[k] === 'x')])]
    .map((k) => k.split(',').map(Number) as Tile).filter((t) => inGrid(grid, t) && known(t))
  for (const t of tiles) if (isBlocked(t)) out.blocked.push(t)
  const sides = grid.type === 'hex' ? [0, 1, 2, 3, 4, 5] : [0, 2, 4, 6]
  for (const t of tiles) {
    const dirs = directions(grid, t[1])
    for (const d of sides) {
      const n: Tile = [t[0] + dirs[d][0], t[1] + dirs[d][1]]
      if (!inGrid(grid, n) || !known(n)) continue
      const k = wallKey(grid, t, n)
      if (!k || seen.has(k)) continue
      seen.add(k)
      const ends = edgeEnds(grid, t[0], t[1], d)
      if (!ends) continue
      if (isBlocked(t) !== isBlocked(n)) { out.walls.push(ends); continue }
      if (isBlocked(t)) continue
      const diff = Math.abs(height(t) - height(n))
      if (!diff) continue
      if (diff > walk + 1e-9) { out.steep.push(ends); continue }
      const [high, low] = height(t) > height(n) ? [t, n] : [n, t]
      const [p, q] = ends
      const m: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const u: Point = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
      const ch = tileCenter(grid, high[0], high[1]), cl = tileCenter(grid, low[0], low[1])
      const nl = Math.hypot(ch[0] - cl[0], ch[1] - cl[1]) || 1
      const nrm: Point = [(ch[0] - cl[0]) / nl, (ch[1] - cl[1]) / nl]
      const dist = grid.size * 0.09, L = len * 0.5
      const at = (s: number, along: number): Point => [m[0] + nrm[0] * s + u[0] * along, m[1] + nrm[1] * s + u[1] * along]
      out.ramps.push({ high: [at(dist, -L / 2), at(dist, L / 2)], low: [at(-dist, -L / 4), at(-dist, L / 4)], from: at(-dist, 0), to: at(dist, 0) })
    }
  }
  return out
}
