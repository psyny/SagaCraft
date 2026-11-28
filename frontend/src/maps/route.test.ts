import type { MapGrid, MoveCost } from '../api/types'
import { routeCost, type Tile } from './geometry'
import { routeLabel } from '../stage/sets/maps/MapSetView'

const square = { type: 'square', size: 50, cols: 6, rows: 4, x: 0, y: 0, unit_size: 5, unit: 'ft' } as unknown as MapGrid

describe('Planned moves (plan 59)', () => {
  it('count tiles\' costs (others\' routes; plan 62: maps/movement.ts plans and checks them)', () => {
    const mud: Record<string, MoveCost> = { '1,0': 3 }
    expect(routeCost(mud, [[1, 0], [2, 0]])).toBe(4)
    expect(routeCost({ '1,0': 'x' }, [[1, 0] as Tile])).toBeNull()
  })

  it('say what a move counts, in the map units', () => {
    expect(routeLabel({ grid: square, moves: {} }, [[1, 0], [2, 0]])).toBe('2 tiles · 10 ft')
    expect(routeLabel({ grid: square, moves: { '2,0': 2 } }, [[1, 0], [2, 0]])).toBe('2 tiles, counts 3 · 15 ft')
    expect(routeLabel({ grid: square, moves: { '1,0': 1.5, '2,0': 2.5 } }, [[1, 0], [2, 0]])).toBe('2 tiles, counts 4 · 20 ft') // by halves (plan 60)
    expect(routeLabel({ grid: square, moves: { '1,0': 1.5 } }, [[1, 0], [2, 0]])).toBe('2 tiles, counts 2.5 · 12.5 ft')
  })
})

describe('A made move goes along its route (plan 59)', () => {
  it('from tile to tile at the step time, eased, then done', async () => {
    const { glidePoint } = await import('../stage/sets/maps/MapSetView')
    const g = { points: [[0, 0], [100, 0], [100, 100]] as [number, number][], start: 1000, step: 200, end: [2, 1] as Tile }
    expect(glidePoint(g, 1000)).toEqual([0, 0])
    expect(glidePoint(g, 1100)).toEqual([50, 0]) // half way through the first step
    expect(glidePoint(g, 1300)![1]).toBeCloseTo(50)
    expect(glidePoint(g, 1400)).toBeNull()
  })
})
