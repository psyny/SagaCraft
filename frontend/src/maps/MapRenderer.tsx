/**
 * Draws a location's map: its picture (the DM: the pictures composed here; players: the composed picture the
 * server made for their fog), the grid and the fog, with one WebGL shader (see shader.ts). Without WebGL it
 * falls back to a 2D canvas (flat fog, square-ish lines).
 * The canvas covers only the part of the map in view (plus a margin), at the screen's resolution, so the grid, the
 * fog's edges and the pictures stay sharp at any zoom. The pictures are one texture: power-of-two sized and mipmapped
 * (smooth zoomed out), sampled bicubically zoomed in past it.
 * The grid is drawn on top, or (plan 61, a painted map's grid over its terrain) by the painter, under its scenery; or
 * both (plan 87), each its own look, the top one only where something covers the terrain (the painter's cover). A map
 * weather's layer at the map's height (plan 87) is drawn here too, into the painter (among the map's things).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { apiUrl } from '../api/client'
import type { GridLook, MapGrid, MapImage, MapPaint, PainterSettings } from '../api/types'
import { fogBytes, inGrid, tilePolygon } from './geometry'
import { hasPaint } from './painter/data'
import { usePaintPack } from './painter/pack'
import { daylight } from './painter/daylight'
import { useAnimateMaps } from './animation'
import { Painter } from './painter/renderer'
import { DEFAULT_FOG_LOOK, FOG_STYLES, FRAGMENT, VERTEX, type FogDisplay, type FogLook } from './shader'
import type { MapWeatherSim } from './weather/weatherSim'

/** The map's picture: a URL (players' composed picture), the DM's pictures, or a canvas drawn here (previews). */
export type MapSource = { url: string } | { images: MapImage[] } | { canvas: HTMLCanvasElement } | null

interface Props {
  /** The map's size, in map px. */
  width: number
  height: number
  /** Screen px per map px wanted (zoom): the canvas resolution follows it, within limits. */
  quality: number
  source: MapSource
  grid: MapGrid
  showGrid: boolean
  /** Fog per tile (0 unknown, 1 known, 2 visible); null: no fog. */
  fog: Uint8Array | null
  display: FogDisplay
  fogLook?: FogLook
  /** 0..1: how much of the map shows under unknown tiles (the DM). */
  seeThrough?: number
  /** Grid lines only on known and visible tiles (map Sets); else everywhere (the editor). */
  gridOnlySeen?: boolean
  /** Where no picture covers the map (#rrggbb). */
  background?: string
  /** How far the map is zoomed in from its unzoomed (fitted) view: the grid's lines grow with it (its line width is
   *  for the unzoomed view). */
  lineZoom?: number
  /** The map painter (plan 47): the layer's painting, drawn under the pictures, and the map's painting settings. */
  paint?: MapPaint | null
  painter?: PainterSettings
  /** Viewer-visible character footprints on a local map. */
  occupied?: ReadonlySet<number>
  /** The map may be painted here (the editor): the painter's shaders start building at once, not at the first stroke
   *  (on Windows that takes seconds the first time). */
  paintable?: boolean
  /** The hour of the day (plan 48): its light on the painting and the pictures (default noon). */
  hour?: number
  /** Where the wind blows (the weather's: the ocean's waves move with it), map px direction, length its strength. */
  wind?: [number, number]
  /** Nothing moves (a download, plan 52). */
  still?: boolean
  /** A map weather's layer at the map's height (plan 87), drawn among the painting's things: its sim, how high it
   *  reaches (tiles), and the box px per map px the weather's sizes are for (the overlay's). Only on a painted map. */
  weather?: MapWeatherAmong | null
  /** After a draw with everything in (its picture, its painting's types, programs and sprites): the canvas, to copy at
   *  once (in the same task: its drawing buffer isn't kept). */
  onReady?: (canvas: HTMLCanvasElement) => void
}

/** A part of the map, in map px. */
interface Rect { x: number; y: number; w: number; h: number }

export interface MapWeatherAmong { sim: MapWeatherSim; height: number; boxScale: number }

