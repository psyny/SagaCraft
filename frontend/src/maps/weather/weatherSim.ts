/**
 * The weather over a map (plan 49): it falls **onto the map**, not across the screen. Every drop, flake or leaf has a
 * ground point on the map (map px) and a height over it; it's drawn the way the painter draws things standing up (a
 * height goes up the screen) with a little perspective (the higher, the nearer the eye: further from the view's middle
 * and bigger), so it moves with the map when it pans or zooms, and it falls toward the ground. Where it lands it leaves
 * a mark: rain splashes, hail bounces, snow and ash settle and melt away, leaves lie down, embers spark. Fog banks drift
 * over the ground. Storms strike lightning onto a ground point.
 *
 * Sizes and amounts are the screen's (the same at any zoom); only where things land is the map's. Shapes are drawn
 * once (ash and embers as irregular flakes, snowflakes, leaves, fog banks) and stamped. The EFX map weather's
 * `weather` and `fog` effects are drawn here; its other effects (a vignette...) stay screen effects (EfxLayerView).
 *
 * Plan 87: a drop lands on what is there (`WeatherSurface`, maps/weather/surface.ts): the top of a thing (a tree, a
 * roof, a wall, a feature: sprinkles, settles on top, a shower of sparks), water (ripples; leaves and ash float), lava
 * (a hiss of steam) or other ground (as before). A weather's layer **at the map's height** (`among`) is drawn among
 * the map's things by the painter: it lands on the ground under them. Above the map on a world map, what lands behind
 * a standing thing is hidden by it. Local maps are seen from straight above (`perspective: 'top'`): drops still fall
 * the same way, onto their landing point; what they leave is round and spreads along the ground (nothing squashed
 * into the oblique view's ellipses), and lightning strikes from above.
 */
import type { EfxEffect } from '../../api/types'
import { hexA, rng } from '../../efx/random'
import { weatherSprites } from '../../efx/effects/weatherArt'
import { intensityAt, paramSampler } from '../../efx/variation'

/** Map px to the box's px: box = map * s + (x, y); the box's size. */
export interface WeatherView { x: number; y: number; s: number; w: number; h: number }

/** The effect kinds drawn on the map (the others are screen effects). */
export const MAP_WEATHER_KINDS = new Set(['weather', 'fog'])

/** How the map is seen: from the front and a little above (world maps: a height goes up the screen), or from straight
 *  above (local maps). */
export type WeatherPerspective = 'oblique' | 'top'

/** What a drop lands on (plan 87): the top of a thing, water, lava, or other ground; and at what height (the sim's: a
 *  height h goes 0.75 h up the screen in the oblique view). */
export type LandingKind = 'thing' | 'water' | 'lava' | 'ground'
export interface Landing { on: LandingKind; z: number }

/** What the weather falls onto (maps/weather/surface.ts): what is at a map point (`things`: false, the ground under
 *  them), and whether a ground point is hidden behind a standing thing in front of it (the oblique view). */
export interface WeatherSurface {
  at(x: number, y: number, things?: boolean): Landing
  hidden(x: number, y: number): boolean
}

export interface WeatherOptions {
  /** It starts as if it had been going for a while (a map opened in the rain); otherwise it sets in gently. */
  warm?: boolean
  perspective?: WeatherPerspective
  /** The layer at the map's height (drawn among the map's things by the painter): it lands on the ground under them. */
  among?: boolean
  surface?: WeatherSurface | null
}

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; rot: number; spin: number; phase: number; c: number; age: number; life: number;
  /** Where it lands: on what, at what height. */
  on: LandingKind; floor: number }
/** A mark: what a landing leaves (`z`: the height it was left at, a thing's top). */
interface Mark { x: number; y: number; age: number; life: number; size: number; kind: MarkKind; rot: number; c: number; z: number; vz: number }
type MarkKind = 'splash' | 'droplet' | 'flake' | 'ash' | 'leaf' | 'bounce' | 'spark' | 'dust' | 'glow' | 'ripple' | 'sprinkle' | 'steam' | 'float'

const MAX_MARKS = 1600

// -- shapes, drawn once ---------------------------------------------------------------------------------------

type Shape = HTMLCanvasElement
const shapes = new Map<string, Shape[]>()

function draw(key: string, count: number, size: number, paint: (c: CanvasRenderingContext2D, s: number, i: number, r: () => number) => void): Shape[] {
  const known = shapes.get(key)
  if (known) return known
  const r = rng(key.length * 7919 + 17)
  const out = Array.from({ length: count }, (_, i) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = size
    const c = cv.getContext('2d')
    if (c) paint(c, size, i, r)
    return cv
  })
  shapes.set(key, out)
  return out
}

const glowShape = () => draw('glow', 1, 32, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, s, s)
})[0]

/** Fog banks: soft, ragged clouds (white: tinted when drawn). */
const fogShapes = () => draw('fog', 3, 256, (c, s, _i, r) => {
  for (let k = 0; k < 18; k++) {
    const x = s * (0.15 + r() * 0.7), y = s * (0.35 + r() * 0.3), rad = s * (0.06 + r() * 0.16)
    const g = c.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, 'rgba(255,255,255,0.4)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, s, s)
  }
})

