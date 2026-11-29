import { describe, expect, it } from 'vitest'
import type { MapGrid } from '../../api/types'
import { rleEncode } from '../painter/data'
import { alongSteps, buildBoard, mix, stepped } from './board'

const grid: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }

describe("the tactical map's board (plan 65)", () => {
  it('has a block per tile: its top at its elevation (in tiles), the painted colour or white; blocked tiles none', () => {
    const tiles = new Array(12).fill(0)
    tiles[1] = 1 // (1, 0): the palette's first entry
    const paint = { palette: [{ type: 'ground.grass', colors: ['#5fae7a', '#000000', '#ffffff'] }], tiles: rleEncode(tiles) } as never
    const board = buildBoard({ grid, moves: { '3,2': 'x' }, elevation: { '2,0': 10, '0,2': -5 }, walls: ['0,0,0'], paint }, null, true)
    expect(board.tiles).toHaveLength(11) // a hole where it's blocked
    const at = (c: number, r: number) => board.tiles.find((t) => t.tile[0] === c && t.tile[1] === r)!
    expect([at(2, 0).top, at(0, 2).top, at(0, 0).top]).toEqual([2, -1, 0])
    expect([at(1, 0).color, at(0, 0).color]).toEqual(['#5fae7a', '#ffffff'])
    expect([at(0, 0).x, at(0, 0).z]).toEqual([0.5, 0.5])
    expect(board.bottom).toBeLessThan(-1)
    expect(board.walls).toHaveLength(1)
    expect(board.walls[0]).toMatchObject({ a: [1, 0], b: [1, 1], base: 0 })
    expect(board.center).toEqual([2, 1.5])
  })

  it('shows players only the tiles they know (known ones greyed); the DM every tile', () => {
    const fog = new Uint8Array([2, 1, 0, 0, 2, 2, 2, 2, 2, 2, 2, 2])
    const players = buildBoard({ grid, moves: {} }, fog, false)
    expect(players.tiles).toHaveLength(10)
    const known = players.tiles.find((t) => t.tile[0] === 1 && t.tile[1] === 0)!
    expect(known.color).toBe('#c0c0c0') // white, greyed and darker: plain from the tiles in sight
    expect(buildBoard({ grid, moves: {} }, fog, true).tiles).toHaveLength(12)
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it("scales heights by the map's height scale; marks difficult terrain; darkens hidden tiles and the highlight's others (plan 66)", () => {
    const regions = [{ id: 'r1', name: 'Mud', tiles: [[0, 1]], move_cost: 2, move_on: true }, { id: 'r2', name: 'Ice', tiles: [[1, 1]], move_cost: 2, move_on: false }] as never
    const board = buildBoard({ grid, moves: { '2,0': 1.5, '3,0': 1 }, elevation: { '0,0': 10 }, regions, tactical: { style: 'board', height_scale: 2, depth: 0.12 } }, null, true)
    const at = (c: number, r: number) => board.tiles.find((t) => t.tile[0] === c && t.tile[1] === r)!
    expect(at(0, 0).top).toBe(4) // 10 ft on a 5 ft grid, twice as tall
    expect(board.lift).toBe(0.4)
    expect(board.depth).toBe(0.12)
    expect([at(2, 0).difficult, at(3, 0).difficult, at(0, 1).difficult, at(1, 1).difficult]).toEqual([true, false, true, false]) // an effect that's off isn't
    const fog = new Uint8Array(12).fill(2)
    fog[5] = 0
    const dm = buildBoard({ grid, moves: {} }, fog, true)
    const hidden = dm.tiles.find((t) => t.tile[0] === 1 && t.tile[1] === 1)!
    expect(parseInt(hidden.color.slice(1, 3), 16)).toBeLessThan(48) // nearly black
    const lit = buildBoard({ grid, moves: {}, highlight: [[0, 0]] }, null, true)
    expect(lit.tiles.find((t) => t.tile[0] === 0 && t.tile[1] === 0)!.color).toBe('#ffffff')
    expect(lit.tiles.find((t) => t.tile[0] === 1 && t.tile[1] === 0)!.color).toBe('#666666')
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