/** The most pixels the weather at the map's height is drawn with (it's uploaded to the GPU every frame). */
const WEATHER_PIXELS = 1.2e6

/** Pure (plan 87): which grid look the map shader draws, and where. The painter draws the terrain's (`terrain`) when
 *  the map is painted and it's shown; the shader then draws the top one only where something covers the terrain
 *  (cover 1), or, the top one hidden, only on the editor's unknown tiles (cover 2). When the painter draws no grid (no
 *  painting, its shaders building), the shader draws the top look, else the terrain's, everywhere (cover 0). */
export function gridLooks(grid: MapGrid, painterDraws: boolean): { shader: GridLook | null; terrain: GridLook | null; cover: 0 | 1 | 2 } {
  const top: GridLook | null = grid.top === false ? null : grid
  const terrain: GridLook | null = grid.terrain?.on ? grid.terrain : null
  if (terrain && painterDraws) return { shader: top ?? terrain, terrain, cover: top ? 1 : 2 }
  return { shader: top ?? terrain, terrain: null, cover: 0 }
}

/** Pure: the part of the map to draw, from where the map is on screen and what of it is visible (screen px): the
 * visible part, a margin around it, snapped to steps of an eighth of it (small pans redraw without resizing). */
export function viewRect(world: DOMRect, visible: { left: number; top: number; right: number; bottom: number }, width: number, height: number): Rect | null {
  const left = Math.max(world.left, visible.left), top = Math.max(world.top, visible.top)
  const right = Math.min(world.right, visible.right), bottom = Math.min(world.bottom, visible.bottom)
  if (world.width < 1 || right <= left || bottom <= top) return null
  const k = width / world.width // map px per screen px
  const x = (left - world.left) * k, y = (top - world.top) * k, w = (right - left) * k, h = (bottom - top) * k
  const step = Math.max(16, Math.max(w, h) / 8)
  const x0 = Math.max(0, Math.floor((x - step) / step) * step), y0 = Math.max(0, Math.floor((y - step) / step) * step)
  const x1 = Math.min(width, Math.ceil((x + w + step) / step) * step), y1 = Math.min(height, Math.ceil((y + h + step) / step) * step)
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }
}

/** Pure: a power of two at least `n` (and at most `max`): textures that can be mipmapped. */
export const pot = (n: number, max: number) => Math.min(max, 2 ** Math.ceil(Math.log2(Math.max(1, n))))

const MAX_CANVAS = 4096
const DEFAULT_WIND: [number, number] = [0.45, 0.12]
const MAX_TEXTURE = 4096

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
}

const loaded = new Map<string, Promise<HTMLImageElement>>()

// Fogs are numbered as they come (the painter draws a still painting again when its grid's fog changes)
let fogs = 0

/** Pictures are cached by URL: dragging a picture redraws without reloading the others. */
function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = loaded.get(url)
  if (cached) return cached
  const promise = fetchImage(url)
  loaded.set(url, promise)
  promise.catch(() => loaded.delete(url))
  if (loaded.size > 64) loaded.delete(loaded.keys().next().value as string)
  return promise
}

function fetchImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous' // the texture must not be "tainted"
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Could not load ${url}`))
    image.src = apiUrl(url)
  })
}

/** The map's picture as a power-of-two canvas (at most MAX_TEXTURE px a side: mipmapped), over the no-map colour (or
 * null while loading). */
function useComposite(source: MapSource, width: number, height: number, background: string, transparent = false): HTMLCanvasElement | null {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const key = source === null ? '' : 'url' in source ? source.url : 'canvas' in source ? source.canvas
    : JSON.stringify(source.images.map((i) => [i.url, i.x, i.y, i.scale, i.rotation ?? 0, Boolean(i.flip_x), Boolean(i.flip_y)]))
  useEffect(() => {
    let cancelled = false
    if (source === null) {
      setCanvas(null)
      return
    }
    if ('canvas' in source) {
      const out = document.createElement('canvas')
      out.width = pot(source.canvas.width, MAX_TEXTURE)
      out.height = pot(source.canvas.height, MAX_TEXTURE)
      out.getContext('2d')?.drawImage(source.canvas, 0, 0, out.width, out.height)
      setCanvas(out)
      return
    }
    const parts = 'url' in source ? [{ url: source.url, x: 0, y: 0, w: width, h: height }] :
      source.images.filter((i) => i.url).map((i) => ({ url: i.url!, x: i.x, y: i.y, w: i.w * i.scale, h: i.h * i.scale,
        rotation: i.rotation ?? 0, flipX: Boolean(i.flip_x), flipY: Boolean(i.flip_y) }))
    Promise.allSettled(parts.map((p) => loadImage(p.url))).then((results) => {
      if (cancelled) return
      const out = document.createElement('canvas')
      out.width = pot(width, MAX_TEXTURE)
      out.height = pot(height, MAX_TEXTURE)
      const fx = out.width / width, fy = out.height / height
      const ctx = out.getContext('2d')
      if (!ctx) return setCanvas(null)
      ctx.imageSmoothingQuality = 'high'
      // A painted map: the pictures over nothing (the painting shows where they don't cover it)
      if (!transparent) {
        ctx.fillStyle = background
        ctx.fillRect(0, 0, out.width, out.height)
      }
      results.forEach((r, i) => {
        if (r.status !== 'fulfilled') return
        const p = parts[i]
        if (!('rotation' in p) || (!p.rotation && !p.flipX && !p.flipY)) {
          ctx.drawImage(r.value, p.x * fx, p.y * fy, p.w * fx, p.h * fy)
          return
        }
        // Mirrored, then turned around its middle (in map px, then to the canvas)
        ctx.save()
        ctx.setTransform(fx, 0, 0, fy, 0, 0)
        ctx.translate(p.x + p.w / 2, p.y + p.h / 2)
        ctx.rotate((p.rotation * Math.PI) / 180)
        ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1)
        ctx.drawImage(r.value, -p.w / 2, -p.h / 2, p.w, p.h)
        ctx.restore()
      })
      setCanvas(out)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, width, height, background, transparent])
  return canvas
}

interface Gl {
  gl: WebGLRenderingContext
  program: WebGLProgram
  quad: WebGLBuffer
  position: number
  map: WebGLTexture
  fog: WebGLTexture
  /** Nothing covers the terrain (plan 87: no painter's cover). */
  noCover: WebGLTexture
  /** The weather at the map's height, drawn here for the painter (plan 87). */
  weatherCanvas?: HTMLCanvasElement
  uniforms: Record<string, WebGLUniformLocation | null>
  /** The map painter, made the first time a painting shows (or the editor opens). */
  painter?: Painter
}

function setupGl(canvas: HTMLCanvasElement): Gl | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: false }) as WebGLRenderingContext | null
  if (!gl) {
    console.warn('Map: no WebGL here, drawing the plain 2D map (no fog looks, no contrast/inverse grid)')
    return null
  }
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Map shader:', gl.getShaderInfoLog(shader))
      return null
    }
    return shader
  }
  const vs = compile(gl.VERTEX_SHADER, VERTEX)
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT)
  if (!vs || !fs) return null
  const program = gl.createProgram()!
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    // Check other platforms with frontend/scripts/gpu-check.mjs: a shader can link on one and not another
    console.error('Map shader did not link, drawing the plain 2D map:', gl.getProgramInfoLog(program) || '(no log)',
      gl.isContextLost() ? '(the GPU context was lost)' : '')
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
  const texture = (filter: number) => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const names = ['uRes', 'uWorld', 'uView', 'uTexSize', 'uBackground', 'uMap', 'uHasMap', 'uFog', 'uHasFog', 'uFogSize', 'uGridType', 'uShowGrid', 'uSize', 'uOrigin',
    'uGridColor', 'uGridOpacity', 'uGridMode', 'uLine', 'uGridStyle', 'uGlow', 'uGlowColor', 'uGlowOpacity', 'uMode', 'uStyle', 'uFog1', 'uFog2', 'uFog3', 'uFxSize', 'uFxIntensity', 'uEdge', 'uKnown', 'uTime', 'uSeeThrough', 'uGridSeen',
    'uGridCover', 'uCover', 'uPaint', 'uHasPaint', 'uTint']
  const noCover = texture(gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  return {
    gl, program, quad: buffer!, position: pos, map: texture(gl.LINEAR), fog: texture(gl.NEAREST), noCover,
    uniforms: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])),
  }
}

/** Canvas px per map px: the wanted quality, in steps (no reallocation on every zoom tick), within limits. */
export function canvasScale(quality: number, width: number, height: number): number {
  const stepped = 2 ** (Math.round(Math.log2(Math.max(0.05, quality)) * 2) / 2)
  return Math.max(0.05, Math.min(stepped, MAX_CANVAS / Math.max(width, height)))
}

/** Upload the picture: mipmapped (and anisotropic where the browser has it). Over a painting it keeps its alpha
 *  (premultiplied: transparent texels don't bleed dark into their neighbours). */
function upload(g: Gl, composite: HTMLCanvasElement, alpha = false) {
  const { gl } = g
  gl.bindTexture(gl.TEXTURE_2D, g.map)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, alpha)
  if (alpha) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, composite)
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, composite)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
}

export default function MapRenderer(props: Props) {
  const { width, height, quality, source, grid, showGrid, fog, display, fogLook = DEFAULT_FOG_LOOK, seeThrough = 0, gridOnlySeen = false,
    background = '#000000', lineZoom = 1, paint = null, painter, occupied, paintable = false, hour = 12, wind = DEFAULT_WIND, still = false,
    weather = null } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const glRef = useRef<Gl | null | undefined>(undefined)
  const painted = hasPaint(paint) && grid.type !== 'none'
  const wantPainter = painted || paintable
  // The style: its types' art and sprites (fetched once per page)
  const pack = usePaintPack(painter?.style ?? 'storybook', wantPainter, painter?.kind)
  const composite = useComposite(source, width, height, background, painted)
  // The part of the map in view (re-measured after every render: pans and zooms re-render the map)
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: width, h: height })
  useLayoutEffect(() => {
    const world = canvasRef.current?.parentElement
    if (!world) return
    const clip = (world.closest('.map-set-body') ?? world.closest('.map-view') ?? world).getBoundingClientRect()
    const visible = { left: Math.max(clip.left, 0), top: Math.max(clip.top, 0), right: Math.min(clip.right, window.innerWidth), bottom: Math.min(clip.bottom, window.innerHeight) }
    const next = viewRect(world.getBoundingClientRect(), visible, width, height)
    if (next && (Math.abs(next.x - rect.x) > 0.5 || Math.abs(next.y - rect.y) > 0.5 || Math.abs(next.w - rect.w) > 0.5 || Math.abs(next.h - rect.h) > 0.5)) setRect(next)
  })
  const scale = canvasScale(quality * (window.devicePixelRatio || 1), rect.w, rect.h)
  const pixels = useMemo(() => [Math.max(1, Math.round(rect.w * scale)), Math.max(1, Math.round(rect.h * scale))], [rect.w, rect.h, scale])
  const animateHere = useAnimateMaps() && !still // the user's choice on this device (plan 49)
  const paintAnimated = painted && animateHere
  const local = painter?.kind === 'local'
  const localLighting = local && (painter?.style === 'painterly_fantasy' || pack?.style.materials?.lighting?.look === 'grid')
  const light = useMemo(() => daylight(hour, localLighting), [hour, localLighting])
  const animated = (display === 'soft' && fog !== null && fogLook.motion > 0 && !still) || paintAnimated
  // The weather at the map's height (plan 87): only into a painting; drawn again each frame when animated, else once a
  // draw (a number the painter's still cache follows)
  const among = painted && weather && !weather.sim.empty && !still ? weather : null
  const lookKey = JSON.stringify(fogLook)
  const paintKey = painted ? `${JSON.stringify(paint)}|${grid.cols}x${grid.rows}|${grid.type}|${grid.size}|${grid.x},${grid.y}|${pack?.version ?? ''}` : ''
  const painterKey = JSON.stringify(painter ?? null)
  const fogKey = useMemo(() => (fogs += 1), [fog])

  // Upload the picture when it changes
  useEffect(() => {
    const g = glRef.current
    if (!g || !composite) return
    upload(g, composite, painted)
  }, [composite, painted])

  // The painter: made when a painting shows or the map may be painted here, its data uploaded when it changes
  const [paintVersion, setPaintVersion] = useState(0)
  const preparePainter = (g: Gl) => {
    if (!wantPainter || !pack) return
    if (g.painter === undefined) {
      g.painter = Painter.create(g.gl, pack.style.key, pack)
      g.painter.onChange = () => setPaintVersion((n) => n + 1) // its sprites got ready: draw again
      g.painter.setOccupied(occupied)
    }
    if (painted && paint) g.painter.setData(paint, grid, pack, local)
  }
  useEffect(() => {
    const g = glRef.current
    if (!g || !wantPainter) return
    preparePainter(g)
    setPaintVersion((n) => n + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paintKey, pack, wantPainter, local, glRef.current])
  useEffect(() => {
    if (glRef.current?.painter?.setOccupied(occupied)) setPaintVersion((n) => n + 1)
  }, [occupied])
  // Gone: its GL objects freed, and forgotten (React's StrictMode unmounts and mounts again: a new one is made)
  useEffect(() => () => {
    const g = glRef.current
    if (g?.painter) { g.painter.dispose(); g.painter = undefined }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (canvas.width !== pixels[0]) canvas.width = pixels[0]
    if (canvas.height !== pixels[1]) canvas.height = pixels[1]
    if (glRef.current === undefined) {
      glRef.current = setupGl(canvas)
      const g = glRef.current
      if (g && composite) upload(g, composite, painted)
      if (g) preparePainter(g)
    }
    const g = glRef.current
    let frame = 0
    let poll = 0
    const start = performance.now()
    let weatherAt = Date.now() / 1000
    let weatherKey = 0
    const pictureIn = source === null || composite !== null
    const draw = () => {
      if (!g) {
        drawFallback(canvas, composite, props, scale, rect)
        if (pictureIn) props.onReady?.(canvas)
        return
      }
      const { gl, uniforms: u } = g
      // The line's width: as set in the unzoomed view, growing (and shrinking) with the zoom, as if the grid were drawn;
      // the glow's reach (plan 59) likewise
      const zoomed = lineZoom * (scale / Math.max(0.01, quality))
      const widths = (look: GridLook | null) => look ? [look.line > 0 ? Math.max(0.05, look.line * zoomed) : 0, (look.glow ?? 0) > 0 ? (look.glow ?? 0) * zoomed : 0] : [0, 0]
      // Plan 61: a painted map's grid over its terrain is the painter's, under its scenery (on top while it builds);
      // plan 87: with the top one too, that one only where something covers the terrain
      const painterReady = painted && pack && g.painter?.state === 'ready'
      const looks = gridLooks(grid, Boolean(painterReady && showGrid))
      const [terrainLine, terrainGlow] = widths(looks.terrain)
      const under = looks.terrain && (terrainLine > 0 || terrainGlow > 0) ? looks.terrain : null
      const [line, glow] = widths(looks.shader)
      // The weather at the map's height, drawn for the part in view (at most WEATHER_PIXELS: it's uploaded each frame)
      let paintWeather = null
      if (among && painterReady) {
        const cv = g.weatherCanvas ?? (g.weatherCanvas = document.createElement('canvas'))
        const k = Math.min(1, Math.sqrt(WEATHER_PIXELS / Math.max(1, canvas.width * canvas.height)))
        const w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k))
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
        const ctx = cv.getContext('2d')
        if (ctx) {
          const s = among.boxScale
          const now = Date.now() / 1000
          ctx.setTransform(w / (rect.w * s), 0, 0, h / (rect.h * s), 0, 0)
          among.sim.frame(ctx, { x: -rect.x * s, y: -rect.y * s, s, w: rect.w * s, h: rect.h * s }, now, now - weatherAt, animateHere)
          weatherAt = now
          weatherKey += animateHere ? 0 : 1
          paintWeather = { canvas: cv, height: among.height * grid.size, key: weatherKey }
        }
      }
      // The painting first, into its texture (the part in view, the canvas's size); while its shaders build, the
      // background colour, and a look again soon (an animated map looks every frame anyway)
      const paintTexture = painted && pack && g.painter ? g.painter.render({
        width: canvas.width, height: canvas.height, view: rect, grid, background: hexToRgb(background),
        settings: painter ?? { style: 'storybook', kind: 'world', animated: false },
        time: paintAnimated ? (performance.now() - start) / 1000 + 1 : 0, light, wind,
        lines: under ? { look: under, line: terrainLine, glow: terrainGlow, fog: fog && gridOnlySeen ? g.fog : null, fogKey } : null,
        weather: paintWeather, cover: Boolean(under) && looks.cover === 1,
      }) : null
      const painterDrew = Boolean(paintTexture && under && g.painter?.gridDrawn)
      const cover = painterDrew ? looks.cover : 0
      const shaderLook = painterDrew ? looks.shader : gridLooks(grid, false).shader
      const [shaderLine, shaderGlow] = painterDrew ? [line, glow] : widths(shaderLook)
      if (painted && !animated && g.painter?.state === 'building') poll = window.setTimeout(draw, 150)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(g.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, g.quad)
      gl.enableVertexAttribArray(g.position)
      gl.vertexAttribPointer(g.position, 2, gl.FLOAT, false, 0, 0)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, paintTexture)
      gl.uniform1i(u.uPaint, 2)
      gl.uniform1f(u.uHasPaint, paintTexture ? 1 : 0)
      gl.uniform3f(u.uTint, ...light.tint)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, g.map)
      gl.uniform1i(u.uMap, 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, g.fog)
      gl.uniform1i(u.uFog, 1)
      gl.uniform2f(u.uRes, canvas.width, canvas.height)
      gl.uniform2f(u.uWorld, width, height)
      gl.uniform4f(u.uView, rect.x, rect.y, rect.w, rect.h)
      gl.uniform2f(u.uTexSize, composite?.width ?? 1, composite?.height ?? 1)
      gl.uniform3f(u.uBackground, ...hexToRgb(background))
      gl.uniform1f(u.uHasMap, composite ? 1 : 0)
      gl.uniform1f(u.uHasFog, fog ? 1 : 0)
      gl.uniform2f(u.uFogSize, grid.cols, grid.rows)
      gl.uniform1f(u.uGridType, grid.type === 'hex' ? 2 : grid.type === 'square' ? 1 : 0)
      gl.uniform1f(u.uShowGrid, showGrid ? 1 : 0)
      gl.uniform1f(u.uSize, grid.size)
      gl.uniform2f(u.uOrigin, grid.x, grid.y)
      const look = shaderLook ?? grid
      gl.uniform3f(u.uGridColor, ...hexToRgb(look.color))
      gl.uniform1f(u.uGridOpacity, look.opacity)
      gl.uniform1f(u.uGridMode, look.mode === 'inverse' ? 2 : look.mode === 'contrast' ? 1 : 0)
      gl.uniform1f(u.uLine, shaderLook ? shaderLine : 0)
      // Plan 59: the lines' style and glow
      gl.uniform1f(u.uGridStyle, look.style === 'dot' ? 1 : look.style === 'crosshair' ? 2 : 0)
      gl.uniform1f(u.uGlow, shaderLook ? shaderGlow : 0)
      gl.uniform3f(u.uGlowColor, ...hexToRgb(look.glow_color ?? '#6cc9e0'))
      gl.uniform1f(u.uGlowOpacity, look.glow_opacity ?? 0.6)
      gl.uniform1f(u.uMode, display === 'flat' ? 0 : display === 'edit' ? 2 : 1)
      gl.uniform1f(u.uStyle, Math.max(0, FOG_STYLES.indexOf(fogLook.style)))
      gl.uniform3f(u.uFog1, ...hexToRgb(fogLook.colors[0]))
      gl.uniform3f(u.uFog2, ...hexToRgb(fogLook.colors[1]))
      gl.uniform3f(u.uFog3, ...hexToRgb(fogLook.colors[2]))
      gl.uniform1f(u.uFxSize, fogLook.size)
      gl.uniform1f(u.uFxIntensity, fogLook.intensity)
      gl.uniform1f(u.uEdge, fogLook.edge)
      gl.uniform1f(u.uKnown, fogLook.known)
      gl.uniform1f(u.uTime, ((Date.now() / 1000) % 10000) * (display === 'soft' && !still ? fogLook.motion : 0))
      gl.uniform1f(u.uSeeThrough, seeThrough)
      gl.uniform1f(u.uGridSeen, gridOnlySeen ? 1 : 0)
      gl.uniform1f(u.uGridCover, cover)
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, (cover === 1 && g.painter?.coverTexture) || g.noCover)
      gl.uniform1i(u.uCover, 3)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      if (props.onReady && pictureIn && (!painted || (pack && g.painter?.complete))) props.onReady(canvas)
      if (animated) frame = requestAnimationFrame(draw)
    }
    if (g && fog) {
      const { gl } = g
      const bytes = fogBytes(fog, grid)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, g.fog)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, grid.cols, grid.rows, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes)
    }
    draw()
    return () => { cancelAnimationFrame(frame); window.clearTimeout(poll) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixels, composite, grid, showGrid, fog, display, lookKey, seeThrough, gridOnlySeen, animated, width, height, rect, background, lineZoom,
    painted, paintVersion, painterKey, light, wind[0], wind[1], among])

  return <canvas ref={canvasRef} className="map-canvas" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} aria-label="Map" />
}

/** No WebGL: the picture, flat fog and the grid's outlines on a 2D canvas (its part of the map). */
function drawFallback(canvas: HTMLCanvasElement, composite: HTMLCanvasElement | null, props: Props, scale: number, rect: Rect) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { fog, showGrid } = props
  // (plan 87: the top grid's look, else the terrain's)
  const look = gridLooks(props.grid, false).shader
  const grid = { ...props.grid, ...(look ?? { line: 0 }) }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = props.background ?? '#000000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(scale, 0, 0, scale, -rect.x * scale, -rect.y * scale)
  if (composite) ctx.drawImage(composite, 0, 0, props.width, props.height)
  if (grid.type === 'none') return
  const many = grid.cols * grid.rows > 6000
  for (let r = 0; r < grid.rows; r += 1) {
    for (let c = 0; c < grid.cols; c += 1) {
      if (!inGrid(grid, [c, r])) continue
      const state = fog ? fog[r * grid.cols + c] : 2
      const poly = tilePolygon(grid, c, r)
      if (state < 2 || (showGrid && !many)) {
        ctx.beginPath()
        poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
      }
      if (state === 0) { ctx.fillStyle = props.seeThrough ? 'rgba(0,0,0,0.6)' : '#000'; ctx.fill() }
      else if (state === 1) { ctx.fillStyle = 'rgba(70,70,70,0.55)'; ctx.fill() }
      if (showGrid && !many && grid.line > 0 && !(props.gridOnlySeen && state === 0)) {
        ctx.strokeStyle = grid.color
        ctx.fillStyle = grid.color
        ctx.globalAlpha = grid.opacity
        ctx.lineWidth = (grid.line * (props.lineZoom ?? 1)) / props.quality
        if (grid.style === 'dot' || grid.style === 'crosshair') {
          // Plan 59 (no WebGL): dots on the corners, or each side's ends only (a fifth of it)
          poly.forEach(([x, y], i) => {
            if (grid.style === 'dot') { ctx.beginPath(); ctx.arc(x, y, Math.max(ctx.lineWidth * 1.6, 1.4), 0, Math.PI * 2); ctx.fill(); return }
            const [nx, ny] = poly[(i + 1) % poly.length]
            ctx.beginPath()
            ctx.moveTo(x, y); ctx.lineTo(x + (nx - x) * 0.2, y + (ny - y) * 0.2)
            ctx.moveTo(nx, ny); ctx.lineTo(nx + (x - nx) * 0.2, ny + (y - ny) * 0.2)
            ctx.stroke()
          })
        } else {
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      }
    }
  }
}