/** A shape in another colour (snow, fog): cached per colour. */
const tinted = new Map<string, Shape>()
function tint(shape: Shape, color: string, key: string): Shape {
  const k = `${key}|${color}`
  const known = tinted.get(k)
  if (known) return known
  const cv = document.createElement('canvas')
  cv.width = shape.width
  cv.height = shape.height
  const c = cv.getContext('2d')
  if (c) {
    c.drawImage(shape, 0, 0)
    c.globalCompositeOperation = 'source-in'
    c.fillStyle = color
    c.fillRect(0, 0, cv.width, cv.height)
  }
  tinted.set(k, cv)
  return cv
}

// -- the weather -----------------------------------------------------------------------------------------------

interface Frame {
  ctx: CanvasRenderingContext2D
  view: WeatherView
  /** The view in map px: its left, top, width, height; its middle; the eye's distance (perspective). */
  left: number; top: number; mw: number; mh: number; cx: number; cy: number; depth: number
  seconds: number
  dt: number
  /** Seen from straight above (local maps). */
  above: boolean
}

/** A point at height z over the map point (x, y), in the box: x, y, and how much nearer (bigger) it is. */
function project(f: Frame, x: number, y: number, z: number): [number, number, number] {
  const k = 1 + z / f.depth
  const px = f.cx + (x - f.cx) * k
  const py = f.cy + (y - z * 0.75 - f.cy) * k
  return [px * f.view.s + f.view.x, py * f.view.s + f.view.y, k]
}

/** Seen from above, marks lie flat: an ellipse's height for its width (the oblique view's ground is seen at an angle). */
const flat = (f: Frame, oblique: number) => (f.above ? 1 : oblique)

interface Layer {
  frame(f: Frame, advance: boolean): void
  /** As if it had been falling for a while (a map opened in the rain: no slow start). */
  warm?(f: Frame): void
}

/** How a kind of weather falls and lands. */
interface Kind {
  /** Drops on a 1600 × 900 view at full amount. */
  density: number
  /** Seconds to fall (a range), and from how high (of the view's height). */
  fall: [number, number]
  height: number
  /** How far the wind carries it, per height fallen. */
  drift: number
  /** Drawn with 'lighter' (glows). */
  glow?: boolean
  /** Low over the ground, blown along (sand, wind) rather than falling. */
  blown?: boolean
  /** Rises from the ground (fireflies wander). */
  wander?: boolean
}

const KINDS: Record<string, Kind> = {
  rain: { density: 900, fall: [0.45, 0.6], height: 0.45, drift: 0.35 },
  storm: { density: 1000, fall: [0.38, 0.5], height: 0.5, drift: 0.55 },
  snow: { density: 480, fall: [6, 10], height: 0.42, drift: 0.6 },
  hail: { density: 380, fall: [0.5, 0.7], height: 0.45, drift: 0.2 },
  sandstorm: { density: 900, fall: [1, 1], height: 0.08, drift: 0, blown: true },
  wind: { density: 40, fall: [1, 1], height: 0.1, drift: 0, blown: true },
  leaves: { density: 70, fall: [5, 8], height: 0.4, drift: 0.9 },
  embers: { density: 220, fall: [6, 9], height: 0.4, drift: 0.5 },
  ash: { density: 220, fall: [7, 11], height: 0.42, drift: 0.5 },
  fireflies: { density: 46, fall: [1, 1], height: 0.06, drift: 0, glow: true, wander: true },
}

const GROUND: Landing = { on: 'ground', z: 0 }

/** What a landing leaves, by what it lands on (plan 87): a mark's kind, how long it lasts, and its settings. */
export interface LandingMark { kind: MarkKind; life: number; size?: number; vz?: number; rot?: boolean }

/** Pure: what a weather leaves where it lands (`r`: a random number, 0..1). Rain sprinkles on things, ripples on water,
 *  hisses on lava, splashes on the ground; hail bounces (higher off things), plops in water; snow and ash settle (on
 *  top of things too), snow melts in water, ash floats; leaves lie, float in water; embers shower sparks off things, hiss
 *  in water, glow and leave ash on the ground. */
