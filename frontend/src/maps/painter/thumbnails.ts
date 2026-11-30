/**
 * Brushes' pictures for the brush picker (plan 79): each type drawn by the painter itself (the map's shaders and
 * sprites, the map kind's art), offscreen and small: terrain and effects as a patch of 3 × 3 tiles, scenery the same,
 * a road or a river across it, a boundary along an L of edges, a feature alone (framed by its box). By day; effects
 * seen only at night, at night.
 * One hidden canvas and painter per page draw them one at a time, the newest request first (the open category's cards
 * before those asked for earlier); they're kept as data URLs per style, pack version, map kind and type. Without
 * WebGL (or if the painter can't build) there's no picture: the card shows the brush's colours.
 */
import { useEffect, useState } from 'react'
import type { MapGrid, MapKind, MapPaint, PaintPack, PaintType } from '../../api/types'
import { edgesAlong } from '../geometry'
import { emptyPaint, withConnections, withEdges, withTiles } from './data'
import { daylight, type Daylight } from './daylight'
import { featureBox } from './features'
import { Painter } from './renderer'

/** A picture's size (px; the cards show it at 80 css px: sharp on 2× screens). */
export const PICTURE_PX = 160
const TILE = 64
const GRID: MapGrid = { type: 'square', size: TILE, x: 0, y: 0, cols: 3, rows: 3, auto: false, unit_size: 5, unit: 'ft',
  color: '#ffffff', opacity: 0, mode: 'contrast', line: 0.5 }
/** The paper under what's drawn. */
const PAPER: [number, number, number] = [0.91, 0.86, 0.74]

type View = { x: number; y: number; w: number; h: number }
interface Scene { paint: MapPaint; view: View; light: Daylight }

const ALL: [number, number][] = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [c, r] as [number, number]))
const WHOLE: View = { x: 0, y: 0, w: TILE * 3, h: TILE * 3 }

/** What a type's picture shows. */
export function sceneOf(pack: PaintPack, type: PaintType): Scene | null {
  const entry = { type: type.key, colors: type.colors }
  const night = type.kind === 'effect' && (type.art.particles ?? []).length > 0 && (type.art.particles ?? []).every((p) => p.night)
  const local = pack.style.materials?.lighting?.look === 'grid'
  const emitter = type.art.light || type.art.emission || type.art.particles?.some((p) => p.glow)
  const light = daylight(night ? 22 : local && emitter ? 9 : 12, local)
  switch (type.kind) {
    case 'terrain': return { paint: withTiles(emptyPaint(), GRID, entry, ALL, 'tiles'), view: WHOLE, light }
    case 'effect': return { paint: withTiles(emptyPaint(), GRID, entry, ALL, 'effects'), view: WHOLE, light }
    // (tall sprites on the top row: a little of the paper above them)
    case 'scenery': return { paint: withTiles(emptyPaint(), GRID, entry, ALL, 'scenery'), view: { ...WHOLE, y: -TILE * 0.4 }, light }
    case 'road':
    case 'river':
      // (closer: across the middle row)
      return { paint: withConnections(emptyPaint(), GRID, type.kind, entry, [[0, 1], [1, 1], [2, 1]], false, 'join'),
        view: { x: TILE * 0.6, y: TILE * 0.6, w: TILE * 1.8, h: TILE * 1.8 }, light }
    case 'boundary': {
      // along the line under the top row, then down the line before the last column; closer, on the corner
      const edges = [...edgesAlong(GRID, [2, TILE + 1], [TILE * 2 - 1, TILE + 1]), ...edgesAlong(GRID, [TILE * 2 + 1, TILE + 2], [TILE * 2 + 1, TILE * 3 - 2])]
      return { paint: withEdges(emptyPaint(), GRID, entry, edges), view: { x: TILE * 0.95, y: TILE * 0.45, w: TILE * 1.6, h: TILE * 1.6 }, light }
    }
    case 'feature': {
      const feature = { id: 'picture', type: type.key, tile: [1, 1] as [number, number], size: type.size ?? 1, variant: 0, colors: type.colors }
      const box = featureBox(GRID, pack, feature)
      if (!box) return null
      // framed by its box, square, a little room around it
      const side = Math.max(TILE * 0.8, (box.x1 - box.x0) * 1.2, (box.y1 - box.y0) * 1.2)
      const cx = box.x + (box.x0 + box.x1) / 2, cy = box.y + (box.y0 + box.y1) / 2
      return { paint: { ...emptyPaint(), features: [feature] }, view: { x: cx - side / 2, y: cy - side / 2, w: side, h: side }, light }
    }
    default: return null
  }
}

