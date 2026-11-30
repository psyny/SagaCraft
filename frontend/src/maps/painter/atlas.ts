/**
 * The sprites' atlas (plan 48): each sprite a painting uses, in each set of colours it's painted in, rasterized once
 * from an SVG with its palette substituted, or from a painted cutout and role mask, into three
 * canvases with the same layout: the day picture (without its `night` group), the night lights (only that group: lit
 * at night) and the natural glows (only its `glow` groups, plan 53: fire, lava, magic, glowing at every hour).
 * Rasters are kept per page (a new atlas only packs them again); the canvases are power-of-two sized (mipmapped).
 */
import type { PaintedSprite, PaintPack } from '../../api/types'
import { packSpriteShape } from './sprites'

export interface SpriteRequest { name: string; colors: [string, string, string]; px: number }
export interface Slot { u0: number; v0: number; u1: number; v1: number; night: boolean; glow: boolean }

interface Raster { day: CanvasImageSource; night: CanvasImageSource | null; glow: CanvasImageSource | null; normal?: CanvasImageSource | null; w: number; h: number }

const rasters = new Map<string, Promise<Raster | null>>()
const PAD = 6 // around each sprite in the atlas (mipmaps don't bleed into the neighbours)

export const slotKey = (r: SpriteRequest) => `${r.name}|${r.colors.join(',')}|${r.px}`

/** The SVG with its colours put in, sized to draw (one version: the day, or only the night group). */
export function coloured(svg: string, colors: [string, string, string], ink: string, light: string, w: number, h: number,
  part: 'day' | 'night' | 'glow'): string {
  // the night's lights glow a little (a town reads as lit from far away); natural glows are as drawn
  const hide = part === 'day' ? '.night{display:none}'
    : part === 'glow' ? 'svg>:not(.glow):not(defs):not(style){display:none}'
      : 'svg>:not(.night):not(defs):not(style){display:none} .night{filter:url(#mp-night-glow)}'
  const glow = part === 'night'
    ? '<defs><filter id="mp-night-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/>'
      + '<feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' : ''
  return svg
    .replace(/var\(--a\)/g, colors[0]).replace(/var\(--b\)/g, colors[1]).replace(/var\(--c\)/g, colors[2])
    .replace(/var\(--ink\)/g, ink).replace(/var\(--light\)/g, light)
    .replace(/<svg\b/, `<svg width="${w}" height="${h}" preserveAspectRatio="none"`)
    .replace(/(<svg[^>]*>)/, `$1<style>${hide}</style>${glow}`)
}

export function loadArtImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The map art image could not be decoded'))
    image.src = src
  })
}

function load(svg: string): Promise<HTMLImageElement> {
  return loadArtImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
}

function canvas2d(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })!
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)

async function paintRaster(sprite: PaintedSprite, colors: SpriteRequest['colors'], light: string, w: number, h: number): Promise<Raster> {
  const shifts = sprite.colors.map((base, role) => rgb(colors[role]).map((channel, i) => channel - rgb(base)[i]))
  const recolor = shifts.some((shift) => shift.some(Boolean))
  const [image, mask, normal] = await Promise.all([loadArtImage(sprite.image),
    recolor ? loadArtImage(sprite.roles) : Promise.resolve(null), sprite.normal ? loadArtImage(sprite.normal) : Promise.resolve(null)])
  let day: CanvasImageSource = image
  if (mask) {
    const target = canvas2d(w, h), roles = canvas2d(w, h)
    target.drawImage(image, 0, 0, w, h)
    roles.drawImage(mask, 0, 0, w, h)
    const pixels = target.getImageData(0, 0, w, h), weights = roles.getImageData(0, 0, w, h).data
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (!pixels.data[i + 3]) continue
      const value = Math.max(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]) / 255
      const scale = (0.28 + 0.72 * value) / Math.max(255, weights[i] + weights[i + 1] + weights[i + 2])
      for (let channel = 0; channel < 3; channel++) {
        pixels.data[i + channel] += scale * (weights[i] * shifts[0][channel] + weights[i + 1] * shifts[1][channel]
          + weights[i + 2] * shifts[2][channel])
      }
    }
    target.putImageData(pixels, 0, 0)
    day = target.canvas
  }
  let night: HTMLCanvasElement | null = null
  if (sprite.windows?.length) {
    const ctx = canvas2d(w, h)
    for (const [x, y, size] of sprite.windows) {
      const cx = x * w, cy = y * h, r = Math.max(0.6, size * h)
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.7)
      glow.addColorStop(0, light)
      glow.addColorStop(0.32, light)
      glow.addColorStop(1, `${light}00`)
      ctx.fillStyle = glow
      ctx.fillRect(cx - r * 2.7, cy - r * 2.7, r * 5.4, r * 5.4)
    }
    night = ctx.canvas
  }
  return { day, night, glow: null, normal, w, h }
}