export function landingMarks(weather: string, on: LandingKind, r: number): LandingMark[] {
  if (weather === 'rain' || weather === 'storm') {
    if (on === 'thing') return [{ kind: 'sprinkle', life: 0.32, rot: true }, { kind: 'sprinkle', life: 0.28, rot: true, size: 0.8 }, ...(r < 0.5 ? [{ kind: 'sprinkle' as const, life: 0.3, rot: true, size: 0.7 }] : [])]
    if (on === 'water') return [{ kind: 'ripple', life: 0.7 + r * 0.3 }]
    if (on === 'lava') return [{ kind: 'steam', life: 0.9 }]
    return [{ kind: 'splash', life: 0.3 }, ...(r < 0.5 ? [{ kind: 'droplet' as const, life: 0.35, rot: true, vz: 1 }] : [])]
  }
  if (weather === 'hail') {
    if (on === 'thing') return [{ kind: 'bounce', life: 0.6, vz: 1.6 }, { kind: 'sprinkle', life: 0.25, rot: true, size: 0.7 }]
    if (on === 'water') return [{ kind: 'ripple', life: 0.5, size: 0.7 }, { kind: 'droplet', life: 0.3, rot: true, vz: 1 }]
    if (on === 'lava') return [{ kind: 'steam', life: 0.7, size: 0.7 }]
    return [{ kind: 'bounce', life: 0.5, vz: 1 }, { kind: 'splash', life: 0.2, size: 0.6 }]
  }
  if (weather === 'snow') {
    if (on === 'water') return [{ kind: 'ripple', life: 0.5, size: 0.45 }]
    if (on === 'lava') return [{ kind: 'steam', life: 0.6, size: 0.6 }]
    return [{ kind: 'flake', life: on === 'thing' ? 8 + r * 4 : 5 + r * 5 }]
  }
  if (weather === 'ash') {
    if (on === 'water') return [{ kind: 'float', life: 3 + r * 2 }]
    if (on === 'lava') return []
    return [{ kind: 'ash', life: 4 + r * 4 }]
  }
  if (weather === 'leaves') {
    if (on === 'water') return [{ kind: 'float', life: 6 + r * 3 }, { kind: 'ripple', life: 0.8, size: 0.8 }]
    if (on === 'lava') return [{ kind: 'steam', life: 0.8, size: 0.8 }, { kind: 'spark', life: 0.5, rot: true }]
    return [{ kind: 'leaf', life: on === 'thing' ? 3 + r * 2 : 5 + r * 4 }]
  }
  if (weather === 'embers') {
    if (on === 'water') return [{ kind: 'steam', life: 0.7, size: 0.6 }]
    if (on === 'lava') return [{ kind: 'glow', life: 0.5 }]
    if (on === 'thing') return [{ kind: 'glow', life: 0.5 }, ...[0, 1, 2].map(() => ({ kind: 'spark' as const, life: 0.45, rot: true }))]
    return [{ kind: 'glow', life: 0.7 }, { kind: 'ash', life: 2.5 + r * 2 }, ...(r < 0.5 ? [{ kind: 'spark' as const, life: 0.5, rot: true }] : [])]
  }
  return []
}

