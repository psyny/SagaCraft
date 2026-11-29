import { describe, expect, it } from 'vitest'
import type { MapGrid } from '../../api/types'
import { alongSteps, buildBoard, COST_COLORS, costColor, mix, stepped } from './board'

const grid: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }

describe("the tactical map's board (plans 65-67)", () => {
  it('has a block per tile: its top at its elevation (by the height scale), its cost\'s colour; blocked tiles none (plan 67)', () => {
    const board = buildBoard({ grid, moves: { '3,2': 'x', '1,0': 2, '2,0': 3, '3,0': 5, '0,1': 1.5 }, elevation: { '2,0': 10, '0,2': -5 }, walls: ['0,0,0'],
      tactical: { style: 'board', height_scale: 1 } }, null, true)
    expect(board.tiles).toHaveLength(11) // a hole where it's blocked
    const at = (c: number, r: number) => board.tiles.find((t) => t.tile[0] === c && t.tile[1] === r)!
    expect([at(2, 0).top, at(0, 2).top, at(0, 0).top]).toEqual([2, -1, 0])
    expect([at(0, 0).color, at(1, 0).color, at(2, 0).color, at(3, 0).color]).toEqual([...COST_COLORS])
    expect(at(0, 1).color).toBe(costColor(1.5))
    expect([at(0, 0).x, at(0, 0).z]).toEqual([0.5, 0.5])
    expect(board.bottom).toBeLessThan(-1)
    expect(board.walls).toHaveLength(1)
    expect(board.walls[0]).toMatchObject({ a: [1, 0], b: [1, 1], base: 0, top: 1.2 })
    expect(board.center).toEqual([2, 1.5])
  })

  it('takes the height scale (×0.2 by default) for tiles and walls; counts active temporary effects', () => {
    const regions = [{ id: 'r1', name: 'Mud', tiles: [[0, 1]], move_cost: 2, move_on: true }, { id: 'r2', name: 'Ice', tiles: [[1, 1]], move_cost: 3, move_on: false }] as never
    const board = buildBoard({ grid, moves: {}, elevation: { '0,0': 10 }, walls: ['0,0,0'], regions }, null, true)
    const at = (c: number, r: number) => board.tiles.find((t) => t.tile[0] === c && t.tile[1] === r)!
    expect(at(0, 0).top).toBeCloseTo(0.4) // 10 ft on a 5 ft grid, ×0.2
    expect(board.lift).toBeCloseTo(0.04)
    expect(board.walls[0].top).toBeCloseTo(0.4 + 1.2 * 0.2)
    expect([at(0, 1).color, at(1, 1).color]).toEqual([COST_COLORS[1], COST_COLORS[0]]) // an effect that's off doesn't count
  })

  it('shows players only the tiles they know (known ones darker); the DM every tile, the unknown ones darker still', () => {
    const fog = new Uint8Array([2, 1, 0, 0, 2, 2, 2, 2, 2, 2, 2, 2])
    const players = buildBoard({ grid, moves: {} }, fog, false)
    expect(players.tiles).toHaveLength(10)
    const shade = (t: { color: string }) => parseInt(t.color.slice(1, 3), 16)
    const dm = buildBoard({ grid, moves: {} }, fog, true)
    const tile = (b: typeof dm, c: number, r: number) => b.tiles.find((t) => t.tile[0] === c && t.tile[1] === r)!
    expect(shade(tile(players, 1, 0))).toBeLessThan(shade(tile(players, 0, 0)) * 0.6)
    expect(shade(tile(dm, 2, 0))).toBeLessThan(shade(tile(dm, 1, 0)) * 0.4)
    expect(dm.tiles).toHaveLength(12)
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    const lit = buildBoard({ grid, moves: {}, highlight: [[0, 0]] }, null, true)
    expect(shade(tile(lit, 1, 0))).toBeLessThan(shade(tile(lit, 0, 0)) * 0.5) // a highlight: the others darken
  })

  it('climbs on the tile a route leaves and drops on the tile it reaches; glides along those steps (plan 66)', () => {
    const up = stepped([[0, 0, 0], [1, 2, 0], [2, 1, 0], [3, 1, 0]])
    expect(up).toEqual([[0, 0, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0], [2, 1, 0], [3, 1, 0]])
    const points: [number, number, number][] = [[0, 0, 0], [1, 2, 0]]
    expect(alongSteps(points, 0)).toEqual([0, 0, 0])
    expect(alongSteps(points, 0.5)).toEqual([0, 1.5, 0]) // half of its 3 units: up 1.5 of the 2
    expect(alongSteps(points, 1)).toEqual([1, 2, 0])
    expect(alongSteps(points, 7)).toEqual([1, 2, 0])
  })
})
