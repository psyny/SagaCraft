import { hexA, mixHex, noise1, rng } from '../random'
import { num, str, type EffectFactory } from './types'
import { waterSurface } from './water'

type Point = [number, number]
type Profile = (x: number) => number
interface Tree { x: number; y: number; h: number; w: number; phase: number; threshold: number; shape: string; shade: string; highlight: string }
interface WindowLight { x: number; y: number; r: number; threshold: number }

const between = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => { const v = between(x); return v * v * (3 - 2 * v) }

function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.closePath()
  ctx.fill()
}

function mountain(seed: number, style: string, pass: number, valley: boolean): Profile {
  const n = noise1(seed + 37 * pass)
  const detail = noise1(seed + 106 + 23 * pass)
  const lower = 0.19 + pass * 0.13
  const frequency = style === 'karst' ? 7.6 : 3.8 + pass * 0.63
  return (x) => {
    const p = x * frequency + pass * 3.81
    const ridge = 1 - Math.abs(n(p + detail(p * 2) * 0.18) * 2 - 1)
    let shape = ridge ** 2.4 * 0.58 + n(p * 0.6 + 10) * 0.38
    if (style === 'mesa') shape = Math.min(0.76, (0.8 * n(p) + 0.2 * detail(p * 2)) ** 0.56)
    if (style === 'karst') shape = n(p + detail(p * 2.1) * 0.07) ** 2.9
    if (style === 'volcanic') {
      const center = 0.28 + n(41 + pass) * 0.45
      const cone = 1 - Math.abs(x - center) * (2.5 + pass * 0.45)
      shape = Math.max(0.12 + 0.32 * ridge, Math.min(0.75, cone) - 0.025 * detail(p * 7))
    }
    const cut = valley ? 1 - 0.81 * Math.exp(-((x - 0.52) ** 2) / (0.022 + pass * 0.013)) : 1
    return -(lower + shape * (0.91 - pass * 0.068)) * cut - detail(p * 11) * 0.021
  }
}

function hills(seed: number, style: string, pass: number, valley: boolean): Profile {
  const n = noise1(seed + 127 + pass)
  return (x) => {
    const p = x * (3 + pass) + 3.2 * pass
    const swell = n(p) * 0.74 + n(p * 2.3 + 19) * 0.26
    const shape = style === 'dunes' ? 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(p * 1.8 + swell * 1.9)) ** 2 :
      0.11 + swell * (style === 'moor' ? 0.21 : 0.28)
    return -shape * (valley ? 1 - 0.88 * Math.exp(-((x - 0.52) ** 2) / 0.051) : 1)
  }
}

