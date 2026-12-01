import { hexA, mixHex, noise1, rng } from '../random'
import { fixedNumber, numericRange, type NumericRange } from '../variation'
import { str, type EffectEnv } from './types'

export type Profile = (x: number) => number
type Params = EffectEnv['params']
interface Tree {
  x: number; y: number; height: number; width: number; phase: number; shape: string
  shade: string; highlight: string; crown: Path2D
}
interface WindowLight { x: number; y: number; threshold: number }
interface Building { x: number; y: number; width: number; height: number; roof: Path2D; lamps: WindowLight[] }
interface SceneryLayer { depth: number; draw: (ctx: CanvasRenderingContext2D, frame: SceneryFrame) => void }
interface SceneryFrame { width: number; height: number; bank: number; wind: number; clock: number; lights: number }
interface Palette { color: string; haze: string }
const species = ['pine', 'broadleaf', 'birch', 'cypress', 'palms']

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => { const v = clamp(x); return v * v * (3 - 2 * v) }
export const layerCount = (value: unknown, fallback: number) => Math.max(1, Math.min(6, Math.round(fixedNumber(value, fallback))))

/** Endpoints describe the back and front of the composition. One layer uses their midpoint. */
export function byDepth(value: unknown, fallback: number, index: number, count: number) {
  const range = numericRange(value)
  if (!range) return fixedNumber(value, fallback)
  const t = count > 1 ? index / (count - 1) : 0.5
  return range[0] + (range[1] - range[0]) * t
}

export function inSpread(x: number, spread: NumericRange, inverse: boolean) {
  const [lo, hi] = spread
  if (lo === hi && inverse) return true
  const inside = x * 100 >= lo && x * 100 <= hi
  return inverse ? !inside : inside
}

function spreadRange(value: unknown): NumericRange {
  const fixed = fixedNumber(value, -1)
  return numericRange(value) ?? (fixed >= 0 ? [fixed, fixed] : [0, 100])
}

function crown(shape: string): Path2D {
  const p = new Path2D()
  if (shape === 'pine') {
    p.moveTo(0, -1)
    for (let i = 0; i < 4; i++) {
      const y = -0.82 + i * 0.166, x = 0.46 + i * 0.17
      p.quadraticCurveTo(x * 0.23, y - 0.06, x, y + 0.094)
      p.lineTo(x * 0.56, y + 0.074)
    }
    p.quadraticCurveTo(0, -0.02, -0.88, -0.225)
    for (let i = 3; i >= 0; i--) {
      const y = -0.82 + i * 0.166, x = 0.43 + i * 0.16
      p.lineTo(-x * 0.68, y + 0.095)
      p.quadraticCurveTo(-x * 0.63, y + 0.022, -x, y + 0.026)
    }
  } else if (shape === 'palms') {
    for (let i = -3; i <= 3; i++) {
      p.moveTo(0, -0.84)
      p.quadraticCurveTo(i * 0.33, -1.27 + Math.abs(i) * 0.04, i * 0.43, -0.73 + Math.abs(i) * 0.055)
      p.quadraticCurveTo(i * 0.22, -0.93, 0, -0.79)
    }
  } else if (shape === 'cypress') {
    p.moveTo(0, -1)
    p.bezierCurveTo(0.48, -0.99, 0.91, -0.43, 0.55, -0.18)
    p.bezierCurveTo(0.27, -0.04, -0.45, -0.06, -0.58, -0.24)
    p.bezierCurveTo(-0.84, -0.56, -0.29, -0.99, 0, -1)
  } else {
    p.moveTo(-0.92, -0.46)
    p.bezierCurveTo(-1.22, -0.74, -0.75, -0.88, -0.48, -0.84)
    p.bezierCurveTo(-0.55, -1.04, 0.24, -1.1, 0.44, -0.89)
    p.bezierCurveTo(0.95, -1.02, 1.19, -0.68, 0.88, -0.55)
    p.bezierCurveTo(1.02, -0.33, 0.54, -0.26, 0.19, -0.39)
    p.bezierCurveTo(-0.16, -0.24, -0.69, -0.27, -0.71, -0.44)
  }
  p.closePath()
  return p
}