function weatherLayer(effect: EfxEffect, options: WeatherOptions): Layer {
  const p = effect.params
  const key = String(p.kind ?? 'rain')
  const kind = KINDS[key] ?? KINDS.rain
  const color = String(p.color ?? '#cfd8ea')
  const sample = paramSampler()
  let wind = 0, size = 1, chaos = 0, length = 0, speed = 1, opacity = 1, depth = 0.5, lightning = 0.45
  let motion = 0
  const paramsAt = (seconds: number) => {
    const p = sample(effect, seconds)
    wind = Number(p.wind ?? 15) / 100
    size = Number(p.size ?? 100) / 100
    chaos = Number(p.chaos ?? 30) / 100
    length = Number(p.length ?? 50) / 100
    speed = Number(p.speed ?? 100) / 100
    opacity = Number(p.opacity ?? 85) / 85
    depth = Number(p.depth ?? 50) / 100
    lightning = Number(p.lightning ?? 45) / 100
  }
  const dropSize = (d: Drop) => size * (1 + (d.size - 1) * (0.55 + depth * 0.9))
  const leafStyle = String(p.leaf_style ?? 'mixed')
  const emberTint = color === '#cfd8ea' ? '#ff8e43' : color
  let snow: Shape[] | undefined, ash: Shape[] | undefined, leaves: Shape[] | undefined, embers: Shape[] | undefined
  const snowShapes = () => snow ??= weatherSprites('snow', color)
  const ashShapes = () => ash ??= weatherSprites('ash', key === 'ash' ? color : '#cfd8ea')
  const emberShapes = () => embers ??= weatherSprites('ember', emberTint)
  const leafShapes = () => leaves ??= weatherSprites('leaves', color, leafStyle)
  const random = rng(effect.id.split('').reduce((h, c) => h * 31 + c.charCodeAt(0), 7))
  const among = Boolean(options.among)
  const drops: Drop[] = []
  const marks: Mark[] = []
  let flash = 0, bolt: [number, number][] = [], branches: [number, number][][] = [], nextStrike = 2

  const blank = (): Drop => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, rot: 0, spin: 0, phase: 0, c: 0, age: 0, life: 1, on: 'ground', floor: 0 })
  /** Where a drop falling onto (x, y) lands: among the map's things, the ground under them. */
  const landingAt = (x: number, y: number): Landing => (options.surface ? options.surface.at(x, y, !among) : GROUND)
  /** A ground point (not a thing's top) behind a standing thing, above a world map: hidden. */
  const hiddenAt = (f: Frame, x: number, y: number, on: LandingKind) => !f.above && !among && on !== 'thing' && Boolean(options.surface?.hidden(x, y))
  /** A drop's height as drawn: seen from above, over what it lands on (so it falls onto its landing point). */
  const drawnZ = (f: Frame, d: Drop) => (f.above ? Math.max(0, d.z - d.floor) : d.z)

  /** A new drop over the view (first: anywhere in its fall). */
  const spawn = (d: Drop, f: Frame, first: boolean) => {
    const H = f.mh * kind.height
    d.age = 0
    d.phase = random() * 6.283
    d.c = Math.floor(random() * 6)
    d.rot = random() * 6.283
    d.spin = (random() - 0.5) * 4 * (0.4 + chaos)
    d.size = 0.6 + random() * 0.8
    d.on = 'ground'
    d.floor = 0
    if (kind.blown) {
      // low over the ground, from the windward side
      const dir = wind >= 0 ? 1 : -1
      d.vx = dir * f.mw * (0.25 + random() * 0.35) * (0.4 + Math.abs(wind))
      d.vy = (random() - 0.5) * f.mh * 0.02 * (1 + 3 * chaos)
      d.x = first ? f.left + random() * f.mw : dir > 0 ? f.left - f.mw * 0.1 : f.left + f.mw * 1.1
      d.y = f.top + random() * f.mh
      d.z = random() * H
      d.vz = 0
      d.life = 99
      return
    }
    if (kind.wander) {
      d.x = f.left + random() * f.mw
      d.y = f.top + random() * f.mh
      d.z = H * (0.2 + random())
      d.vx = d.vy = d.vz = 0
      d.life = 99
      return
    }
    const t = kind.fall[0] + random() * (kind.fall[1] - kind.fall[0])
    d.vz = H / t
    d.vx = wind * kind.drift * d.vz + (random() - 0.5) * chaos * d.vz * 0.25
    d.vy = Math.abs(wind) * kind.drift * d.vz * 0.15
    // where it lands: anywhere over the view (a margin for the wind), on what is there
    const gx = f.left - f.mw * 0.1 + random() * f.mw * 1.2, gy = f.top - f.mh * 0.05 + random() * f.mh * 1.15
    const landing = landingAt(gx, gy)
    d.on = landing.on
    d.floor = Math.min(landing.z, H * 0.85)
    const z = first ? d.floor + random() * (H - d.floor) : H * (0.9 + random() * 0.2)
    const ft = (z - d.floor) / d.vz
    d.x = gx - d.vx * ft
    d.y = gy - d.vy * ft
    d.z = z
    d.life = 99
  }

  const land = (d: Drop, f: Frame) => {
    // a ground mark behind a standing thing (above a world map) is hidden by it
    if (hiddenAt(f, d.x, d.y, d.on)) return
    for (const m of landingMarks(key, d.on, random())) {
      if (marks.length >= MAX_MARKS) return
      marks.push({ x: d.x, y: d.y, age: 0, life: m.life, size: dropSize(d) * (m.size ?? 1), kind: m.kind, rot: m.rot ? random() * 6.283 : d.rot,
        c: d.c, z: d.floor, vz: m.vz ?? 0 })
    }
  }

  const move = (d: Drop, f: Frame) => {
    const dt = f.dt * speed
    d.age += dt
    d.rot += d.spin * dt * (0.55 + chaos * 1.5)
    if (kind.blown) {
      const target = f.mw * (wind * 0.38 + d.vx / f.mw * 0.38)
      d.x += target * dt
      d.y += (d.vy + (key === 'wind' ? Math.sin(motion * 0.57 + d.phase) * f.mh * 0.04 * chaos : 0)) * dt
      if (random() < dt * 0.02 && key === 'sandstorm' && marks.length < MAX_MARKS) {
        marks.push({ x: d.x, y: d.y, age: 0, life: 1.6, size: dropSize(d), kind: 'dust', rot: 0, c: 0, z: 0, vz: 0 })
      }
      return d.x > f.left - f.mw * 0.15 && d.x < f.left + f.mw * 1.15
    }
    if (kind.wander) {
      const w = 0.6 + 2 * chaos
      d.x += Math.sin(motion * 0.5 + d.phase * 3) * f.mw * 0.012 * w * dt + wind * f.mw * 0.005 * dt
      d.y += Math.cos(motion * 0.6 + d.phase * 2) * f.mh * 0.012 * w * dt
      return true
    }
    // falling: snow, ash, leaves and embers sway and flutter
    let sway = 0
    if (key === 'snow' || key === 'ash' || key === 'leaves' || key === 'embers') {
      sway = Math.sin(motion * 1.04 + d.phase) * f.mw * 0.01 * (0.5 + 2 * chaos)
    }
    d.x += (d.vx * 0.35 + wind * kind.drift * d.vz * 0.65 + sway) * dt
    d.y += d.vy * dt
    d.z -= d.vz * dt
    if (d.z <= d.floor) {
      const landing = landingAt(d.x, d.y)
      d.floor = Math.min(landing.z, f.mh * kind.height * 0.85)
      d.on = landing.on
      if (d.z > d.floor) return true
      d.z = d.floor
      land(d, f)
      return false
    }
    return true
  }

  /** A jagged line from a to b (lightning). */
  const jagged = (ax: number, ay: number, bx: number, by: number, steps: number, wobble: number): [number, number][] => {
    const out: [number, number][] = [[ax, ay]]
    let x = ax
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      x = x + (bx - x) / (steps - i + 1) + (i < steps ? (random() - 0.5) * wobble : 0)
      const y = ay + (by - ay) * t
      out.push([i === steps ? bx : x, i === steps ? by : y])
    }
    return out
  }

  const strike = (f: Frame, k: number) => {
    if (f.seconds < nextStrike) return
    nextStrike = f.seconds + (2 + random() * (14 - 11 * k)) * (0.65 + 0.35 / lightning)
    flash = 1
    // onto the map: a ground point in view
    const gx = f.left + f.mw * (0.15 + random() * 0.7), gy = f.top + f.mh * (0.3 + random() * 0.6)
    const [ex, ey] = project(f, gx, gy, 0)
    branches = []
    if (f.above) {
      // seen from above: the bolt comes straight down at the point; its branches fork out along the ground
      bolt = []
      const n = 4 + Math.floor(random() * 3)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + random() * 0.8
        const len = (40 + random() * 70) * (0.6 + 0.4 * k)
        const [bx, by] = [ex + Math.cos(a) * len, ey + Math.sin(a) * len]
        const branch = jaggedPolar(ex, ey, bx, by, 6)
        branches.push(branch)
      }
    } else {
      // the bolt from the top of the screen down to it
      bolt = jagged(ex + (random() - 0.5) * f.view.w * 0.2, -10, ex, ey, 9 + Math.floor(random() * 5), 50)
    }
    marks.push({ x: gx, y: gy, age: 0, life: 1.2, size: 3, kind: 'glow', rot: 0, c: 0, z: 0, vz: 0 })
  }
  /** A jagged line out from (ax, ay) to (bx, by), wobbling sideways. */
  const jaggedPolar = (ax: number, ay: number, bx: number, by: number, steps: number): [number, number][] => {
    const dx = bx - ax, dy = by - ay
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    const out: [number, number][] = [[ax, ay]]
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const w = i < steps ? (random() - 0.5) * len * 0.25 : 0
      out.push([ax + dx * t + nx * w, ay + dy * t + ny * w])
    }
    return out
  }

  /** Under what falls slowly, its shadow on what it will land on: it sharpens as it nears it (it falls onto the map). */
  const drawShadows = (f: Frame) => {
    if (kind.blown || kind.wander || key === 'rain' || key === 'storm' || key === 'hail' || key === 'embers') return
    const c = f.ctx
    const H = f.mh * kind.height
    c.fillStyle = 'rgba(20, 16, 12, 1)'
    for (const d of drops) {
      const near = 1 - Math.min(1, (d.z - d.floor) / H)
      if (near < 0.15) continue
      const [x, y] = project(f, d.x, d.y, f.above ? 0 : d.floor)
      const r = (key === 'leaves' ? 5 : 3.5) * (0.7 + 0.6 * dropSize(d)) * (1.6 - near * 0.6)
      c.globalAlpha = Math.min(1, opacity * (0.16 * near * near))
      c.beginPath()
      c.ellipse(x, y, r, r * flat(f, 0.45), 0, 0, 6.283)
      c.fill()
    }
    c.globalAlpha = 1
  }

  const drawDrops = (f: Frame, k: number) => {
    const c = f.ctx
    if (key === 'rain' || key === 'storm' || key === 'hail') {
      // streaks toward their landing point
      const tail = (0.016 + 0.035 * length) * (key === 'hail' ? 0.5 : 1)
      c.lineCap = 'round'
      c.beginPath()
      for (const d of drops) {
        const z = drawnZ(f, d)
        const [x1, y1] = project(f, d.x, d.y, z)
        const [x0, y0] = project(f, d.x - d.vx * tail, d.y - d.vy * tail, z + d.vz * tail)
        c.moveTo(x0, y0)
        c.lineTo(x1, y1)
      }
      // a dark edge under the light streak: it reads on light maps and dark ones
      c.strokeStyle = hexA('#1e283c', 0.22 * opacity)
      c.lineWidth = 2.4 * Math.max(0.7, size)
      c.stroke()
      c.strokeStyle = hexA(color, (key === 'storm' ? 0.75 : 0.7) * opacity)
      c.lineWidth = (key === 'hail' ? 1 : 1.2) * Math.max(0.7, size)
      c.stroke()
      if (key === 'hail') {
        c.fillStyle = hexA(color, 0.95 * opacity)
        c.beginPath()
        for (const d of drops) {
          const [x, y, s] = project(f, d.x, d.y, drawnZ(f, d))
          const r = 1.6 * dropSize(d) * s
          c.moveTo(x + r, y)
          c.arc(x, y, r, 0, 6.283)
        }
        c.fill()
      }
      return
    }
    if (key === 'snow') {
      const list = snowShapes()
      c.globalAlpha = Math.min(1, opacity * 0.95)
      for (const d of drops) {
        const [x, y, s] = project(f, d.x, d.y, drawnZ(f, d))
        const r = (3.2 + 3.6 * dropSize(d)) * s
        c.drawImage(list[d.c % list.length], x - r, y - r, r * 2, r * 2)
      }
      c.globalAlpha = 1
      return
    }
    if (key === 'ash' || key === 'embers' || key === 'leaves') {
      const list = key === 'ash' ? ashShapes() : key === 'embers' ? emberShapes() : leafShapes()
      for (const d of drops) {
        const [x, y, s] = project(f, d.x, d.y, drawnZ(f, d))
        const r = (key === 'leaves' ? 8 : key === 'embers' ? 6 : 6.5) * (0.7 + 0.6 * dropSize(d)) * s
        if (key === 'embers') {
          const trail = 0.03 + length * 0.16
          const [tx, ty] = project(f, d.x - d.vx * trail, d.y - d.vy * trail, drawnZ(f, d) + d.vz * trail)
          const streak = c.createLinearGradient(tx, ty, x, y)
          streak.addColorStop(0, hexA(emberTint, 0))
          streak.addColorStop(1, hexA(emberTint, opacity * 0.51))
          c.strokeStyle = streak
          c.lineWidth = Math.max(0.6, r * 0.24)
          c.beginPath(); c.moveTo(tx, ty); c.lineTo(x, y); c.stroke()
        }
        c.save()
        c.globalAlpha = Math.min(1, opacity)
        c.translate(x, y)
        c.rotate(d.rot)
        c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(d.rot * 1.3 + d.phase))) // it flutters
        if (key === 'embers') c.globalAlpha = Math.min(1, opacity * (0.55 + 0.45 * Math.sin(motion * 11 + d.phase * 5) ** 2))
        c.drawImage(list[d.c % list.length], -r, -r, r * 2, r * 2)
        c.restore()
      }
      return
    }
    if (key === 'sandstorm') {
      c.fillStyle = hexA(color, (0.06 + 0.2 * k) * opacity)
      c.fillRect(0, 0, f.view.w, f.view.h) // the haze
      c.strokeStyle = hexA(color, 0.6 * opacity)
      c.lineWidth = 1.2 * size
      c.lineCap = 'round'
      c.beginPath()
      const tail = 0.01 + 0.05 * length
      for (const d of drops) {
        const [x1, y1] = project(f, d.x, d.y, d.z)
        const [x0, y0] = project(f, d.x - d.vx * tail, d.y - d.vy * tail, d.z)
        c.moveTo(x0, y0)
        c.lineTo(x1, y1)
      }
      c.stroke()
      return
    }
    if (key === 'wind') {
      c.strokeStyle = hexA(color, 0.18 * opacity)
      c.lineWidth = 1.2
      c.beginPath()
      for (const d of drops) {
        const len = f.mw * (0.05 + 0.1 * length) * dropSize(d)
        const bend = Math.sin(motion * 2 + d.phase) * f.mh * 0.01 * (1 + 4 * chaos)
        const [x0, y0] = project(f, d.x, d.y, d.z)
        const [xm, ym] = project(f, d.x - Math.sign(d.vx) * len / 2, d.y + bend, d.z)
        const [x1, y1] = project(f, d.x - Math.sign(d.vx) * len, d.y, d.z)
        c.moveTo(x0, y0)
        c.quadraticCurveTo(xm, ym, x1, y1)
      }
      c.stroke()
      return
    }
    if (key === 'fireflies') {
      const g = tint(glowShape(), color, 'glow')
      for (const d of drops) {
        const a = Math.max(0, Math.sin(motion * 1.4 + d.phase)) ** 2
        if (a < 0.02) continue
        const [x, y, s] = project(f, d.x, d.y, f.above ? 0 : d.z)
        const r = 9 * dropSize(d) * s
        c.globalAlpha = Math.min(1, opacity * a)
        c.drawImage(g, x - r, y - r, r * 2, r * 2)
      }
      c.globalAlpha = 1
    }
  }

  const drawMarks = (f: Frame) => {
    const c = f.ctx
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]
      m.age += f.dt
      if (m.age >= m.life) marks.splice(i, 1)
    }
    for (const m of marks) {
      const t = m.age / m.life
      if (m.kind === 'float') {
        // floating on the water: it drifts with the wind, bobbing
        m.x += wind * f.mw * 0.004 * f.dt
        m.y += Math.sin(f.seconds * 1.3 + m.rot) * f.mh * 0.0006 * f.dt
      }
      const [x, y] = project(f, m.x, m.y, f.above ? 0 : m.z)
      if (m.kind === 'splash') {
        // a ring on the ground (seen at an angle on world maps: flattened)
        const r = (2.5 + 6 * t) * (0.7 + 0.6 * m.size)
        c.beginPath()
        c.ellipse(x, y, r, r * flat(f, 0.42), 0, 0, 6.283)
        c.strokeStyle = `rgba(30, 40, 60, ${0.25 * (1 - t)})`
        c.lineWidth = 2
        c.stroke()
        c.strokeStyle = hexA(color, (0.8 * (1 - t)) * opacity)
        c.lineWidth = 1
        c.stroke()
      } else if (m.kind === 'ripple') {
        // rings spreading on the water, a second one after the first, fainter
        for (const [delay, strength] of [[0, 1], [0.28, 0.6]] as const) {
          const u = (t - delay) / (1 - delay)
          if (u <= 0) continue
          const r = (3 + 13 * u) * (0.6 + 0.7 * m.size)
          c.beginPath()
          c.ellipse(x, y, r, r * flat(f, 0.4), 0, 0, 6.283)
          c.strokeStyle = hexA(color, (0.55 * strength * (1 - u) ** 1.5) * opacity)
          c.lineWidth = 1.1
          c.stroke()
        }
      } else if (m.kind === 'droplet' || m.kind === 'spark' || m.kind === 'sprinkle') {
        // thrown out (and up, in the oblique view) from where it landed; sprinkles off a thing's top, smaller and quicker
        const reach = m.kind === 'sprinkle' ? 4.5 : 6
        const out = reach * t * (0.7 + 0.6 * m.size)
        const up = f.above ? 0 : (m.kind === 'sprinkle' ? 6 : 9) * t * (1 - t) * 2
        const s = f.above ? 1.6 * (1 + 0.5 * t * (1 - t)) : 1.6
        c.fillStyle = m.kind === 'spark' ? hexA('#ffd27a', 1 - t) : hexA(color, (m.kind === 'sprinkle' ? 0.85 : 0.7) * (1 - t))
        c.fillRect(x + Math.cos(m.rot) * out - s / 2, y + Math.sin(m.rot) * out * flat(f, 0.4) - up - s / 2, s, s)
      } else if (m.kind === 'bounce') {
        // up and down again; seen from above, toward the eye and back (bigger)
        const hop = (t * (1 - t)) * 4 * (0.6 + 0.4 * m.size) * Math.max(1, m.vz)
        c.fillStyle = hexA(color, (0.9 * (1 - t * t)) * opacity)
        c.beginPath()
        c.arc(x, f.above ? y : y - 14 * hop, 1.5 * m.size * (f.above ? 1 + 0.6 * hop : 1), 0, 6.283)
        c.fill()
      } else if (m.kind === 'steam') {
        // a hiss: a soft puff, rising (seen from above: spreading toward the eye) and fading
        const g = tint(glowShape(), '#e4e2de', 'steam')
        const r = (4 + 9 * t) * (0.7 + 0.5 * m.size)
        c.globalAlpha = Math.min(1, opacity * (0.45 * (1 - t)))
        c.drawImage(g, x - r, (f.above ? y : y - 12 * t) - r, r * 2, r * 2)
        c.globalAlpha = 1
      } else if (m.kind === 'flake') {
        // settled snow melts away
        const list = snowShapes()
        const r = (2.6 + 2.4 * m.size)
        c.globalAlpha = Math.min(1, opacity * (0.95 * (1 - t) ** 0.5))
        c.drawImage(list[0], x - r, y - r * flat(f, 0.6), r * 2, r * 2 * flat(f, 0.6))
        c.globalAlpha = 1
      } else if (m.kind === 'ash' || m.kind === 'leaf' || m.kind === 'float') {
        const ash = m.kind === 'ash' || (m.kind === 'float' && key === 'ash')
        const list = ash ? ashShapes() : leafShapes()
        const r = (ash ? 5 : 7.5) * (0.7 + 0.6 * m.size)
        c.save()
        c.translate(x, y)
        c.scale(1, flat(f, 0.5)) // lying on the ground
        c.rotate(m.rot + (m.kind === 'float' ? Math.sin(f.seconds * 0.7 + m.rot) * 0.3 : 0))
        c.globalAlpha = Math.min(1, opacity * (0.9 * Math.min(1, (1 - t) * 3)))
        c.drawImage(list[m.c % list.length], -r, -r, r * 2, r * 2)
        c.restore()
      } else if (m.kind === 'dust') {
        const r = (6 + 18 * t) * m.size
        c.fillStyle = hexA(color, (0.18 * (1 - t)) * opacity)
        c.beginPath()
        c.ellipse(x, f.above ? y : y - r * 0.3, r, r * flat(f, 0.5), 0, 0, 6.283)
        c.fill()
      } else if (m.kind === 'glow') {
        const g = tint(glowShape(), key === 'storm' ? '#dfe8ff' : '#ff9a3a', key === 'storm' ? 'bolt' : 'emberglow')
        const r = (key === 'storm' ? 60 : 8) * (1 - t * 0.5)
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = Math.min(1, opacity * ((1 - t) * (key === 'storm' ? 0.9 : 0.6)))
        c.drawImage(g, x - r, y - r * flat(f, 0.55), r * 2, r * 2 * flat(f, 0.55))
        c.globalAlpha = 1
        c.globalCompositeOperation = 'source-over'
      }
    }
  }

  const wanted = (f: Frame) =>
    Math.round(kind.density * intensityAt(effect, f.seconds) * Math.min(2.5, Math.max(0.2, (f.view.w * f.view.h) / (1600 * 900))))

  return {
    warm(f) {
      paramsAt(f.seconds)
      const want = wanted(f)
      while (drops.length < want) { const d = blank(); spawn(d, f, true); drops.push(d) }
      // what fell before lies where it landed, at every age
      if (key !== 'snow' && key !== 'ash' && key !== 'leaves') return
      const life = key === 'snow' ? 7.5 : key === 'ash' ? 6 : 6.5
      const count = Math.min(MAX_MARKS, want * life / ((kind.fall[0] + kind.fall[1]) / 2))
      for (let i = 0; i < count; i++) {
        const x = f.left + random() * f.mw, y = f.top + random() * f.mh
        const landing = landingAt(x, y)
        const [first] = landingMarks(key, landing.on, random())
        if (!first || first.kind === 'ripple' || first.kind === 'steam') continue
        if (hiddenAt(f, x, y, landing.on)) continue
        marks.push({ x, y, age: random() * first.life, life: first.life, size: (0.6 + random() * 0.8) * size,
          kind: first.kind, rot: random() * 6.283, c: Math.floor(random() * 6), z: landing.z, vz: 0 })
      }
    },
    frame(f, advance) {
      paramsAt(f.seconds)
      if (advance) motion += f.dt * speed
      const k = intensityAt(effect, f.seconds)
      const want = wanted(f)
      if (advance) {
        for (let i = 0; drops.length < want && i < Math.max(4, want / 25); i++) {
          const d = blank()
          spawn(d, f, true)
          drops.push(d)
        }
        if (drops.length > want) drops.length = want
        for (const d of drops) if (!move(d, f)) spawn(d, f, false)
      } else if (!drops.length) {
        for (let i = 0; i < want; i++) { const d = blank(); spawn(d, f, true); drops.push(d) }
      }
      if (!opacity) return
      const c = f.ctx
      drawShadows(f)
      if (kind.glow) c.globalCompositeOperation = 'lighter'
      drawDrops(f, k)
      c.globalCompositeOperation = 'source-over'
      if (advance || marks.length) drawMarks(advance ? f : { ...f, dt: 0 })
      // lightning lights the whole map: only from above it (a storm among the map's things has none)
      if (key === 'storm' && (!k || !lightning)) flash = 0
      if (key === 'storm' && advance && !among && k > 0 && lightning > 0) {
        strike(f, k)
        if (flash > 0.01) {
          c.fillStyle = `rgba(220, 230, 255, ${0.24 * flash * lightning * opacity})`
          c.fillRect(0, 0, f.view.w, f.view.h)
          if (flash > 0.5 && (bolt.length || branches.length)) {
            c.strokeStyle = `rgba(240, 245, 255, ${flash * lightning * opacity})`
            c.lineWidth = 2.2
            c.shadowColor = '#cfe0ff'
            c.shadowBlur = 18
            c.beginPath()
            bolt.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
            for (const branch of branches) branch.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
            c.stroke()
            c.shadowBlur = 0
          }
          flash *= Math.pow(0.02, f.dt)
        }
      }
    },
  }
}

