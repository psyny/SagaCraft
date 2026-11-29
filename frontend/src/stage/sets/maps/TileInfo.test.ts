import { describe, expect, it } from 'vitest'
import type { MapGrid } from '../../../api/types'
import { tileFacts } from './TileInfo'

const grid: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }

describe("a tile's info (plan 66)", () => {
  it('says what it costs to move into, its effects, its ground and its walls', () => {
    const regions = [{ id: 'a', name: 'Mud', tiles: [[1, 1]], move_cost: 2, move_on: true }, { id: 'b', name: 'Ice', tiles: [[1, 1]], move_cost: 3, move_on: false }] as never
    const map = { grid, moves: { '1,1': 1.5, '2,1': 'x' as const }, elevation: { '1,1': 10 }, walls: ['1,1,0', '0,1,0'], regions }
    expect(tileFacts(map, [1, 1], true)).toEqual([
      { label: 'Movement', value: '×1.5 (difficult)' },
      { label: 'Mud', value: '×2' },
      { label: 'Ice', value: '×3 (off)' },
      { label: 'Ground', value: '+10 ft' },
      { label: 'Walls', value: '2 sides' },
    ])
    expect(tileFacts(map, [1, 1], false).map((f) => f.label)).not.toContain('Ice') // players: only effects that are on
    expect(tileFacts(map, [2, 1], true)[0]).toEqual({ label: 'Movement', value: 'Blocked' })
    expect(tileFacts(map, [3, 2], true)).toEqual([{ label: 'Movement', value: 'Normal' }, { label: 'Ground', value: 'Level (0 ft)' }])
  })
})