function forest(params: Params, seed: number, aspect: number, shore: Profile, river: boolean, hasHills: boolean,
  palette: Palette): SceneryLayer[] {
  const count = layerCount(params.tree_layers, 3)
  const density = fixedNumber(params.tree_density, 55) / 100
  const limits = spreadRange(params.tree_spread)
  const inverse = Boolean(params.tree_inverse_spread)
  const style = str(params.forest_style, 'pine')
  const crowns = new Map(species.map((name) => [name, crown(name)]))
  return Array.from({ length: count }, (_, index) => {
    const depth = count === 1 ? 1 : index / (count - 1)
    const size = byDepth(params.tree_size, 50, index, count) / 100
    const random = rng(seed * 13 + 9 + index * 181)
    const trees: Tree[] = []
    for (let x = 0.008; x < 1; x += (0.012 + random() * 0.022) / Math.min(3, Math.max(0.52, aspect))) {
      const height = (0.077 + random() * 0.13) * (0.50 + depth * 0.50) * (0.5 + size * 1.45)
      const shape = style === 'mixed' ? species[Math.floor(random() * species.length)] : style
      const breadth = shape === 'broadleaf' ? 0.64 : shape === 'palms' ? 0.52 : 0.32
      const width = height * breadth * (0.8 + random() * 0.61)
      const phase = random() * 6.283, threshold = random()
      const shade = mixHex(palette.color, palette.haze, (1 - depth) * 0.64 + random() * 0.10)
      if (threshold >= density || !inSpread(x, limits, inverse) || (river && Math.abs(x - 0.52) < 0.058 + depth * 0.023)) continue
      const y = shore(x) * (hasHills ? 0.34 + 0.51 * (1 - depth) : 0.55) - (1 - depth) * 0.046
      trees.push({ x, y, height, width, phase, shape, shade, highlight: mixHex(shade, palette.haze, 0.31),
        crown: crowns.get(shape) ?? crowns.get('pine')! })
    }
    return {
      depth,
      draw(ctx, f) {
        for (const tree of trees) {
          const x = tree.x * f.width, y = f.bank + tree.y * f.height, height = tree.height * f.height
          const sway = (Math.sin(f.clock * 1.07 + tree.x * 12) * 0.64 + Math.sin(f.clock * 1.82 + tree.phase) * 0.36) * f.wind
          const lean = sway * (tree.shape === 'palms' ? 0.20 : 0.115)
          ctx.save()
          ctx.fillStyle = tree.shape === 'birch' ? tree.highlight : tree.shade
          ctx.beginPath()
          ctx.moveTo(x - height * 0.029, y)
          ctx.quadraticCurveTo(x - height * 0.026, y - height * 0.45, x + lean * height * 0.8, y - height * 0.9)
          ctx.quadraticCurveTo(x + height * 0.015, y - height * 0.45, x + height * 0.032, y)
          ctx.fill()
          ctx.fillStyle = tree.shade
          ctx.transform(tree.width * f.height, 0, -lean * height, height, x, y)
          ctx.fill(tree.crown)
          ctx.translate(-0.105, -0.065)
          ctx.scale(0.77, 0.88)
          ctx.fillStyle = tree.highlight
          ctx.globalAlpha = tree.shape === 'palms' ? 0.31 : 0.52
          ctx.fill(tree.crown)
          ctx.restore()
        }
      },
    }
  })
}

function roofPath(style: string, width: number, height: number, random: () => number) {
  const roof = new Path2D()
  if (style === 'castle' || style === 'ruins') {
    for (let i = 0; i < 4; i++) {
      if (style === 'castle' || random() >= 0.35) roof.rect((i * 0.27 - 0.5) * width, -width * 0.35, width * 0.19, width * 0.35)
    }
  }
  if (style === 'pagoda') {
    for (let i = 0; i < 3; i++) {
      const y = i * height * 0.29, span = width * (0.36 + i * 0.14)
      roof.moveTo(-span * 1.7, y)
      roof.quadraticCurveTo(-span * 0.47, y - width * 0.19, 0, y - width * 0.63)
      roof.quadraticCurveTo(span * 0.62, y - width * 0.14, span * 1.7, y)
      roof.closePath()
    }
  }
  if (style === 'village' || ((style === 'castle' || style === 'city') && random() < 0.24)) {
    roof.moveTo(-width * 0.65, 0)
    roof.lineTo(-width * 0.15, -width * (style === 'castle' ? 1.1 : 0.58))
    roof.lineTo(width * 0.62, 0)
    roof.closePath()
  }
  return roof
}

function bloomSprite(color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  glow.addColorStop(0, hexA(color, 0.44))
  glow.addColorStop(0.28, hexA(color, 0.28))
  glow.addColorStop(0.70, hexA(color, 0.07))
  glow.addColorStop(1, hexA(color, 0))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 96, 96)
  return canvas
}

