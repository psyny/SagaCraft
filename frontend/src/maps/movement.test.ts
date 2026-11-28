import { describe, expect, it } from 'vitest'
import type { MapGrid, MovementRules } from '../api/types'
import { checkRoute, DEFAULT_RULES, findPath, planTerrain, reachable, startState, wallKey, type Mover, type MoveWorld } from './movement'
import { costTint } from './MapOverlay'
import type { Tile } from './geometry'

const SQUARE: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 8, rows: 6, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const HEX: MapGrid = { ...SQUARE, type: 'hex' }

const rules = (changes: Partial<MovementRules> = {}): MovementRules => ({ ...DEFAULT_RULES, ...changes })
const world = (over: Partial<MoveWorld> = {}): MoveWorld => ({
  grid: SQUARE, rules: rules(), moves: {}, elevation: {}, walls: new Set(), effects: [], tokens: [], ...over,
})
const mover = (over: Partial<Mover> = {}): Mover => ({
  id: 'me', tile: [0, 0], size: 1, size_index: 2, height: 6, ignore: 0, walk: 5, elevation: 0, mode: 'walk', own_speed: true, enemies: [], ...over,
})
const cost = (w: MoveWorld, m: Mover, path: Tile[], flags = {}) => {
  const r = checkRoute(w, m, path, flags)
  return r.ok ? r.cost : r.reason
}