/** Fog: banks drifting over the ground, in the map (seen from above: rounder patches). */
function fogLayer(effect: EfxEffect): Layer {
  const sample = paramSampler()
  const color = String(effect.params.color ?? '#d9dee8')
  const random = rng(effect.id.split('').reduce((h, c) => h * 31 + c.charCodeAt(0), 11))
  const banks: { x: number; y: number; w: number; c: number; phase: number }[] = []
  return {
    frame(f, advance) {
      const k = intensityAt(effect, f.seconds)
      const p = sample(effect, f.seconds)
      const speed = Number(p.speed ?? 25) / 100
      const size = Number(p.size ?? 50) / 100
      const opacity = Number(p.opacity ?? 65) / 100
      const ground = Number(p.ground ?? 40) / 100
      if (!k || !opacity) return
      const want = Math.round(4 + 12 * k)
      const widthOf = (b: { w: number }) => f.mw * (0.18 + 0.35 * size) * b.w
      const place = (b: { x: number; y: number; w: number }, first: boolean) => {
        b.w = 0.7 + random() * 0.6
        b.y = f.top + random() * f.mh * 1.1
        const width = widthOf(b)
        b.x = first ? f.left - width / 2 + random() * (f.mw + width) : speed >= 0 ? f.left - width / 2 : f.left + f.mw + width / 2
      }
      while (banks.length < want) {
        const b = { x: 0, y: 0, w: 0, c: Math.floor(random() * 3), phase: random() * 6.283 }
        place(b, true)
        banks.push(b)
      }
      if (banks.length > want) banks.length = want
      const list = fogShapes().map((s, i) => tint(s, color, `fog${i}`))
      const c = f.ctx
      for (const b of banks) {
        if (advance) b.x += speed * f.mw * 0.03 * f.dt
        // off the view (it panned, or drifted away): somewhere in view again
        const width = widthOf(b)
        if (b.x - width > f.left + f.mw * 1.2 || b.x + width < f.left - f.mw * 0.2 || b.y < f.top - f.mh * 0.3 || b.y > f.top + f.mh * 1.4) place(b, !advance)
        const [x, y] = project(f, b.x, b.y, 0)
        const w = widthOf(b) * f.view.s
        const h = w * (f.above ? 0.98 - 0.36 * ground : 0.55 - 0.35 * ground)
        c.globalAlpha = Math.min(1, opacity * Math.min(1, k * 5) * (0.55 + 0.45 * k) * (0.85 + 0.15 * Math.sin(f.seconds * 0.2 + b.phase)))
        c.drawImage(list[b.c], x - w / 2, y - h * (f.above ? 0.5 : 0.65), w, h)
      }
      c.globalAlpha = 1
    },
  }
}

