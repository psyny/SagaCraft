/**
 * Action effects (plan 141): an effect as it plays once on one character. Every number of an effect is a range; a
 * play draws a value inside each (seeded: the same on every screen for the same play and character), and takes each
 * layer's colour from where it says (picked, or the character's player, its group, what was used). Pure.
 */
import { rng } from '../random'

export type ColorSource = 'picked' | 'player' | 'group' | 'archetype'
export interface LayerColor { source: ColorSource; color: string; light: number; hue: number }
export type Range = [number, number]

/** A layer as browsers play it: ranges as shares (0..1) of what each setting allows (backend for_play). */
export interface PlayLayer {
  type: string
  solid: boolean
  start: number
  length: number
  color: LayerColor
  params: Record<string, Range | string>
}
export interface PlayEffect { seconds: Range; level: boolean; layers: PlayLayer[] }

/** The colours an effect may take from who it plays on and what was used. */
export interface Tints { player?: string | null; group?: string | null; archetype?: string | null }

export interface ResolvedLayer {
  type: string
  solid: boolean
  start: number
  length: number
  color: [number, number, number]
  /** intensity, size, speed, chaos */
  v: [number, number, number, number]
  /** amount, width, direction, shape */
  w: [number, number, number, number]
  /** trail, flare, -, - */
  x: [number, number, number, number]
  seed: number
}
export interface Resolved { seconds: number; layers: ResolvedLayer[] }

const HEX = /^#[0-9a-f]{6}$/i
const DIRECTIONS: Record<string, number> = { out: 0, up: 1, in: 2 }
const SHAPES: Record<string, number> = { round: 0, star: 1, diamond: 2, ring: 3 }

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [r + m, g + m, b + m]
}

/** A layer's colour for this play, 0..1: from its source (its own when there is none), then shifted. */
export function colorOf(color: LayerColor, tints: Tints): [number, number, number] {
  const from = color.source === 'picked' ? null : tints[color.source]
  const hex = typeof from === 'string' && HEX.test(from) ? from : HEX.test(color.color) ? color.color : '#ffffff'
  const [h, s, l] = toHsl(hex)
  return fromHsl((((h + (color.hue || 0)) % 360) + 360) % 360, s, Math.max(0, Math.min(1, l + (color.light || 0) / 100)))
}

/** One play of an effect on one character. */
export function resolve(effect: PlayEffect, seed: number, tints: Tints): Resolved {
  const next = rng(seed)
  const within = (range: Range | string | undefined, fallback: number) =>
    Array.isArray(range) ? range[0] + (range[1] - range[0]) * next() : fallback
  const seconds = within(effect.seconds, 2)
  const layers = effect.layers.map((layer): ResolvedLayer => ({
    type: layer.type, solid: layer.solid, start: layer.start, length: layer.length, color: colorOf(layer.color, tints),
    v: [within(layer.params.intensity, 0.5), within(layer.params.size, 0.5), within(layer.params.speed, 0.5), within(layer.params.chaos, 0.5)],
    w: [within(layer.params.amount, 0.5), within(layer.params.width, 0.5), DIRECTIONS[String(layer.params.direction)] ?? 0, SHAPES[String(layer.params.shape)] ?? 0],
    x: [within(layer.params.trail, 0), within(layer.params.flare, 0), 0, 0],
    seed: next(),
  }))
  return { seconds, layers }
}

/** A layer's share of its time at `elapsed` seconds into a play (null: not showing now), and its fade. */
export function phaseOf(layer: Pick<ResolvedLayer, 'start' | 'length'>, elapsed: number, seconds: number): { p: number; env: number } | null {
  if (seconds <= 0 || layer.length <= 0) return null
  const p = (elapsed / seconds - layer.start) / layer.length
  if (p < 0 || p > 1) return null
  const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  return { p, env: smooth(0, 0.12, p) * (1 - smooth(0.7, 1, p)) }
}

/** The editor's: an effect as it is kept (ranges in each setting's own units) made into what is played. */
export interface LayerSpec { name: string; hint?: string; params: ParamSpec[] }
export type ParamSpec =
  | { key: string; label: string; type: 'range'; min: number; max: number; default: Range; hint?: string }
  | { key: string; label: string; type: 'choice'; options: [string, string][]; default: string }
export interface KeptLayer {
  type: string
  blend: 'light' | 'solid'
  start: number
  length: number
  color: LayerColor
  params: Record<string, Range | string>
}

export function forPlay(effect: { seconds: Range; level: boolean; layers: KeptLayer[] }, specs: Record<string, LayerSpec>): PlayEffect {
  return {
    seconds: effect.seconds, level: effect.level,
    layers: effect.layers.filter((layer) => specs[layer.type]).map((layer) => ({
      type: layer.type, solid: layer.blend === 'solid', start: layer.start / 100, length: layer.length / 100, color: layer.color,
      params: Object.fromEntries(specs[layer.type].params.map((spec) => {
        const value = layer.params[spec.key] ?? spec.default
        if (spec.type !== 'range' || !Array.isArray(value)) return [spec.key, value]
        const span = spec.max - spec.min || 1
        return [spec.key, [(value[0] - spec.min) / span, (value[1] - spec.min) / span] as Range]
      })),
    })),
  }
}