function settlements(params: Params, seed: number, aspect: number, shore: Profile, river: boolean, palette: Palette): SceneryLayer[] {
  const count = layerCount(params.building_layers, 2)
  const density = fixedNumber(params.building_density, 48) / 100
  const limits = spreadRange(params.building_spread)
  const inverse = Boolean(params.building_inverse_spread)
  const style = str(params.building_style, 'village')
  const color = str(params.window_color, '#ffbd72')
  const highlight = mixHex(color, '#fff2d7', 0.38)
  const bloom = params.window_bloom !== false ? bloomSprite(color) : null
  const bins = Math.round(Math.min(2.5, Math.max(0.65, aspect)) * (style === 'city' ? 45 : 29))

  return Array.from({ length: count }, (_, index) => {
    const depth = count === 1 ? 0.89 : index / (count - 1) * 0.89
    const size = byDepth(params.building_size, 100, index, count) / 100 * (0.54 + depth * 0.51)
    const district = noise1(seed + 711 + index * 67)
    const facade = mixHex(palette.color, palette.haze, 0.15 + (1 - depth) * 0.57)
    const wall = mixHex(facade, palette.haze, 0.22)
    const roofColor = mixHex(palette.color, palette.haze, (1 - depth) * 0.48)
    const buildings: Building[] = []
    for (let i = 0; i < bins; i++) {
      const random = rng(seed + 917 + index * 269 + i * 3359)
      const x = (i + 0.16 + random() * 0.68) / bins
      const clustered = 0.49 + 0.88 * district(x * (style === 'city' ? 4.3 : 7.1))
      if (random() > density * clustered || !inSpread(x, limits, inverse) || (river && Math.abs(x - 0.52) < 0.088)) continue
      const width = (0.026 + 0.051 * random()) * size
      const height = (0.045 + random() ** 1.7 * (style === 'city' ? 0.37 : style === 'castle' ? 0.32 : style === 'pagoda' ? 0.25 : 0.14)) * size
      const y = shore(x) * (0.79 - depth * 0.49) - (1 - depth) * 0.061
      const roof = roofPath(style, width, height, random)
      const lamps: WindowLight[] = []
      const columns = style === 'city' ? 3 : 2
      const floors = Math.max(1, Math.round(height / (0.031 * size)) - 1)
      for (let floor = 0; floor < floors; floor++) {
        for (let column = 1; column <= columns; column++) {
          if (style === 'ruins' && random() < 0.67) continue
          lamps.push({ x: width * (-0.5 + column / (columns + 1)), y: height * (0.13 + 0.74 * (floor + 0.5) / floors), threshold: random() })
        }
      }
      buildings.push({ x, y, width, height, roof, lamps })
    }
    return {
      depth,
      draw(ctx, f) {
        for (const item of buildings) {
          const x = item.x * f.width, y = f.bank + (item.y - item.height) * f.height
          const width = item.width * f.height
          ctx.save()
          ctx.translate(x, y)
          ctx.scale(f.height, f.height)
          if (bloom && item.lamps.length && f.lights > 0) {
            const lit = item.lamps.reduce((sum, lamp) => sum + smooth((f.lights - lamp.threshold) * 9), 0) / item.lamps.length
            const radius = Math.max(item.width * 1.8, item.height * 0.48)
            ctx.globalAlpha = lit * (0.74 + (1 - depth) * 0.26)
            ctx.drawImage(bloom, -radius * 1.9, item.height * 0.65 - radius * 0.66, radius * 3.8, radius * 1.32)
            ctx.globalAlpha = 1
          }
          ctx.fillStyle = facade
          ctx.fillRect(-item.width * 0.5, 0, item.width, item.height)
          ctx.fillStyle = wall
          ctx.fillRect(-item.width * 0.5, 0, item.width * 0.34, item.height)
          ctx.fillStyle = roofColor
          ctx.fill(item.roof)
          if (f.lights > 0) {
            const radius = Math.min(item.width * 0.092, Math.max(width * 0.055, 0.7) / f.height)
            const lightH = Math.min(item.height * 0.20, radius * 1.8)
            for (const lamp of item.lamps) {
              const strength = smooth((f.lights - lamp.threshold) * 9)
              if (strength < 0.01) continue
              if (bloom) {
                ctx.globalAlpha = strength * 0.76
                ctx.drawImage(bloom, lamp.x - radius * 3, lamp.y - radius * 2, radius * 6, radius * 6)
              }
              ctx.globalAlpha = strength * (0.64 + 0.36 * depth)
              ctx.fillStyle = highlight
              ctx.fillRect(lamp.x - radius * 0.5, lamp.y, radius, lightH)
            }
          }
          ctx.restore()
        }
      },
    }
  })
}

export function landscapeScenery(params: Params, seed: number, aspect: number, shore: Profile, river: boolean, hasHills: boolean,
  ground: Palette) {
  const palette = (kind: 'forest' | 'building') => ({
    color: str(params[`${kind}_color`], ground.color), haze: str(params[`${kind}_haze`], ground.haze),
  })
  return [
    ...(params.buildings ? settlements(params, seed, aspect, shore, river, palette('building')) : []),
    ...(params.forest ? forest(params, seed, aspect, shore, river, hasHills, palette('forest')) : []),
  ].sort((a, b) => a.depth - b.depth)
}