describe('the movement evaluator (plan 62: the same rules as domain/movement.py)', () => {
  it('counts diagonals by the rules, tile costs and temporary effects stacked', () => {
    const path: Tile[] = [[1, 1], [2, 2], [3, 3], [4, 3]]
    expect(cost(world(), mover(), path)).toBe(4)
    expect(cost(world({ rules: rules({ diagonals: 'alternating' }) }), mover(), path)).toBe(5)
    expect(cost(world({ rules: rules({ diagonals: 'multiplier' }) }), mover(), path)).toBe(5.5)
    expect(cost(world({ rules: rules({ diagonals: 'forbidden' }) }), mover(), path)).toBe('diagonal')
    const effects = [{ tiles: new Set(['1,0']), cost: 3 }]
    expect(cost(world({ moves: { '1,0': 2 }, effects }), mover(), [[1, 0]])).toBe(3)
    expect(cost(world({ rules: rules({ stacking: 'add' }), moves: { '1,0': 2 }, effects }), mover(), [[1, 0]])).toBe(4)
    expect(cost(world({ rules: rules({ stacking: 'multiply' }), moves: { '1,0': 2 }, effects }), mover(), [[1, 0]])).toBe(6)
    expect(cost(world({ moves: { '1,0': 2 }, effects }), mover(), [[1, 0]], { ignoreEffects: true })).toBe(2)
    expect(cost(world({ moves: { '1,0': 2 } }), mover({ mode: 'climb', own_speed: false }), [[1, 0]])).toBe(4)
  })

  it('stops at blocked tiles and walls; corners by the rules; flyers over obstacles with a height', () => {
    expect(cost(world({ moves: { '1,0': 'x' } }), mover(), [[1, 0]])).toBe('blocked')
    const fly = rules({ modes: DEFAULT_RULES.modes.map((m) => ({ ...m, on: true })) })
    expect(checkRoute(world({ rules: fly, moves: { '1,0': 'x' }, elevation: { '1,0': 10 } }), mover({ mode: 'fly' }), [[1, 0], [2, 0]]).vertical).toBe(10)
    expect(cost(world({ rules: fly, moves: { '1,0': 'x' } }), mover({ mode: 'fly' }), [[1, 0]])).toBe('blocked')
    const wall = new Set([wallKey(SQUARE, [0, 0], [1, 0])!])
    expect(wallKey(SQUARE, [1, 0], [0, 0])).toBe(wallKey(SQUARE, [0, 0], [1, 0])) // one edge, from either side
    expect(cost(world({ walls: wall }), mover(), [[1, 0]])).toBe('wall')
    expect(cost(world({ walls: wall }), mover(), [[1, 1]])).toBe(1)
    expect(cost(world({ rules: rules({ corners: false }), walls: wall }), mover(), [[1, 1]])).toBe('wall')
    expect(cost(world({ grid: HEX, walls: new Set([wallKey(HEX, [0, 0], [1, 0])!]) }), mover(), [[1, 0]])).toBe('wall')
  })

  it('walks within its step, climbs any height; vertical distance by the rules, less the size\'s ignored part', () => {
    const elevation = { '1,0': 5, '2,0': 15 }
    expect(checkRoute(world({ elevation }), mover(), [[1, 0]]).vertical).toBe(5)
    expect(cost(world({ elevation }), mover(), [[1, 0], [2, 0]])).toBe('steep')
    expect(cost(world({ elevation }), mover({ walk: 10 }), [[1, 0], [2, 0]])).toBe(3) // a bigger size's walking step (plan 63): 1, then 2 for the 10 up
    expect(checkRoute(world({ elevation }), mover({ mode: 'climb' }), [[1, 0], [2, 0]]).end.z).toBe(15)
    const one = (distance: MovementRules['vertical']['distance'], ignore = 0) =>
      cost(world({ rules: rules({ vertical: { distance, step: 5 } }), elevation: { '1,0': 10 } }), mover({ mode: 'climb', ignore }), [[1, 0]])
    expect([one('ignore'), one('additive'), one('uniform'), one('euclidean')]).toEqual([1, 3, 2, Math.round(Math.sqrt(5) * 1000) / 1000])
    expect(one('additive', 5)).toBe(2)
  })

  it('passes other tokens by relation and size; unblocking ones, flyers above, or ignoring tokens: as if none', () => {
    const goblin = { id: 'gob', tile: [1, 0] as Tile, size: 1, size_index: 2, height: 6, elevation: 0, unblocking: false }
    expect(cost(world({ tokens: [goblin] }), mover({ enemies: ['gob'] }), [[1, 0], [2, 0]])).toBe('creature')
    const ogre = world({ tokens: [{ ...goblin, size_index: 4 }] })
    expect(cost(ogre, mover({ enemies: ['gob'] }), [[1, 0], [2, 0]])).toBe(3)
    expect(checkRoute(ogre, mover({ enemies: ['gob'] }), [[1, 0]]).stop).toBe(false) // it can't end there
    expect(cost(world({ tokens: [goblin] }), mover(), [[1, 0], [2, 0]])).toBe(3)
    expect(cost(world({ tokens: [{ ...goblin, unblocking: true }] }), mover({ enemies: ['gob'] }), [[1, 0]])).toBe(1)
    expect(cost(world({ tokens: [{ ...goblin, elevation: 30 }] }), mover({ enemies: ['gob'] }), [[1, 0]])).toBe(1)
    expect(cost(world({ tokens: [goblin] }), mover({ enemies: ['gob'] }), [[1, 0]], { ignoreTokens: true })).toBe(1)
  })

  it('squeezes a big token through, at a cost', () => {
    const big = mover({ size: 2, size_index: 3 })
    expect(cost(world({ rules: rules({ squeeze: { ...DEFAULT_RULES.squeeze, allowed: false } }), moves: { '2,1': 'x' } }), big, [[1, 0]])).toBe('blocked')
    expect(cost(world({ moves: { '2,1': 'x' } }), big, [[1, 0]])).toBe(2)
    expect(cost(world({ moves: { '2,1': 3 } }), big, [[1, 0]])).toBe(3)
    expect(cost(world({ rules: rules({ footprint: 'average' }), moves: { '2,1': 3 } }), big, [[1, 0]])).toBe(1.5)
  })

  it('squeezes a big token through a channel walled in on both sides, at the squeezing cost (plan 63)', () => {
    const walls = new Set([1, 2, 3, 4, 5].map((c) => wallKey(SQUARE, [c, 0], [c, 1])!)) // a corridor along row 0
    const big = mover({ size: 2, size_index: 3 })
    expect(cost(world({ walls }), big, [[1, 0], [2, 0]])).toBe(4)
    expect(cost(world({ rules: rules({ squeeze: { ...DEFAULT_RULES.squeeze, allowed: false } }), walls }), big, [[1, 0]])).toBe('wall')
    expect(cost(world({ walls }), mover(), [[1, 0], [2, 0]])).toBe(2)
    const door = new Set([1, 2, 3].map((r) => wallKey(SQUARE, [2, r], [3, r])!)) // row 0 open
    expect(cost(world({ walls: door }), mover({ tile: [1, 0], size: 2, size_index: 3 }), [[2, 0], [3, 0]])).toBe(4) // squeezed both steps in the door
    // Hex: every tile of a big token crosses walls the same way (domain/movement's case)
    const hexWall = new Set([wallKey(HEX, [3, 4], [4, 4])!])
    const hexBig = mover({ tile: [2, 3], size: 2, size_index: 3 })
    expect(cost(world({ grid: HEX, walls: hexWall }), hexBig, [[3, 3]])).toBe(2)
    expect(cost(world({ grid: HEX }), hexBig, [[3, 3]])).toBe(1)
  })

  it('finds the cheapest route around walls and through cheaper tiles; the tiles in reach', () => {
    const w = world({ walls: new Set([wallKey(SQUARE, [0, 0], [1, 0])!, wallKey(SQUARE, [0, 1], [1, 1])!, wallKey(SQUARE, [0, 0], [1, 1])!]) })
    const m = mover()
    const path = findPath(w, m, startState(w, m), [2, 0])!
    expect(path.length).toBeGreaterThan(2)
    expect(checkRoute(w, m, path).ok).toBe(true)
    const around = world({ moves: { '1,0': 'x', '1,1': 'x' } })
    const detour = findPath(around, m, startState(around, m), [2, 0])!
    expect(detour).toHaveLength(4) // down and around: (0,1) (1,2) (2,1) (2,0)
    expect(checkRoute(around, m, detour).cost).toBe(4)
    expect(findPath(world({ moves: { '1,0': 'x', '1,1': 'x', '0,1': 'x' } }), m, startState(world(), m), [2, 0])).toBeNull()
    const reach = reachable(world(), m, startState(world(), m), 2)
    expect(reach.get('2,2')).toBe(2)
    expect(reach.has('3,0')).toBe(false)
    expect(reach.has('0,0')).toBe(false)
  })

  it("draws the terrain for the planner (plan 63): blocked tiles walled in, steps too high dotted, ramps", () => {
    const blocked = planTerrain({ grid: SQUARE, moves: { '2,2': 'x' } }, 5)
    expect(blocked.blocked).toEqual([[2, 2]])
    expect(blocked.walls).toHaveLength(4) // its four sides
    const heights = planTerrain({ grid: SQUARE, moves: {}, elevation: { '1,1': 5, '3,1': 15 } }, 5)
    expect(heights.ramps).toHaveLength(4) // (1, 1): 5 up from each side
    expect(heights.steep).toHaveLength(4) // (3, 1): 15 is too high for a step of 5
    const ramp = heights.ramps[0]
    const span = (s: [number, number][]) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1])
    expect(span(ramp.high)).toBeCloseTo(50) // half the edge, on the higher tile
    expect(span(ramp.low)).toBeCloseTo(25) // half of that on the lower one
    expect(planTerrain({ grid: SQUARE, moves: {}, elevation: { '3,1': 15 } }, 20).ramps).toHaveLength(4) // a bigger size walks it
    // Players: only edges between two tiles they know
    expect(planTerrain({ grid: SQUARE, moves: { '2,2': 'x' } }, 5, (t) => t[0] <= 2).walls).toHaveLength(3)
    expect([costTint(1.5), costTint(2), costTint(3), costTint(6)].map((c) => Number(c.slice(5, c.indexOf(','))))).toEqual([54, 48, 28, 4])
  })
})