/** Rasterizes the same art for the atlas and the developer's contact sheet. */
export function rasterize(pack: PaintPack, request: SpriteRequest): Promise<Raster | null> {
  const key = `${pack.version}|${slotKey(request)}`
  let raster = rasters.get(key)
  if (!raster) {
    const svg = pack.sprites[request.name]
    const painting = pack.painted_sprites?.[request.name]
    const shape = packSpriteShape(pack, request.name)
    raster = !shape ? Promise.resolve(null) : (async () => {
      const h = request.px, w = Math.max(1, Math.round((request.px * shape.w) / shape.h))
      const { ink, light } = pack.style
      if (painting) return paintRaster(painting, request.colors, light, w, h)
      const [day, night, glow] = await Promise.all([load(coloured(svg, request.colors, ink, light, w, h, 'day')),
        shape.night ? load(coloured(svg, request.colors, ink, light, w, h, 'night')) : Promise.resolve(null),
        shape.glow ? load(coloured(svg, request.colors, ink, light, w, h, 'glow')) : Promise.resolve(null)])
      return { day, night, glow, w, h }
    })().catch(() => null)
    rasters.set(key, raster)
  }
  return raster
}

export interface Atlas {
  day: HTMLCanvasElement
  night: HTMLCanvasElement | null
  glow: HTMLCanvasElement | null
  normal: HTMLCanvasElement | null
  slots: Map<string, Slot>
}

const pot = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1, n)))

/** An atlas of these sprites (shelves, tallest first), at most `max` px a side (sprites shrink to fit). */
export async function buildAtlas(pack: PaintPack, requests: SpriteRequest[], max: number): Promise<Atlas> {
  const unique = [...new Map(requests.map((r) => [slotKey(r), r])).values()]
  const loaded = (await Promise.all(unique.map(async (r) => [slotKey(r), await rasterize(pack, r)] as const)))
    .filter((x): x is [string, Raster] => Boolean(x[1]))
  loaded.sort((a, b) => b[1].h - a[1].h)
  for (let scale = 1; scale > 0.1; scale *= 0.75) {
    const area = loaded.reduce((sum, [, r]) => sum + (r.w * scale + PAD * 2) * (r.h * scale + PAD * 2), 0)
    const side = Math.min(max, pot(Math.sqrt(area * 1.25)))
    const places: [string, Raster, number, number, number, number][] = []
    let x = 0, y = 0, shelf = 0, fits = true
    for (const [key, r] of loaded) {
      const w = Math.max(1, Math.round(r.w * scale)), h = Math.max(1, Math.round(r.h * scale))
      if (x + w + PAD * 2 > side) { x = 0; y += shelf; shelf = 0 }
      if (y + h + PAD * 2 > side || w + PAD * 2 > side) { fits = false; break }
      places.push([key, r, x + PAD, y + PAD, w, h])
      x += w + PAD * 2
      shelf = Math.max(shelf, h + PAD * 2)
    }
    if (!fits) continue
    const height = pot(y + shelf)
    const day = document.createElement('canvas')
    day.width = side; day.height = Math.max(1, Math.min(side, height))
    const layer = (any: boolean) => {
      if (!any) return null
      const c = document.createElement('canvas')
      c.width = day.width; c.height = day.height
      return c
    }
    const night = layer(places.some(([, r]) => r.night)), glow = layer(places.some(([, r]) => r.glow))
    const normal = layer(places.some(([, r]) => r.normal))
    const dctx = day.getContext('2d')!
    const nctx = night?.getContext('2d') ?? null, gctx = glow?.getContext('2d') ?? null
    const normalCtx = normal?.getContext('2d')
    if (normalCtx) {
      normalCtx.fillStyle = 'rgb(128,128,255)'
      normalCtx.fillRect(0, 0, side, day.height)
    }
    const slots = new Map<string, Slot>()
    for (const [key, r, px, py, w, h] of places) {
      dctx.drawImage(r.day, px, py, w, h)
      if (r.night && nctx) nctx.drawImage(r.night, px, py, w, h)
      if (r.glow && gctx) gctx.drawImage(r.glow, px, py, w, h)
      if (r.normal && normalCtx) normalCtx.drawImage(r.normal, px, py, w, h)
      slots.set(key, { u0: px / day.width, v0: py / day.height, u1: (px + w) / day.width, v1: (py + h) / day.height,
        night: Boolean(r.night), glow: Boolean(r.glow) })
    }
    return { day, night, glow, normal, slots }
  }
  throw new Error('The sprites do not fit in an atlas')
}