// -- the drawing --------------------------------------------------------------------------------------------------

interface Engine { style: string; gl: WebGLRenderingContext; painter: Painter; frame: WebGLFramebuffer }
let engine: Engine | null | undefined
const pictures = new Map<string, string | null>()
const waiting = new Map<string, { pack: PaintPack; type: PaintType; kind: MapKind; done: ((url: string | null) => void)[] }>()
const order: string[] = []
let running = false

const keyOf = (pack: PaintPack, type: PaintType, kind: MapKind) => `${pack.style.key}|${pack.version}|${kind}|${type.key}`

/** The hidden canvas and its painter (for this style); null without WebGL. */
function engineFor(pack: PaintPack): Engine | null {
  if (engine === null) return null
  if (engine && engine.style === pack.style.key) return engine
  if (typeof WebGLRenderingContext === 'undefined' || typeof document === 'undefined') return (engine = null)
  const gl = engine?.gl ?? document.createElement('canvas').getContext('webgl', { antialias: false })
  if (!gl) return (engine = null)
  engine?.painter.dispose()
  engine = { style: pack.style.key, gl, painter: Painter.create(gl, pack.style.key, pack), frame: engine?.frame ?? gl.createFramebuffer()! }
  return engine
}

const until = async (done: () => boolean, ms: number) => {
  for (const end = Date.now() + ms; !done(); ) {
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 30))
  }
  return true
}

async function draw(pack: PaintPack, type: PaintType, kind: MapKind): Promise<string | null> {
  const scene = sceneOf(pack, type)
  const e = scene && engineFor(pack)
  if (!scene || !e) return null
  const { gl, painter } = e
  if (!(await until(() => painter.state !== 'building', 120000)) || painter.state !== 'ready') return null
  painter.setData(scene.paint, GRID, pack, kind === 'local')
  await until(() => painter.complete, 8000)
  const texture = painter.render({ width: PICTURE_PX, height: PICTURE_PX, view: scene.view, grid: GRID, light: scene.light, time: 0,
    settings: { style: pack.style.key, kind, animated: false }, background: PAPER })
  if (!texture) return null
  const px = new Uint8Array(PICTURE_PX * PICTURE_PX * 4)
  gl.bindFramebuffer(gl.FRAMEBUFFER, e.frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  gl.readPixels(0, 0, PICTURE_PX, PICTURE_PX, gl.RGBA, gl.UNSIGNED_BYTE, px)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PICTURE_PX
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const image = ctx.createImageData(PICTURE_PX, PICTURE_PX)
  // (rows bottom up; the alpha keeps how much a pixel lights itself, not its cover: the picture is opaque)
  const row = PICTURE_PX * 4
  for (let y = 0; y < PICTURE_PX; y += 1) image.data.set(px.subarray((PICTURE_PX - 1 - y) * row, (PICTURE_PX - y) * row), y * row)
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/webp', 0.9)
}

async function pump() {
  if (running) return
  running = true
  try {
    for (let key = order.pop(); key !== undefined; key = order.pop()) {
      const job = waiting.get(key)
      waiting.delete(key)
      if (!job) continue
      const url = await draw(job.pack, job.type, job.kind).catch(() => null)
      pictures.set(key, url)
      job.done.forEach((done) => done(url))
      // (a breath between pictures: clicks, keys and scrolling go first; drawing without a GPU is slow)
      await new Promise((r) => setTimeout(r, 16))
    }
  } finally {
    running = false
  }
}

/** A brush's picture (a data URL; null: none can be drawn here). */
export function brushPicture(pack: PaintPack, type: PaintType, kind: MapKind): Promise<string | null> {
  const key = keyOf(pack, type, kind)
  if (pictures.has(key)) return Promise.resolve(pictures.get(key)!)
  return new Promise((resolve) => {
    const job = waiting.get(key)
    if (job) job.done.push(resolve)
    else waiting.set(key, { pack, type, kind, done: [resolve] })
    const at = order.indexOf(key)
    if (at >= 0) order.splice(at, 1)
    order.push(key)
    void pump()
  })
}

/** A brush's picture once drawn (null meanwhile, or when none can be). */
export function useBrushPicture(pack: PaintPack | null, type: PaintType | null, kind: MapKind): string | null {
  const key = pack && type ? keyOf(pack, type, kind) : null
  const [shown, setShown] = useState<{ key: string; url: string | null } | null>(null)
  useEffect(() => {
    if (!pack || !type || !key) return
    let alive = true
    void brushPicture(pack, type, kind).then((url) => { if (alive) setShown({ key, url }) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return key && shown?.key === key ? shown.url : key ? pictures.get(key) ?? null : null
}
