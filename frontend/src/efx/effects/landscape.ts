import { hexA, mixHex, noise1, rng } from '../random'
import { fixedNumber } from '../variation'
import { landscapeScenery, layerCount, type Profile } from './landscapeScenery'
import { num, str, type EffectFactory } from './types'
import { waterSurface } from './water'

function mountain(seed: number, style: string, pass: number, depth: number, density: number, valley: boolean): Profile {
  const n = noise1(seed + 37 * pass)
  const detail = noise1(seed + 106 + 23 * pass)
  const lower = 0.17 + depth * 0.24
  const frequency = (1.55 + density * 5.25 + depth * 0.78) * (style === 'karst' ? 1.72 : 1)
  return (x) => {
    const p = x * frequency + pass * 3.81
    const ridge = 1 - Math.abs(n(p + detail(p * 2) * 0.18) * 2 - 1)
    let shape = ridge ** 2.4 * 0.58 + n(p * 0.6 + 10) * 0.38
    if (style === 'mesa') shape = Math.min(0.76, (0.8 * n(p) + 0.2 * detail(p * 2)) ** 0.56)
    if (style === 'karst') shape = n(p + detail(p * 2.1) * 0.07) ** 2.9
    if (style === 'volcanic') {
      const center = 0.28 + n(41 + pass) * 0.45
      const cone = 1 - Math.abs(x - center) * (2.1 + depth * 1.25 + density * 0.5)
      shape = Math.max(0.12 + 0.32 * ridge, Math.min(0.75, cone) - 0.025 * detail(p * 7))
    }
    const cut = valley ? 1 - 0.81 * Math.exp(-((x - 0.52) ** 2) / (0.022 + depth * 0.026)) : 1
    return -(lower + shape * (0.93 - depth * 0.14)) * cut - detail(p * 11) * 0.021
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

const TERRAIN_TOP = 1
const TERRAIN_HEIGHT = 1.08

export function mountainLayerHeight(height: number, drop: number, index: number, layers: number) {
  const depth = layers > 1 ? index / (layers - 1) : 0
  return height * (1 - drop * depth)
}

function peakHeight(profile: Profile): number {
  let peak = 0
  for (let i = 0; i <= 350; i++) peak = Math.max(peak, -profile(i / 350))
  return Math.max(0.001, peak)
}

function clearSilhouette(ctx: CanvasRenderingContext2D | undefined, shape: Path2D) {
  if (!ctx) return
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#ffffff'
  ctx.fill(shape)
  ctx.globalCompositeOperation = 'source-over'
}

function fogSheet(ctx: CanvasRenderingContext2D, shape: Path2D, height: number, color: string, density: number) {
  const fog = ctx.createLinearGradient(0, -height * 0.94, 0, 0.012)
  fog.addColorStop(0, hexA(color, 0))
  fog.addColorStop(0.34, hexA(color, 0.08))
  fog.addColorStop(0.68, hexA(color, 0.34 + density * 0.19))
  fog.addColorStop(1, hexA(color, 0.73 + density * 0.21))
  ctx.fillStyle = fog
  ctx.fill(shape)
}

function ridgePath(profile: Profile) {
  const shape = new Path2D()
  shape.moveTo(0, 0.011)
  for (let i = 0; i <= 350; i++) shape.lineTo(i / 350, profile(i / 350))
  shape.lineTo(1, 0.011)
  shape.closePath()
  return shape
}

function snowCap(ctx: CanvasRenderingContext2D, profile: Profile, seed: number, depth: number, height: number, color: string) {
  const snowline = noise1(seed)
  const edge = (x: number) => {
    const y = profile(x)
    const belt = (-0.64 + depth * 0.22 + (snowline(x * 17 + 2) - 0.5) * 0.16) * height
    return y + Math.max(0, (belt - y) * (0.54 + 0.46 * snowline(x * 65)))
  }
  ctx.fillStyle = hexA(color, 0.31 + depth * 0.08)
  ctx.beginPath()
  ctx.moveTo(0, profile(0))
  for (let i = 1; i <= 350; i++) ctx.lineTo(i / 350, profile(i / 350))
  for (let i = 350; i >= 0; i--) ctx.lineTo(i / 350, edge(i / 350))
  ctx.closePath()
  ctx.fill()
}

function brush(ctx: CanvasRenderingContext2D, profile: Profile, random: () => number, count: number, width: number, spread: number,
  color: string, light: string, relief: number, height: number) {
  if (!relief) return
  for (let i = 0; i < count; i++) {
    const x = random(), y = profile(x) + random() * spread * height
    const len = (0.04 + random() ** 1.8) * width
    const lift = (random() - 0.46) * 0.038 * height
    ctx.lineWidth = (0.001 + random() * 0.0024) * height
    ctx.strokeStyle = hexA(random() < 0.54 ? light : color, (0.07 + random() * 0.17) * relief)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + len * 0.47, y + lift, x + len, y + (profile(x + len) - profile(x)) * 0.58 + lift)
    ctx.stroke()
  }
}

export const landscape: EffectFactory = ({ canvas, params }) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const seed = Math.round(num(params.seed, 7))
  const color = str(params.color, '#151826'), haze = str(params.haze, '#55618a')
  const mountainColor = str(params.mountain_color, color), mountainHaze = str(params.mountain_haze, haze)
  const fogColor = str(params.mountain_fog_color, mountainHaze)
  const tint = str(params.water_color, '#547c91'), light = mixHex(haze, '#cae3ea', 0.66)
  const scale = Math.min(1.5, window.devicePixelRatio || 1)
  const terrain = document.createElement('canvas'), scene = document.createElement('canvas')
  const terrainCtx = terrain.getContext('2d')!, s = scene.getContext('2d')!
  const hasWater = Boolean(params.water)
  const river = hasWater && params.water_style === 'river'
  const falls = Boolean(params.waterfalls)
  const valley = Boolean(params.valley) || river
  const water = hasWater ? waterSurface(tint, light) : null
  const mountainStyle = str(params.mountain_style, 'alpine'), hillStyle = str(params.hill_style, 'rolling')
  const hasHills = Boolean(params.hills) || valley
  const mountainMist = params.mountains ? document.createElement('canvas') : null
  const hillMist = hasHills ? document.createElement('canvas') : null
  const mountainMistCtx = mountainMist?.getContext('2d') ?? undefined
  const hillMistCtx = hillMist?.getContext('2d') ?? undefined
  const shore = hasHills ? hills(seed, hillStyle, 2, valley) : (x: number) => -0.012 - 0.013 * Math.sin(x * 14)
  const fallX = river ? 0.47 + rng(seed + 47)() * 0.016 : 0.23 + rng(seed + 47)() * 0.51
  const outlet = river ? 0.522 : fallX + 0.055 * (fallX > 0.49 ? -1 : 1)
  const geometry = ['mountain_height', 'mountain_height_drop', 'mountain_detail', 'mountain_density', 'mountain_layers', 'hill_height',
    'hill_detail', 'tree_density', 'tree_layers', 'tree_size', 'tree_spread', 'building_density', 'building_layers', 'building_size',
    'building_spread', 'water_level']
  let layoutValues: unknown[] = []
  let w = 1, h = 1, bank = 1, fallTop = 0, clock = 0, cascade = 0
  let scenery: ReturnType<typeof landscapeScenery> = []

  function build() {
    layoutValues = geometry.map((key) => params[key])
    const ctx = terrainCtx
    for (const layer of [ctx, mountainMistCtx, hillMistCtx]) {
      if (!layer) continue
      const unit = layer.canvas.height / TERRAIN_HEIGHT
      layer.setTransform(layer.canvas.width, 0, 0, unit, 0, unit * TERRAIN_TOP)
      layer.clearRect(0, -TERRAIN_TOP, 1, TERRAIN_HEIGHT)
    }
    const hillHeight = num(params.hill_height, 45) / 100
    const hillDetail = num(params.hill_detail, 55) / 100
    const mountainHeight = num(params.mountain_height, 45) / 100
    const heightDrop = num(params.mountain_height_drop, 42) / 100
    const mountainDetail = num(params.mountain_detail, 55) / 100
    const level = fixedNumber(params.water_level, 16) / 100
    bank = h * (hasWater ? 1 - (river ? level * 1.45 : level) : falls ? 0.94 : 1.002)

    const layers = layerCount(params.mountain_layers, 3)
    const density = num(params.mountain_density, 45) / 100
    const snow = mixHex(mountainHaze, '#dbe6eb', 0.65)
    fallTop = hasHills ? shore(fallX) * hillHeight * 0.83 - 0.046 : -0.12
    if (params.mountains) for (let index = 0; index < layers; index++) {
      const depth = layers === 1 ? 0.65 : index / (layers - 1)
      const layerHeight = mountainLayerHeight(mountainHeight, heightDrop, index, layers)
      const terrainProfile = mountain(seed, mountainStyle, index, depth, density, valley)
      const ratio = layerHeight / peakHeight(terrainProfile)
      const profile = (x: number) => terrainProfile(x) * ratio
      const shape = ridgePath(profile)
      const rock = mixHex(mountainColor, mountainHaze, 0.86 - depth * 0.66)
      const paint = ctx.createLinearGradient(0, -layerHeight, 0, 0.014)
      paint.addColorStop(0, mixHex(rock, mountainHaze, 0.24))
      paint.addColorStop(0.42, rock)
      paint.addColorStop(1, mixHex(rock, mountainColor, 0.16))
      ctx.fillStyle = paint
      ctx.fill(shape)
      ctx.save()
      ctx.clip(shape)
      if (mountainStyle === 'alpine') snowCap(ctx, profile, seed + 345 + index * 7, depth, layerHeight, snow)
      brush(ctx, profile, rng(seed * 247 + index * 139), 120, 0.063, 0.21, mountainColor, snow, mountainDetail, layerHeight)
      ctx.restore()
      if (mountainMistCtx) {
        clearSilhouette(mountainMistCtx, shape)
        fogSheet(mountainMistCtx, shape, layerHeight, fogColor, depth)
      }
      if (index === layers - 1) fallTop = Math.min(fallTop, profile(fallX) * 0.89 - 0.014)
    }

    if (hasHills) for (let index = 0; index < 3; index++) {
      const hill = hills(seed, hillStyle, index, valley)
      const profile = (x: number) => hill(x) * hillHeight
      const shape = ridgePath(profile)
      const paint = ctx.createLinearGradient(0, -hillHeight * 0.36, 0, 0.012)
      paint.addColorStop(0, mixHex(color, haze, 0.56 - index * 0.15))
      paint.addColorStop(1, mixHex(color, haze, 0.45 - index * 0.14))
      ctx.fillStyle = paint
      ctx.fill(shape)
      ctx.save()
      ctx.clip(shape)
      brush(ctx, profile, rng(seed * 137 + index * 191), 165, hillStyle === 'dunes' ? 0.13 : 0.083, 0.16,
        color, light, hillDetail, hillHeight)
      ctx.restore()
      clearSilhouette(mountainMistCtx, shape)
      if (hillMistCtx) {
        clearSilhouette(hillMistCtx, shape)
        fogSheet(hillMistCtx, shape, hillHeight * 0.40, haze, index / 3)
      }
    }

    const nearHeight = hasHills ? hillHeight : 0.45
    const nearShore = (x: number) => shore(x) * nearHeight / 0.45
    if (river || !hasWater) {
      const profile = (x: number) => shore(x) * nearHeight * 0.27
      const shape = ridgePath(profile)
      ctx.fillStyle = mixHex(color, haze, 0.15)
      ctx.fill(shape)
      clearSilhouette(mountainMistCtx, shape)
      clearSilhouette(hillMistCtx, shape)
      if (river) brush(ctx, profile, rng(seed * 111), 235, 0.079, 0.16, color, light, hillDetail, hillHeight)
    }
    scenery = landscapeScenery(params, seed, w / h, nearShore, river, hasHills, { color, haze })
  }

  function resize(width: number, height: number) {
    w = width; h = height
    water?.resize(w, h)
    terrain.width = Math.max(1, Math.round(w * scale))
    terrain.height = Math.max(1, Math.round(h * scale * TERRAIN_HEIGHT))
    for (const overlay of [mountainMist, hillMist]) {
      if (!overlay) continue
      overlay.width = Math.max(1, Math.round(terrain.width * 0.70))
      overlay.height = Math.max(1, Math.round(terrain.height * 0.70))
    }
    scene.width = Math.max(1, Math.round(w * scale))
    scene.height = Math.max(1, Math.round(h * scale))
    build()
  }

  function drawFalls(c: CanvasRenderingContext2D, top: number, base: number) {
    const x = fallX * w
    const length = base - top
    if (length <= 2) return
    const width = Math.min(w * 0.05, h * 0.096)
    const exitX = outlet * w
    const end = hasWater ? bank + h * 0.019 : h
    const path = end - base

    const runoff = c.createLinearGradient(0, base, 0, end)
    runoff.addColorStop(0, hexA(mixHex(tint, light, 0.32), 0.91))
    runoff.addColorStop(0.65, hexA(tint, 0.82))
    runoff.addColorStop(1, hexA(tint, 0.96))
    c.fillStyle = runoff
    c.beginPath()
    c.moveTo(x - width * 0.48, base - 2)
    c.bezierCurveTo(x - width * 0.78, base + path * 0.45, exitX - width * 0.52, end - path * 0.32, exitX - width * 0.47, end)
    c.lineTo(exitX + width * 0.49, end)
    c.bezierCurveTo(exitX + width * 0.47, end - path * 0.32, x + width * 0.29, base + path * 0.48, x + width * 0.51, base - 2)
    c.closePath()
    c.fill()
    for (let i = 0; i < 8; i++) {
      const t = (i * 0.19 + cascade * (0.14 + (i % 3) * 0.028)) % 1
      const mid = x + (exitX - x) * t * t
      const y = base + path * t
      c.strokeStyle = hexA(light, Math.sin(t * Math.PI) * (0.12 + (i % 4) * 0.045))
      c.lineWidth = 0.6 + t * 0.8
      c.beginPath()
      c.moveTo(mid - width * (0.10 + t * 0.14), y)
      c.quadraticCurveTo(mid, y + 1.5, mid + width * 0.23, y)
      c.stroke()
    }

    const sheet = c.createLinearGradient(x - width * 0.64, 0, x + width * 0.64, 0)
    sheet.addColorStop(0, hexA(tint, 0.22))
    sheet.addColorStop(0.43, hexA(light, 0.78))
    sheet.addColorStop(0.67, hexA('#ebffff', 0.64))
    sheet.addColorStop(1, hexA(tint, 0.17))
    c.fillStyle = sheet
    c.beginPath()
    c.moveTo(x - width * 0.24, top)
    c.bezierCurveTo(x - width * 0.30, top + length * 0.14, x - width * 0.32, base - length * 0.34, x - width * 0.55, base)
    c.quadraticCurveTo(x - width * 0.08, base + width * 0.12, x + width * 0.43, base)
    c.quadraticCurveTo(x + width * 0.16, top + length * 0.39, x + width * 0.28, top)
    c.quadraticCurveTo(x, top - width * 0.057, x - width * 0.24, top)
    c.fill()

    for (let i = 0; i < 30; i++) {
      const t = (i * 0.618 + cascade * (0.38 + (i % 4) * 0.071)) % 1
      const y = top + t * length
      const grain = Math.sin(i * 57.87) * width * (0.16 + t * 0.19)
      c.strokeStyle = hexA(light, Math.sin(t * Math.PI) * (0.17 + (i % 5) * 0.082))
      c.lineWidth = 0.5 + (i % 4) * 0.47
      c.beginPath()
      c.moveTo(x + grain, y)
      c.lineTo(x + grain * 1.12, Math.min(base, y + 5 + t * 24))
      c.stroke()
    }
    c.save()
    c.translate(x, base)
    c.scale(1, 0.31)
    const mist = c.createRadialGradient(0, 0, 0, 0, 0, width * 1.36)
    mist.addColorStop(0, hexA(light, 0.46))
    mist.addColorStop(1, hexA(light, 0))
    c.fillStyle = mist
    c.fillRect(-width * 1.4, -width * 1.4, width * 2.8, width * 2.8)
    c.restore()
  }

  return {
    scale,
    resize,
    frame(_seconds, wind, dt) {
      if (geometry.some((key, index) => params[key] !== layoutValues[index])) build()
      clock += dt
      const current = num(params.water_motion, 30) / 100
      cascade += dt * current * 2.5
      s.setTransform(scale, 0, 0, scale, 0, 0)
      s.clearRect(0, 0, w, h)
      const top = bank - TERRAIN_TOP * h
      s.drawImage(terrain, 0, top, w, TERRAIN_HEIGHT * h)
      const mist = num(params.mountain_fog, 55) / 100
      if (mountainMist && mist > 0) {
        s.globalAlpha = mist
        s.drawImage(mountainMist, 0, top, w, TERRAIN_HEIGHT * h)
      }
      const hillHaze = num(params.hill_haze, 0) / 100
      if (hillMist && hillHaze > 0) {
        s.globalAlpha = hillHaze
        s.drawImage(hillMist, 0, top, w, TERRAIN_HEIGHT * h)
      }
      s.globalAlpha = 1
      if ((river || !hasWater) && bank < h) {
        const ground = s.createLinearGradient(0, bank, 0, h)
        ground.addColorStop(0, mixHex(color, haze, 0.15))
        ground.addColorStop(1, mixHex(color, '#0b111f', 0.48))
        s.fillStyle = ground
        s.fillRect(0, bank, w, h - bank)
      }
      if (falls) drawFalls(s, bank + fallTop * h, bank - Math.max(h * 0.026, Math.min(h * 0.081, -fallTop * h * 0.32)))
      const frame = { width: w, height: h * 0.45, bank, wind, clock, lights: num(params.windows, 45) / 100 }
      for (const layer of scenery) layer.draw(s, frame)

      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(scene, 0, 0, w, h)
      if (water) {
        const surfaceHeight = h - bank
        ctx.save()
        ctx.beginPath()
        if (river) {
          ctx.moveTo(w * 0.49, bank - 2)
          ctx.bezierCurveTo(w * 0.38, bank + surfaceHeight * 0.42, w * 0.73, bank + surfaceHeight * 0.44, w * 0.28, h)
          ctx.lineTo(w * 0.84, h)
          ctx.bezierCurveTo(w * 0.91, bank + surfaceHeight * 0.51, w * 0.53, bank + surfaceHeight * 0.25, w * 0.55, bank - 2)
          ctx.closePath()
        } else ctx.rect(0, bank - 1, w, surfaceHeight + 1)
        ctx.clip()
        ctx.translate(0, bank)
        ctx.fillStyle = mixHex(tint, color, 0.54)
        ctx.fillRect(0, 0, w, surfaceHeight)
        ctx.save()
        ctx.scale(1, -0.82)
        ctx.globalAlpha = 0.61
        ctx.drawImage(scene, 0, -bank, w, h)
        ctx.restore()
        water.draw(ctx, w, surfaceHeight, dt, current, num(params.water_direction, 0), num(params.roughness, 35) / 100, params.water_style === 'sea')
        ctx.restore()
      }
    },
    dispose() { water?.dispose() },
  }
}
