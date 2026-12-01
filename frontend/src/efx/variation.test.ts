import { describe, expect, it } from 'vitest'
import { forServer } from '../saga/efx/EnvironmentsPage'
import { mountainLayerHeight } from './effects/landscape'
import { byDepth, inSpread } from './effects/landscapeScenery'
import { intensityAt, paramSampler, seeded } from './variation'

const rain = { id: 'abc123', intensity: [30, 50] as [number, number], vary: 60 }

describe('EFX intensity over time', () => {
  it('is steady in the middle of its range without variation', () => {
    expect(intensityAt({ ...rain, vary: 0 }, 1234)).toBeCloseTo(0.4)
    expect(intensityAt({ ...rain, intensity: [70, 70] }, 99)).toBeCloseTo(0.7)
  })
  it('stays inside its range, eases to a new value each period, the same on every screen', () => {
    const values = Array.from({ length: 400 }, (_, i) => intensityAt(rain, 1_700_000_000 + i * 7))
    for (const v of values) { expect(v).toBeGreaterThanOrEqual(0.3 - 1e-9); expect(v).toBeLessThanOrEqual(0.5 + 1e-9) }
    expect(new Set(values.map((v) => v.toFixed(3))).size).toBeGreaterThan(10) // it does change
    expect(intensityAt(rain, 1_700_000_123)).toBe(intensityAt({ ...rain }, 1_700_000_123)) // same id, same time
    // Holds after the change (the last 60% of a period)
    const start = Math.ceil(1_700_000_000 / 60) * 60
    expect(intensityAt(rain, start + 30)).toBeCloseTo(intensityAt(rain, start + 55))
    // No jumps: a second apart, close
    expect(Math.abs(intensityAt(rain, start + 10) - intensityAt(rain, start + 11))).toBeLessThan(0.05)
  })
  it('seeds per effect', () => {
    expect(seeded('a', 1)).not.toBe(seeded('b', 1))
    expect(seeded('a', 1)).toBe(seeded('a', 1))
  })
  it('sends pictures by id only (their URLs are for drawing)', () => {
    const layer = { effects: [{ id: 'x', kind: 'image', params: { file: 4, file_url: '/api/files/4?s=1', fit: 'cover' }, intensity: [50, 50] as [number, number], vary: 0 }] }
    expect(forServer(layer).effects[0].params).toEqual({ file: 4, fit: 'cover' })
  })
})

describe('EFX parameter ranges', () => {
  const effect = { ...rain, kind: 'weather', params: { wind: [-35, 70], speed: [-35, 70], size: [48, 48], chaos: 55, kind: 'snow' } }

  it('samples settings independently on the effect clock and keeps fixed values', () => {
    const sample = paramSampler()
    const now = 1_700_000_000
    const first = { ...sample(effect, now) }
    expect(first.wind).not.toBe(first.speed)
    expect(first).toEqual({ ...paramSampler()(effect, now) })
    expect(sample(effect, now + 60).wind).not.toBe(first.wind)
    expect(first.size).toBe(48)
    expect(first.chaos).toBe(55)
    expect(first.kind).toBe('snow')
    expect(sample({ ...effect, vary: 0 }, now).wind).toBe(17.5)
  })

  it('updates the same resolved object when settings change', () => {
    const sample = paramSampler()
    const values = sample(effect, 0)
    expect(sample({ ...effect, params: { wind: 11 } }, 60)).toBe(values)
    expect(values).toEqual({ wind: 11 })
  })
})

describe('landscape composition ranges', () => {
  it('keeps the layout fixed while sampling window lights and water direction', () => {
    const effect = { ...rain, kind: 'landscape', params: { mountain_height: 73, hill_height: 28, tree_size: [35, 240], tree_spread: [15, 38],
      tree_density: [20, 60], water_level: [10, 20], windows: [30, 75], water_direction: [-75, 75] } }
    const sample = paramSampler()
    const first = { ...sample(effect, 0) }
    const later = sample(effect, 95)
    expect(later.mountain_height).toBe(73)
    expect(later.hill_height).toBe(28)
    expect(later.tree_size).toEqual([35, 240])
    expect(later.tree_spread).toEqual([15, 38])
    expect(later.tree_density).toEqual([20, 60])
    expect(later.water_level).toEqual([10, 20])
    expect(later.windows).not.toBe(first.windows)
    expect(later.water_direction).not.toBe(first.water_direction)
  })

  it('samples fog, wind, window lights and water on their own intervals', () => {
    const effect = { ...rain, vary: 0, kind: 'landscape', params: {
      forest_vary: 12, mountain_vary: 8, hill_vary: 9, building_vary: 0, water_vary: 19,
      mountain_fog: [15, 90], hill_haze: [0, 75], windows: [30, 90], water_direction: [-90, 90],
    } }
    const sample = paramSampler()
    const measures = Array.from({ length: 60 }, (_, t) => ({ params: { ...sample(effect, t) }, wind: intensityAt(effect, t) }))
    for (const key of ['mountain_fog', 'hill_haze', 'water_direction']) {
      expect(new Set(measures.map((measure) => measure.params[key])).size).toBeGreaterThan(1)
    }
    expect(new Set(measures.map((measure) => measure.wind)).size).toBeGreaterThan(1)
    expect(measures.every((measure) => measure.params.windows === 60)).toBe(true)
    expect(sample(effect, 18, true).mountain_fog).toBe(52.5)
    expect(intensityAt(effect, 18, true)).toBe(0.4)
  })

  it('lowers mountain peaks toward the foreground and keeps a single ridge at full height', () => {
    expect([0, 1, 2].map((i) => mountainLayerHeight(80, 0.5, i, 3))).toEqual([80, 60, 40])
    expect(mountainLayerHeight(80, 0.5, 0, 1)).toBe(80)
    expect(mountainLayerHeight(80, 0, 2, 3)).toBe(80)
  })

  it('interpolates sizes across depth and supports both sides of an inverted spread', () => {
    expect([0, 1, 2].map((i) => byDepth([40, 220], 50, i, 3))).toEqual([40, 130, 220])
    expect(byDepth([30, 130], 50, 0, 1)).toBe(80)
    expect(byDepth(50, 80, 3, 5)).toBe(50)
    expect([0.10, 0.56, 0.93].map((x) => inSpread(x, [25, 75], false))).toEqual([false, true, false])
    expect([0.10, 0.56, 0.93].map((x) => inSpread(x, [25, 75], true))).toEqual([true, false, true])
  })
})
