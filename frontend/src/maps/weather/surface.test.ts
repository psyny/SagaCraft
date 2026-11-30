import type { MapGrid } from '../../api/types'
import { emptyPaint, withConnections, withTiles, type PaintEntry } from '../painter/data'
import type { Sprite } from '../painter/sprites'
import { TEST_PACK } from '../painter/testPack'
import { weatherSurface } from './surface'

const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 6, rows: 4, auto: false, unit_size: 5, unit: 'mi', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const LAKE: PaintEntry = { type: 'water.lake', colors: ['#93c2d1', '#5f93a8', '#d6c79e'] }
const GRASS: PaintEntry = { type: 'ground.grass', colors: ['#cdc98d', '#8f9a58', '#e6dfb0'] }
const RIVER: PaintEntry = { type: 'river.river', colors: ['#86b8cc', '#3f6f86', '#e2f2f7'] }
const picture = (changes: Partial<Sprite>): Sprite => ({ name: 'pine-1', colors: ['#000000', '#000000', '#000000'], px: 64, x: 0, y: 0, w: 40, h: 60,
  ax: 0.5, ay: 1, flip: false, sway: 0, phase: 0, spin: 0, motion: 0, amount: 0, speed: 0, blink: 0, depth: 0, ...changes })

describe('what the weather falls onto (plan 87)', () => {
  let paint = withTiles(emptyPaint(), GRID, GRASS, [[0, 0], [1, 0], [2, 0]])
  paint = withTiles(paint, GRID, LAKE, [[3, 0]])
  paint = withConnections(paint, GRID, 'river', RIVER, [[0, 2], [1, 2], [2, 2]], false)

  it('finds water: fluid terrain, and rivers along their channels (not the rest of their tiles)', () => {
    const surface = weatherSurface(paint, GRID, TEST_PACK, false, [])
    expect(surface.at(350, 50)).toEqual({ on: 'water', z: 0 })
    expect(surface.at(150, 50)).toEqual({ on: 'ground', z: 0 })
    expect(surface.at(150, 250).on).toBe('water') // the river through the middle of its tile
    expect(surface.at(150, 205).on).toBe('ground') // its tile's edge, away from the channel
    expect(surface.at(-50, 50)).toEqual({ on: 'ground', z: 0 }) // off the grid
  })

  it("lands on a standing thing's crown on world maps, highest at its middle; hides the ground behind it", () => {
    const tree = picture({ x: 150, y: 150, w: 40, h: 60 })
    const surface = weatherSurface(paint, GRID, TEST_PACK, false, [tree])
    const middle = surface.at(150, 150), side = surface.at(165, 150)
    expect(middle.on).toBe('thing')
    expect(middle.z).toBeCloseTo(60 / 0.75) // its top: 60 px up the screen
    expect(side.on).toBe('thing')
    expect(side.z).toBeLessThan(middle.z)
    expect(surface.at(190, 150).on).toBe('ground') // past its crown
    expect(surface.at(150, 150, false).on).toBe('ground') // among the map's things: the ground under it
    expect(surface.hidden(150, 120)).toBe(true) // behind it
    expect(surface.hidden(150, 160)).toBe(false) // in front of its foot
    expect(surface.hidden(250, 120)).toBe(false)
  })

  it("lands on a thing's footprint on local maps, at its height; nothing hides the ground from above", () => {
    const table = picture({ x: 150, y: 150, w: 60, h: 40, ax: 0.5, ay: 0.5, lightHeight: 0.4 })
    const surface = weatherSurface(paint, GRID, TEST_PACK, true, [table])
    expect(surface.at(170, 160)).toEqual({ on: 'thing', z: 40 })
    expect(surface.at(150, 175).on).toBe('ground')
    expect(surface.hidden(150, 120)).toBe(false)
  })

  it("lands on walls' tops; leaves out what isn't a thing (particles, glows, flying, tiny)", () => {
    const wall = picture({ x: 100, y: 300, w: 0, h: 18, box: { qx: 300, qy: 300, thick: 6, look: 5, entry: 1, gaps: 0, cliff: false, outX: 0, outY: 1 } })
    const others = [picture({ x: 450, y: 150, particle: { shape: 2, motion: 0, lift: 0, opacity: 1, entry: 1, row: 1, glow: false, night: false, twinkle: 0, spin: 0 } }),
      picture({ x: 450, y: 250, glow: true }), picture({ x: 550, y: 150, motion: 2 }), picture({ x: 550, y: 250, w: 5, h: 8 })]
    const surface = weatherSurface(paint, GRID, TEST_PACK, false, [wall, ...others])
    expect(surface.at(200, 301)).toEqual({ on: 'thing', z: 18 / 0.75 })
    expect(surface.hidden(200, 290)).toBe(true) // behind the wall's face
    expect(surface.hidden(200, 270)).toBe(false) // above its top
    for (const [x, y] of [[450, 150], [450, 250], [550, 150], [550, 245]]) expect(surface.at(x, y).on).toBe('ground')
  })
})
