/**
 * An effect's intensity over time: steady (vary 0: the middle of its range), or every `vary` seconds it eases to a
 * new value inside the range. The values follow the clock (seeded by the effect's id), so every screen showing the
 * Stage sees the same rain at the same time.
 */
import type { EfxEffect } from '../api/types'

/** A stable pseudo-random number in [0, 1) for a string and a step. */
export function seeded(text: string, step: number): number {
  let h = 2166136261 ^ Math.imul(step | 0, 2654435761)
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const smooth = (x: number) => x * x * (3 - 2 * x)

export type NumericRange = [number, number]

export function numericRange(value: unknown): NumericRange | undefined {
  return Array.isArray(value) && value.length === 2 &&
    value.every((v) => typeof v === 'number' && Number.isFinite(v)) ? [value[0], value[1]] : undefined
}

export function fixedNumber(value: unknown, fallback: number): number {
  const range = numericRange(value)
  if (range) return (range[0] + range[1]) / 2
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

// Stages receive effect data without the editor catalog. Geometry ranges pass through to the landscape renderer.
const landscapePeriods: Record<string, string> = {
  mountain_fog: 'mountain_vary',
  hill_haze: 'hill_vary',
  windows: 'building_vary',
  water_motion: 'water_vary',
  water_direction: 'water_vary',
  roughness: 'water_vary',
}

function periodFor(effect: Pick<EfxEffect, 'vary'> & Partial<Pick<EfxEffect, 'params'>>, key?: string): number {
  const period = key ? effect.params?.[key] : undefined
  return typeof period === 'number' && Number.isFinite(period) && period >= 0 ? period : effect.vary
}

function valueAt([lo, hi]: NumericRange, seed: string, period: number, seconds: number): number {
  if (!period || hi <= lo) return (lo + hi) / 2
  const pos = seconds / period
  const step = Math.floor(pos)
  const from = seeded(seed, step - 1)
  const to = seeded(seed, step)
  return lo + (hi - lo) * (from + (to - from) * smooth(Math.min(1, (pos - step) / 0.4)))
}

/** 0..1. Each change takes the first 40% of its period, then holds. */
export function intensityAt(effect: Pick<EfxEffect, 'id' | 'intensity' | 'vary'> & Partial<Pick<EfxEffect, 'kind' | 'params'>>,
  seconds: number, still = false): number {
  const interval = still ? 0 : periodFor(effect, effect.kind === 'landscape' ? 'forest_vary' : undefined)
  return valueAt(effect.intensity, effect.id, interval, seconds) / 100
}

/** Reuse the resolved object so a renderer can read live settings without replacing its simulation. */
export function paramSampler() {
  const values: EfxEffect['params'] = {}
  let source: EfxEffect['params'] | undefined
  let identity: string | undefined
  let ranges: { key: string; span: NumericRange; seed: string; interval?: string }[] = []
  return (effect: EfxEffect, seconds: number, still = false) => {
    const key = `${effect.kind}/${effect.id}`
    if (source !== effect.params || identity !== key) {
      source = effect.params
      identity = key
      for (const key of Object.keys(values)) delete values[key]
      ranges = []
      for (const [param, value] of Object.entries(source)) {
        const span = numericRange(value)
        const interval = effect.kind === 'landscape' ? landscapePeriods[param] : undefined
        if (span && (effect.kind !== 'landscape' || interval)) ranges.push({ key: param, span, seed: `${effect.id}/${param}`, interval })
        else values[param] = value
      }
    }
    for (const { key, span, seed, interval } of ranges) values[key] = valueAt(span, seed, still ? 0 : periodFor(effect, interval), seconds)
    return values
  }
}