/** A map weather's layer: its `weather` and `fog` effects, in order. */
export class MapWeatherSim {
  private layers: Layer[]
  private toWarm: boolean
  private above: boolean
  private options: WeatherOptions

  /** `warm`: it starts as if it had been going for a while (a map opened in the rain); otherwise it sets in gently (the
   *  DM changed the weather). */
  constructor(effects: EfxEffect[], options: WeatherOptions | boolean = {}) {
    this.options = typeof options === 'boolean' ? { warm: options } : { ...options }
    this.layers = effects.filter((e) => MAP_WEATHER_KINDS.has(e.kind)).map((e) => (e.kind === 'fog' ? fogLayer(e) : weatherLayer(e, this.options)))
    this.toWarm = Boolean(this.options.warm)
    this.above = this.options.perspective === 'top'
  }

  get empty() { return !this.layers.length }

  /** What it falls onto from now on (the painting changed: what's falling goes on). */
  set surface(surface: WeatherSurface | null) { this.options.surface = surface }

  /** Draws a frame into the box's context (its transform: box px); `advance`: time goes on (animated maps); `clear`:
   *  wipe the box first (false: over what's there, a layer under it). */
  frame(ctx: CanvasRenderingContext2D, view: WeatherView, seconds: number, dt: number, advance: boolean, clear = true) {
    const s = Math.max(0.0001, view.s)
    const mw = view.w / s, mh = view.h / s
    const left = -view.x / s, top = -view.y / s
    const f: Frame = { ctx, view, left, top, mw, mh, cx: left + mw / 2, cy: top + mh / 2, depth: Math.max(mw, mh) * 1.6,
      seconds, dt: Math.min(0.1, dt), above: this.above }
    if (this.toWarm) {
      this.toWarm = false
      for (const layer of this.layers) layer.warm?.(f)
    }
    if (clear) ctx.clearRect(0, 0, view.w, view.h)
    for (const layer of this.layers) layer.frame(f, advance)
  }
}