function treesFor(seed: number, aspect: number, style: string, shore: Profile, river: boolean, hasHills: boolean,
  color: string, haze: string): Tree[] {
  const rand = rng(seed * 13 + 9)
  const species = ['pine', 'broadleaf', 'birch', 'cypress', 'palms']
  const shades = [0, 0.11, 0.23, 0.36].map((f) => mixHex(color, haze, f))
  const highlights = shades.map((shade) => mixHex(shade, haze, 0.31))
  const trees: Tree[] = []
  for (let depth = 2; depth >= 0; depth--) {
    for (let x = -0.025; x < 1.025; x += (0.013 + rand() * 0.021) / aspect) {
      const h = (0.08 + rand() * 0.12) * (1 - depth * 0.25)
      const shape = style === 'mixed' ? species[Math.floor(rand() * species.length)] : style
      const spread = shape === 'broadleaf' ? 0.64 : shape === 'palms' ? 0.5 : 0.31
      const y = shore(x) * (hasHills ? 0.34 + 0.26 * depth : 0.55) - depth * 0.014
      if (!river || Math.abs(x - 0.52) > 0.068 + (2 - depth) * 0.014) {
        const width = h * spread * (0.8 + rand() * 0.53)
        const phase = rand() * 6.283, threshold = rand(), shade = depth + Number(rand() > 0.6)
        trees.push({ x, y, h, w: width, phase, threshold, shape, shade: shades[shade], highlight: highlights[shade] })
      }
    }
  }
  return trees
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

function settlement(ctx: CanvasRenderingContext2D, seed: number, style: string, aspect: number, shore: Profile,
  color: string, haze: string, river: boolean): WindowLight[] {
  const random = rng(seed + 917)
  const windows: WindowLight[] = []
  const fill = mixHex(color, haze, 0.22), roof = mixHex(color, haze, 0.13), wall = mixHex(color, haze, 0.32)
  const centers = style === 'city' ? [0.24, 0.43, 0.68] : [0.25 + random() * 0.11, 0.73 + random() * 0.08]
  const count = style === 'city' ? 19 : style === 'castle' ? 7 : 10
  for (const center of centers) {
    for (let i = 0; i < count; i++) {
      const x = center + (random() - 0.5) * (style === 'city' ? 0.26 : 0.21)
      if (river && Math.abs(x - 0.52) < 0.13) continue
      const base = shore(x) * 0.68
      const w = (0.028 + 0.045 * random()) / aspect
      const h = (0.033 + random() ** 1.6 * (style === 'city' ? 0.36 : style === 'castle' ? 0.31 : style === 'pagoda' ? 0.27 : 0.14))
      const top = base - h, left = x - w / 2
      ctx.fillStyle = fill
      ctx.fillRect(left, top, w, h)
      ctx.fillStyle = wall
      ctx.fillRect(left, top, w * 0.34, h)
      if (style === 'castle' || style === 'ruins') {
        for (let j = 0; j < 4; j++) {
          if (style === 'ruins' && random() < 0.37) continue
          ctx.fillStyle = roof
          ctx.fillRect(left + j * w * 0.27, top - w * aspect * 0.35, w * 0.19, w * aspect * 0.35)
        }
      }
      if (style === 'pagoda') {
        for (let j = 0; j < 3; j++) {
          const y = top + j * h * 0.29, span = w * (0.36 + j * 0.14)
          polygon(ctx, [[x - span * 1.7, y], [x - span * 0.55, y - 0.015], [x, y - 0.043],
            [x + span * 0.54, y - 0.014], [x + span * 1.7, y]], roof)
        }
      }
      if (style === 'village' || (style === 'castle' && i % 3 === 1) || (style === 'city' && random() < 0.24)) {
        polygon(ctx, [[left - w * 0.15, top], [x - w * 0.15, top - w * aspect * (style === 'castle' ? 1.11 : 0.58)],
          [left + w * 1.12, top]], roof)
      }
      for (let y = top + 0.018; y < base - 0.012; y += 0.027) {
        for (let u = 1; u <= (style === 'city' ? 3 : 2); u++) {
          windows.push({ x: left + u * w * (style === 'city' ? 0.23 : 0.32), y, r: w * 0.085, threshold: random() })
        }
      }
    }
  }
  return windows
}

export const landscape: EffectFactory = ({ canvas, params }) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const seed = Math.round(num(params.seed, 7))
  const color = str(params.color, '#151826'), haze = str(params.haze, '#55618a')
  const tint = str(params.water_color, '#547c91'), light = mixHex(haze, '#cae3ea', 0.66)
  const scale = Math.min(1.5, window.devicePixelRatio || 1)
  const back = document.createElement('canvas'), facets = document.createElement('canvas')
  const scene = document.createElement('canvas')
  const b = back.getContext('2d')!, f = facets.getContext('2d')!, s = scene.getContext('2d')!
  const lake = Boolean(params.water)
  const river = lake && params.water_style === 'river'
  const falls = Boolean(params.waterfalls)
  const valley = Boolean(params.valley) || river
  const water = lake || falls ? waterSurface(tint, light) : null
  const mountainStyle = str(params.mountain_style, 'alpine'), hillStyle = str(params.hill_style, 'rolling')
  const hasHills = Boolean(params.hills) || valley
  const shore = hasHills ? hills(seed, hillStyle, 2, valley) : (x: number) => -0.008 - 0.011 * Math.sin(x * 14)
  const profiles = [0, 1, 2].map((depth) => mountain(seed, mountainStyle, depth, valley))
  const crowns = new Map(['pine', 'broadleaf', 'birch', 'cypress', 'palms'].map((kind) => [kind, crown(kind)]))
  let w = 1, h = 1, trees: Tree[] = [], windows: WindowLight[] = [], clock = 0, cascade = 0
  const fallX = river ? 0.505 : 0.24 + rng(seed + 47)() * 0.47
  const fallTop = params.mountains ? profiles[2](fallX - 0.027) * 0.87 - 0.05 : hasHills ? shore(fallX) - 0.13 : -0.44
  const sceneH = () => Math.round(h * 1.18 * scale)

  function build(width: number, height: number) {
    w = width; h = height
    const aspect = w / h
    water?.resize(w, h)
    for (const c of [back, facets]) { c.width = Math.round(w * scale); c.height = sceneH() }
    scene.width = Math.round(w * scale)
    scene.height = Math.round(h * scale)
    const margin = 1.09
    for (const c of [b, f]) c.setTransform(back.width, 0, 0, h * scale, 0, margin * h * scale)

    const ridge = (profile: Profile, top: string, base: string) => {
      const paint = b.createLinearGradient(0, -0.95, 0, 0.025)
      paint.addColorStop(0, top)
      paint.addColorStop(0.59, top)
      paint.addColorStop(1, base)
      b.fillStyle = paint
      b.beginPath()
      b.moveTo(0, 0.06)
      for (let i = 0; i <= 350; i++) b.lineTo(i / 350, profile(i / 350))
      b.lineTo(1, 0.06)
      b.closePath()
      b.fill()
    }
    const nr = rng(seed * 247)
    if (params.mountains) profiles.forEach((profile, depth) => {
      const air = 0.82 - depth * 0.24
      const base = mixHex(color, haze, air)
      const glow = mixHex(haze, '#b5bbc9', air * 0.32)
      ridge(profile, mixHex(base, glow, 0.28), mixHex(base, haze, 0.15))
      if (mountainStyle === 'alpine') {
        const snowline = noise1(seed + 345 + depth * 7)
        const height = -0.63 + depth * 0.094
        const edge = (x: number) => {
          const y = profile(x)
          const belt = height + (snowline(x * 17 + 2) - 0.5) * 0.16
          return y + Math.max(0, (belt - y) * (0.54 + 0.46 * snowline(x * 65)))
        }
        b.fillStyle = hexA(light, 0.31 + depth * 0.047)
        b.beginPath()
        b.moveTo(0, profile(0))
        for (let i = 1; i <= 350; i++) b.lineTo(i / 350, profile(i / 350))
        for (let i = 350; i >= 0; i--) b.lineTo(i / 350, edge(i / 350))
        b.closePath()
        b.fill()
      }
      if (depth < 2) noiseBrush(profile, 100, 0.055, 0.077)
    })
    if (hasHills) for (let j = 0; j < 3; j++) {
      const profile = hills(seed, hillStyle, j, valley)
      ridge(profile, mixHex(color, haze, 0.56 - j * 0.15), mixHex(color, haze, 0.45 - j * 0.14))
      noiseBrush(profile, 130, hillStyle === 'dunes' ? 0.17 : 0.085, 0.135)
    }
    if (falls && !params.mountains && !hasHills) {
      ridge((x) => -0.47 * Math.exp(-((x - fallX) ** 2) / 0.009) - 0.025, mixHex(color, haze, 0.48), color)
    }
    if (params.mountains) noiseBrush(profiles[2], 140, 0.074, 0.19)
    if (river) noiseBrush(shore, 340, 0.073, 0.43)
    if (!lake || river) ridge(shore, mixHex(color, haze, 0.16), color)
    trees = params.forest ? treesFor(seed, Math.max(0.54, aspect), str(params.forest_style, 'pine'), shore, river, hasHills, color, haze) : []
    windows = params.buildings ? settlement(b, seed, str(params.building_style, 'village'), aspect, shore, color, haze, river) : []

    function noiseBrush(profile: Profile, count: number, span: number, spread: number) {
      for (let i = 0; i < count; i++) {
        const x = nr(), drift = nr() * spread, y = profile(x) + drift
        const width = (0.04 + nr() ** 1.8) * span
        const rise = (nr() - 0.46) * 0.038
        const tone = nr() < 0.54 ? light : color
        f.lineWidth = 0.001 + nr() * 0.0024
        f.strokeStyle = hexA(tone, 0.07 + nr() * 0.17)
        f.beginPath()
        f.moveTo(x, y)
        f.quadraticCurveTo(x + width * 0.47, y + rise, x + width, y + (profile(x + width) - profile(x)) * 0.58 + rise)
        f.stroke()
      }
    }
  }

  function drawFalls(c: CanvasRenderingContext2D, top: number, base: number, current: number) {
    const x = fallX * w, length = base - top
    if (length <= 2) return
    const width = Math.min(w * 0.056, h * 0.11)
    const cliff = mixHex(color, haze, 0.36)
    polygon(c, [[x - width * 1.47, base], [x - width * 1.08, top + length * 0.37],
      [x - width * 0.54, top + 1], [x - width * 0.1, top - 3], [x + width * 0.62, top + 2],
      [x + width * 0.9, top + length * 0.34], [x + width * 1.5, base]], cliff)
    polygon(c, [[x - width * 0.54, top + 1], [x - width * 0.14, top + 3], [x - width * 0.66, base],
      [x - width * 1.18, base], [x - width * 0.69, top + length * 0.49]], mixHex(cliff, haze, 0.19))
    const sheet = c.createLinearGradient(x - width, 0, x + width, 0)
    sheet.addColorStop(0, hexA(tint, 0.38))
    sheet.addColorStop(0.48, hexA(light, 0.77))
    sheet.addColorStop(0.69, hexA('#ebffff', 0.67))
    sheet.addColorStop(1, hexA(tint, 0.17))
    c.fillStyle = sheet
    c.beginPath()
    c.moveTo(x - width * 0.33, top + 1)
    c.quadraticCurveTo(x - width * 0.38, top + length * 0.47, x - width * 0.60, base)
    c.quadraticCurveTo(x - width * 0.08, base + width * 0.17, x + width * 0.49, base)
    c.quadraticCurveTo(x + width * 0.22, top + length * 0.37, x + width * 0.30, top + 1)
    c.closePath()
    c.fill()
    for (let i = 0; i < 31; i++) {
      const phase = (i * 0.618 + cascade * (0.38 + (i % 4) * 0.071)) % 1
      const y = top + phase * length
      const grain = Math.sin(i * 57.87) * width * (0.18 + phase * 0.22)
      c.strokeStyle = hexA(light, Math.sin(phase * Math.PI) * (0.2 + (i % 5) * 0.09))
      c.lineWidth = 0.5 + (i % 4) * 0.55
      c.beginPath()
      c.moveTo(x + grain, y)
      c.lineTo(x + grain * 1.18, Math.min(base, y + 6 + phase * (21 + current * 12)))
      c.stroke()
    }
    const mist = c.createRadialGradient(x, base - width * 0.18, 0, x, base - width * 0.18, width * 2.3)
    mist.addColorStop(0, hexA(light, 0.48))
    mist.addColorStop(1, hexA(light, 0))
    c.save()
    c.translate(x, base)
    c.scale(1, 0.29)
    c.translate(-x, -base)
    c.fillStyle = mist
    c.fillRect(x - width * 2.5, base - width * 2.8, width * 5, width * 5)
    c.restore()
    for (let i = 0; i < 4; i++) {
      const t = (i * 0.25 + cascade * 0.18) % 1
      c.strokeStyle = hexA(light, 0.42 * Math.sin(t * Math.PI))
      c.lineWidth = Math.max(0.6, width * 0.021)
      c.beginPath()
      c.ellipse(x, base + t * width * 0.16, width * (0.36 + t * 0.83), width * (0.03 + t * 0.11), 0, 0, Math.PI)
      c.stroke()
    }
  }

  return {
    scale,
    resize: build,
    frame(_seconds, wind, dt) {
      clock += dt
      const height = num(params.height, 45) / 100
      const density = num(params.tree_density, 55) / 100, treeSize = num(params.tree_size, 50) / 100
      const current = num(params.water_motion, 30) / 100
      const roughness = num(params.roughness, 35) / 100
      const relief = num(params.relief, 55) / 100
      const lit = num(params.windows, 45) / 100
      const level = num(params.water_level, 16) / 100
      const bank = h * (lake ? 1 - (river ? level * 1.45 : level) : falls ? 0.94 : 1.002)
      const tall = h * height
      cascade += dt * current * 2.5
      s.setTransform(scale, 0, 0, scale, 0, 0)
      s.clearRect(0, 0, w, h)
      if (river || !lake) {
        if (river) {
          const foreground = s.createLinearGradient(0, bank, 0, h)
          foreground.addColorStop(0, mixHex(color, haze, 0.15))
          foreground.addColorStop(1, mixHex(color, '#0b111f', 0.48))
          s.fillStyle = foreground
        } else s.fillStyle = color
        s.fillRect(0, bank, w, h - bank)
      }
      s.drawImage(back, 0, bank - 1.09 * tall, w, 1.18 * tall)
      s.globalAlpha = relief
      s.drawImage(facets, 0, bank - 1.09 * tall, w, 1.18 * tall)
      s.globalAlpha = 1
      for (const lamp of windows) {
        const a = smooth((lit - lamp.threshold) * 9)
        if (a < 0.01) continue
        const x = lamp.x * w, y = bank + lamp.y * tall
        const r = Math.max(0.7, lamp.r * w)
        s.fillStyle = hexA('#ffb460', a * 0.26)
        s.fillRect(x - r * 1.9, y - r * 0.7, r * 4, r * 3.8)
        s.fillStyle = hexA('#ffdda2', a * 0.76)
        s.fillRect(x - r * 0.5, y, r * 1.2, r * 2)
      }
      for (const t of trees) {
        const a = smooth((density * 1.15 - t.threshold + 0.085) * 11) * smooth(density * 10)
        if (a < 0.01) continue
        const x = t.x * w, y = bank + t.y * tall, th = t.h * tall * (0.5 + treeSize * 1.45)
        const sway = (Math.sin(clock * 1.07 + t.x * 12) * 0.64 + Math.sin(clock * 1.82 + t.phase) * 0.36) * wind
        const lean = sway * (t.shape === 'palms' ? 0.20 : 0.115)
        s.save()
        s.globalAlpha = a
        s.fillStyle = t.shape === 'birch' ? t.highlight : t.shade
        s.beginPath()
        s.moveTo(x - th * 0.029, y)
        s.quadraticCurveTo(x - th * 0.026, y - th * 0.45, x + lean * th * 0.8, y - th * 0.9)
        s.quadraticCurveTo(x + th * 0.015, y - th * 0.45, x + th * 0.032, y)
        s.fill()
        s.fillStyle = t.shade
        s.transform(t.w * tall * (0.63 + treeSize * 0.91), 0, -lean * th, th, x, y)
        const path = crowns.get(t.shape) ?? crowns.get('pine')!
        s.fill(path)
        s.translate(-0.105, -0.065)
        s.scale(0.77, 0.88)
        s.fillStyle = t.highlight
        s.globalAlpha = a * (t.shape === 'palms' ? 0.31 : 0.52)
        s.fill(path)
        s.restore()
      }

      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(scene, 0, 0, w, h)
      if (water) {
        const surfaceHeight = h - bank
        ctx.save()
        if (river) {
          ctx.beginPath()
          ctx.moveTo(w * 0.49, bank - 2)
          ctx.bezierCurveTo(w * 0.38, bank + surfaceHeight * 0.42, w * 0.73, bank + surfaceHeight * 0.44, w * 0.28, h)
          ctx.lineTo(w * 0.84, h)
          ctx.bezierCurveTo(w * 0.91, bank + surfaceHeight * 0.51, w * 0.53, bank + surfaceHeight * 0.25, w * 0.55, bank - 2)
          ctx.closePath()
          ctx.clip()
        } else {
          ctx.beginPath()
          ctx.rect(0, bank - 1, w, surfaceHeight + 1)
          ctx.clip()
        }
        ctx.translate(0, bank)
        ctx.fillStyle = mixHex(tint, color, 0.57)
        ctx.fillRect(0, 0, w, surfaceHeight)
        ctx.save()
        ctx.scale(1, -0.82)
        ctx.globalAlpha = 0.61
        ctx.drawImage(scene, 0, -bank, w, h)
        ctx.restore()
        water.draw(ctx, w, surfaceHeight, dt, current, roughness, params.water_style === 'sea')
        ctx.restore()
      }
      if (falls) drawFalls(ctx, bank + fallTop * tall, bank + Math.min(9, (h - bank) * 0.26), current)
    },
    dispose() { water?.dispose() },
  }
}
