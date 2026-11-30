import { describe, expect, it } from 'vitest'
import type { MapGrid, PaintLight, PaintType } from '../../api/types'
import { activeEffects, emptyPaint, rleEncode, withConnections, withEdges, withTiles } from './data'
import { bakeLighting, LIGHT_SAMPLE_FLOATS, lightField, type LightFootprints } from './lighting'
import { TEST_PACK } from './testPack'

const colors: PaintType['colors'] = ['#ffbc67', '#a97348', '#fff2c4']
const brush = (key: string, kind: PaintType['kind'], layer: PaintType['layer'], art: PaintType['art']): PaintType =>
  ({ key, kind, layer, category: '', name: key, colors, roles: ['A', 'B', 'C'], art })
const light = brush('local.lamp', 'effect', 'effects', { toggleable: true, light: { intensity: 1, radius: 5, height: 1 } })
const sparks = brush('local.sparks', 'effect', 'effects', {})
const molten = { emission: { intensity: .32, radius: 2, height: .3, color: 2 as const } }
const lava = brush('local.lava', 'terrain', 'terrain', molten)
const lavaRiver = brush('local.lava-flow', 'river', 'routes', molten)
const strip = brush('local.edge-light', 'road', 'routes', molten)
const wall = brush('local.wall', 'boundary', 'boundaries', { barrier: 'wall' })
const door = brush('local.door', 'boundary', 'boundaries', { barrier: 'door' })
const window = brush('local.window', 'boundary', 'boundaries', { barrier: 'window' })
const pillar = brush('local.pillar', 'feature', 'features', { occlusion: { height: 1.4, radius: .42 } })
const pack = { ...TEST_PACK, types: [light, sparks, lava, lavaRiver, strip, wall, door, window, pillar] }
const entry = (type: PaintType) => ({ type: type.key, colors: type.colors })

describe('local grid light', () => {
  for (const type of ['square', 'hex'] as const) {
    const grid: MapGrid = { type, x: 0, y: 0, size: 32, cols: 5, rows: 1, auto: false,
      unit: 'ft', unit_size: 5, color: '#000000', opacity: 1, mode: 'contrast', line: 1 }
    const base = withTiles(emptyPaint(), grid, entry(light), [[0, 0]], 'effects')
    const read = (paint: typeof base) => lightField(paint, grid, pack)
    const on = (edge: PaintType) => withEdges(base, grid, entry(edge), [[1, 0, 0]])
    const flags = rleEncode([0, 1, 0, 0, 0])
    it(`respects walls and door state and transmits through windows on ${type}`, () => {
      const plain = read(base)
      expect(plain[4 * 2]).toBeGreaterThan(0)
      const solid = read(on(wall))
      expect(solid[4 * 2]).toBe(0)
      expect(solid[(5 + 1) * 4 + 3]).toBeGreaterThan(0)
      expect(solid[(5 + 2) * 4 + 3]).toBeGreaterThan(0)
      expect(read(on(door))[4 * 2]).toBe(0)
      expect(read({ ...on(door), bound_open: flags })[4 * 2]).toBe(plain[4 * 2])
      expect(read(on(window))[4 * 2]).toBe(plain[4 * 2])
    })

    it(`attenuates light behind tall features on ${type}`, () => {
      const withPillar = { ...base, features: [{ ...entry(pillar), id: 'pillar', tile: [1, 0] as [number, number], size: 1, variant: 0 }] }
      const energy = read(withPillar)[4 * 2]
      expect(energy).toBeGreaterThan(0)
      expect(energy).toBeLessThan(read(base)[4 * 2])
    })

    it(`pauses an effect's illumination and retains terrain and route emission on ${type}`, () => {
      const stopped = { ...base, effects_off: rleEncode([1, 0, 0, 0, 0]) }
      expect(read(stopped)[0]).toBe(0)
      expect(activeEffects(stopped, 5, pack)[0]).toBe(0)
      const replaced = withTiles(stopped, grid, entry(sparks), [[0, 0]], 'effects')
      expect(activeEffects(replaced, 5, pack)[0]).toBeGreaterThan(0)
      const lavaGround = withTiles(stopped, grid, entry(lava), [[0, 0]])
      const lavaRoute = withConnections(stopped, grid, 'river', entry(lavaRiver), [[0, 0], [1, 0]], false)
      const litStrip = withConnections(stopped, grid, 'road', entry(strip), [[0, 0], [1, 0]], false)
      expect(read(lavaGround)[4]).toBeGreaterThan(0)
      expect(read(lavaRoute)[4 * 2]).toBeGreaterThan(read(lavaGround)[4 * 2])
      expect(read(litStrip)[4 * 2]).toBeGreaterThan(0)
    })

    it(`encodes source positions relative to the ${type} samples`, () => {
      const field = read(base)
      const sourcePosition = (at: number) => Array.from(field.slice((5 + at) * 4, (5 + at) * 4 + 3))
      const [x1, y1, z1] = sourcePosition(0)
      const [x2, y2, z2] = sourcePosition(2)
      expect(x1).toBe(128)
      expect(y2).toBe(y1)
      expect(z2).toBe(z1)
      expect(x2 / 255 * 16 - 8).toBeCloseTo(-2, 1)
    })

    it(`keeps prop contact shadows on ${type} by ambient light alone`, () => {
      const paint = { ...emptyPaint(), features: [{ ...entry(pillar), id: 'pillar',
        tile: [1, 0] as [number, number], size: 1, variant: 0 }] }
      expect(read(paint)[(2 * 5 + 1) * 4 + 3]).toBeGreaterThan(0)
      expect(read(paint)[4]).toBe(0)
    })

    it(`reuses a placed light's footprint through color, animation and switch edits on ${type}`, () => {
      const point: PaintLight = { id: 'lt1', tile: [0, 0], offset: [.2, 0], radius: 4, height: 1, intensity: 1,
        colors, animation: 'torch', phase: 0, on: true }
      const paint = { ...emptyPaint(), lights: [point] }
      const cache: LightFootprints = new Map()
      const initial = bakeLighting(paint, grid, pack, cache)
      const footprint = cache.get(point.id)
      expect(initial.animated).toBe(true)
      expect(initial.samples[4]).toBeCloseTo(.2)
      expect(initial.samples.length / LIGHT_SAMPLE_FLOATS).toBe(5)
      const changed = { ...point, colors: ['#000000', '#123456', '#222331'] as PaintLight['colors'], animation: 'siren' as const, phase: 1 as const }
      const revised = bakeLighting({ ...paint, lights: [changed] }, grid, pack, cache)
      expect(revised.samples[10]).toBe(0)
      expect(revised.samples[7]).toBe(1)
      expect(cache.get(point.id)).toBe(footprint)
      expect(bakeLighting({ ...paint, lights: [{ ...point, on: false }] }, grid, pack, cache).samples).toHaveLength(0)
      expect(cache.get(point.id)).toBe(footprint)
      const closed = withEdges(paint, grid, entry(door), [[1, 0, 0]])
      expect(bakeLighting(closed, grid, pack, cache).samples.length / LIGHT_SAMPLE_FLOATS).toBe(2)
      expect(cache.get(point.id)).not.toBe(footprint)
      expect(bakeLighting({ ...closed, bound_open: flags }, grid, pack, cache).samples.length).toBe(initial.samples.length)
    })
  }
})
