/**
 * The map painter's renderer (plans 47, 48), in the map renderer's WebGL context: it draws the part of the map in view
 * into a texture the size of the canvas, which the map shader puts under the pictures. Two passes: the ground (terrain,
 * routes: painter/shader.ts, one full-canvas pass) and the sprites (scenery, boundaries, rivers' waterfalls, effects and features:
 * painter/sprites.ts, one instanced draw over it); at night, a bloom over them (painter/bloom.ts: small passes at a
 * quarter size; plan 53: by day too where something glows by nature). The painting's texture keeps in its alpha how
 * much each pixel lights itself (the bloom's light). Data changes upload textures and the sprites' instances once; a still painting is drawn
 * again only when the view changes. With the map's grid over the terrain (plan 61), the ground goes into a texture of
 * its own and a small grid pass (painter/gridPass.ts) draws it with the grid's lines under the sprites.
 * Plan 87: the map weather's layer at the map's height goes in that pass too (over the ground, under the sprites); then
 * a cover pass draws the sprites' cover and height into a texture of its own (`coverTexture`: the map shader's top
 * grid shows only where they cover the terrain), and a veil pass (painter/weatherPass.ts) draws the weather over what
 * stands lower than its height.
 *
 * Its ground shader is big: Windows browsers (Direct3D) take seconds to build it the first time (then the browser keeps
 * it on disk). So the programs are built for the painting's style only, in the background where the browser can
 * (KHR_parallel_shader_compile: every current browser on Windows), and nothing waits for them: until they're ready the
 * painting is the map's background colour, and the map redraws when they are. Never ask a program's link status, nor
 * use it, before it's complete: that waits for the build, and on Windows the whole browser waits with it. The sprites'
 * atlas is made in the background too (painter/atlas.ts); `onChange` says when there's something new to draw.
 */
import type { GridLook, MapGrid, MapPaint, PainterSettings, PaintPack } from '../../api/types'
import { buildAtlas, loadArtImage, slotKey, type Atlas } from './atlas'
import { paintTextures, PALETTE_ROWS } from './data'
import { bakeLighting, type LightFootprints } from './lighting'
import { PlacedLightPass } from './placedLights'
import { daylight, type Daylight } from './daylight'
import { DEFAULT_MATERIALS, resolveMaterials, withMaterials, type Materials } from './materials'
import { BLOOM_FRAGMENT, BLOOM_VERTEX } from './bloom'
import { GRID_PASS_FRAGMENT } from './gridPass'
import { VEIL_FRAGMENT } from './weatherPass'
import { PAINT_FRAGMENT, PAINT_VERTEX } from './shader'
import { SPRITE_FRAGMENT, SPRITE_VERTEX } from './spriteShader'
import { typeOf } from './pack'
import { packSpriteShape, paintSprites, cutawayOpacity, type Sprite } from './sprites'

type Style = PainterSettings['style']

interface Build { name: string; program: WebGLProgram; vs: WebGLShader; fs: WebGLShader }

interface TerrainTexture {
  texture: WebGLTexture
  source?: string
  pending: boolean
  ready: boolean
}

/** One style's programs: the ground pass, the sprites, the night's bloom, the grid over the terrain (plan 61) and the
 *  weather among the map (plan 87), the weather's veil over low things. */
interface Programs {
  builds: [Build, Build, Build, Build, Build]
  status: PainterState
  ground: Record<string, WebGLUniformLocation | null>
  sprites: Record<string, WebGLUniformLocation | null>
  bloom: Record<string, WebGLUniformLocation | null>
  grid: Record<string, WebGLUniformLocation | null>
  veil: Record<string, WebGLUniformLocation | null>
}

/** Starts building a program (its status isn't asked here: see the top). */
function startBuild(gl: WebGLRenderingContext, vertex: string, fragment: string, name: string): Build {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    return s
  }
  const vs = shader(gl.VERTEX_SHADER, vertex)
  const fs = shader(gl.FRAGMENT_SHADER, fragment)
  const program = gl.createProgram()!
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  return { name, program, vs, fs }
}

/** A finished build: did it link? (logs why not) */
function built(gl: WebGLRenderingContext, b: Build): boolean {
  if (gl.getProgramParameter(b.program, gl.LINK_STATUS)) return true
  const log = [b.vs, b.fs].map((s) => gl.getShaderInfoLog(s)).filter(Boolean).join(' ')
  console.error(`Map painter (${b.name}) did not build:`, log || gl.getProgramInfoLog(b.program) || '(no log)',
    gl.isContextLost() ? '(the GPU context was lost)' : '')
  return false
}

// How many painters are still building (the painter's tools say so: the first time on Windows takes seconds)
let building = 0
const listeners = new Set<() => void>()
const changed = (by: number) => { building += by; listeners.forEach((l) => l()) }
export const paintersBuilding = () => building
export function onPaintersBuilding(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export type PainterState = 'building' | 'ready' | 'failed'

/** Floats per sprite instance: aBase 4, aBox 4, aUV 4, aMove 4, aPath 4. */
const FLOATS = 24
const ATTRIBUTES: [string, number][] = [['aBase', 0], ['aBox', 4], ['aUV', 8], ['aMove', 12], ['aPath', 16], ['aTurn', 20]]

export interface PaintView {
  /** The canvas, px. */
  width: number
  height: number
  /** The part of the map the canvas covers (map px). */
  view: { x: number; y: number; w: number; h: number }
  grid: MapGrid
  settings: PainterSettings
  background: [number, number, number]
  /** Seconds (0: still). */
  time: number
  /** The hour's light (painter/daylight.ts; default noon). */
  light?: Daylight
  /** Where the wind blows (the ocean's waves): map px direction, its length its strength. */
  wind?: [number, number]
  /** The grid's lines drawn over the ground, under the sprites (plan 61; plan 87: the terrain grid's look); none: the
   *  map draws them on top. */
  lines?: PaintGridLines | null
  /** The map weather's layer at the map's height (plan 87): drawn over the ground, under the sprites, and veiling what
   *  stands lower than its height. */
  weather?: PaintWeather | null
  /** Draw the sprites' cover (plan 87: the map's top grid shows only where something covers the terrain). */
  cover?: boolean
}

/** The map weather's layer at the map's height (plan 87): a picture of the part in view (any size: it's stretched over
 *  the canvas), how high it reaches (map px), and a number that changes when it's drawn again (a still painting). */
export interface PaintWeather {
  canvas: HTMLCanvasElement
  height: number
  key: number
}

/** The grid over the terrain (plan 61): what the map shader would use for its lines. */
export interface PaintGridLines {
  /** Plan 87: the terrain grid's look. */
  look: GridLook
  /** The line's width and the glow's reach, canvas px (they grow with the zoom). */
  line: number
  glow: number
  /** Lines only on the tiles the fog shows the viewer (map Sets): its texture (maps/geometry.ts fogBytes), and a number
   *  that changes when it does (a still painting is drawn again then). */
  fog: WebGLTexture | null
  fogKey: number
}

interface Instancing {
  vertexAttribDivisorANGLE(index: number, divisor: number): void
  drawArraysInstancedANGLE(mode: number, first: number, count: number, primcount: number): void
}

/** #rrggbb as 0..1 channels. */
const rgb = (hex: string | undefined): [number, number, number] => [1, 3, 5].map((i) => (parseInt((hex ?? '').slice(i, i + 2), 16) || 0) / 255) as [number, number, number]

export class Painter {
  private gl: WebGLRenderingContext
  private parallel: { COMPLETION_STATUS_KHR: number } | null
  private instancing: Instancing | null
  /** Per style, built when first wanted */
  private programs = new Map<string, Programs>()
  /** The style last wanted (`state`'s) */
  private programKey = ''
  private disposed = false
  /** What the map shader gets until the painter is ready: the background colour (1 × 1). */
  private placeholder: WebGLTexture
  private placeholderColor = ''
  private quad: WebGLBuffer
  private corners: WebGLBuffer
  private instances: WebGLBuffer
  private instanceCount = 0
  private tiles: WebGLTexture
  private kinds: WebGLTexture
  private palette: WebGLTexture
  private groundDetail: TerrainTexture
  private floorFinishes: TerrainTexture
  private floorRelief: TerrainTexture
  private localLight: WebGLTexture
  private placedLight?: PlacedLightPass
  private lightFootprints: LightFootprints = new Map()
  private atlasDay: WebGLTexture
  private atlasNight: WebGLTexture
  private atlasGlow: WebGLTexture
  private atlasNormal: WebGLTexture
  /** Something in the painting glows by nature (lava, fire, magic): the bloom runs by day too. */
  private glows = false
  private counts: [number, number] = [1, 1]
  private target: WebGLTexture
  private frame: WebGLFramebuffer
  private size: [number, number] = [0, 0]
  /** The night's bloom: two quarter-size textures, blurred back and forth; its wide glow: two more of that size. */
  private glow: [WebGLTexture, WebGLTexture]
  private glowFrames: [WebGLFramebuffer, WebGLFramebuffer]
  private glowSize: [number, number] = [0, 0]
  private wide: [WebGLTexture, WebGLTexture]
  private wideFrames: [WebGLFramebuffer, WebGLFramebuffer]
  private wideSize: [number, number] = [0, 0]
  /** The ground pass alone, with the grid over the terrain (plan 61): the grid pass draws it with the lines. */
  private ground: WebGLTexture
  private groundFrame: WebGLFramebuffer
  private groundSize: [number, number] = [0, 0]
  /** Plan 87: the weather at the map's height; the sprites' cover and height. */
  private weatherTexture: WebGLTexture
  private cover: WebGLTexture
  private coverFrame: WebGLFramebuffer
  private coverSize: [number, number] = [0, 0]
  private coverDrawn = false
  /** The last painting drawn has the grid's lines in it (the map shader draws none then). */
  gridDrawn = false
  /** Plan 87: the last painting's sprites' cover (R: how much they cover the terrain; G: their surface's height), the
   *  canvas's size; null when it wasn't asked for (or nothing's drawn yet). */
  get coverTexture(): WebGLTexture | null { return this.coverDrawn ? this.cover : null }
  /** The painting's sprites (made from its data) and the atlas they're drawn from (made in the background). */
  private sprites: Sprite[] = []
  private occupied: ReadonlySet<number> = new Set()
  private hasCutaways = false
  private atlas: Atlas | null = null
  private atlasWanted = ''
  /** An atlas is being made (the painting isn't complete until it's there). */
  private atlasPending = false
  private pack: PaintPack | null = null
  private local = false
  private materials = DEFAULT_MATERIALS
  /** What the texture holds now: a still painting is drawn again only when this changes (fog strokes, the grid's
   *  lines... redraw the map, not the painting). */
  private drawn = ''
  /** Something new to draw (the atlas got ready): the map draws again. */
  onChange: (() => void) | null = null

  /** A painter for this context: its shaders start building for this style (see the top; `state` says when they're
   *  done). */
  static create(gl: WebGLRenderingContext, style: Style = 'storybook', pack?: Pick<PaintPack, 'style'> | null): Painter {
    return new Painter(gl, style, pack?.style.key === style ? resolveMaterials(pack.style.materials) : DEFAULT_MATERIALS)
  }

  private constructor(gl: WebGLRenderingContext, style: Style, materials: Materials) {
    this.gl = gl
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null
    this.instancing = gl.getExtension('ANGLE_instanced_arrays') as Instancing | null
    this.quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    this.corners = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW)
    this.instances = gl.createBuffer()!
    const texture = (filter: number = gl.NEAREST) => {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, t)
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter)
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
      return t
    }
    this.tiles = texture()
    this.kinds = texture()
    this.palette = texture()
    this.groundDetail = { texture: texture(gl.LINEAR), pending: false, ready: false }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    this.clearTerrainTexture(this.groundDetail)
    this.floorFinishes = { texture: texture(gl.LINEAR), pending: false, ready: false }
    this.clearTerrainTexture(this.floorFinishes)
    this.floorRelief = { texture: texture(gl.LINEAR), pending: false, ready: false }
    this.clearTerrainTexture(this.floorRelief)
    this.localLight = texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(12))
    this.target = texture()
    this.placeholder = texture()
    this.atlasDay = texture(gl.LINEAR)
    this.atlasNight = texture(gl.LINEAR)
    this.atlasGlow = texture(gl.LINEAR)
    this.atlasNormal = texture(gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]))
    for (const t of [this.atlasDay, this.atlasNight, this.atlasGlow, this.placeholder]) {
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    }
    this.frame = gl.createFramebuffer()!
    this.glow = [texture(gl.LINEAR), texture(gl.LINEAR)]
    this.glowFrames = [gl.createFramebuffer()!, gl.createFramebuffer()!]
    this.wide = [texture(gl.LINEAR), texture(gl.LINEAR)]
    this.wideFrames = [gl.createFramebuffer()!, gl.createFramebuffer()!]
    this.ground = texture()
    this.groundFrame = gl.createFramebuffer()!
    this.weatherTexture = texture(gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    this.cover = texture()
    this.coverFrame = gl.createFramebuffer()!
    this.prepare(style, materials)
  }

  /** The style's programs, their build started the first time (the painter's tools and the map wait for nothing). */
  private prepare(style: Style, materials: Materials): Programs {
    const key = `${style}\n${materials.key}`
    this.programKey = key
    let p = this.programs.get(key)
    if (!p) {
      const { gl } = this
      p = {
        builds: [startBuild(gl, PAINT_VERTEX, withMaterials(PAINT_FRAGMENT, materials, 'ground'), `ground, ${style}`),
          startBuild(gl, SPRITE_VERTEX, withMaterials(SPRITE_FRAGMENT, materials, 'sprites'), `sprites, ${style}`),
          startBuild(gl, BLOOM_VERTEX, BLOOM_FRAGMENT, 'bloom'),
          startBuild(gl, PAINT_VERTEX, GRID_PASS_FRAGMENT, 'grid'),
          startBuild(gl, PAINT_VERTEX, VEIL_FRAGMENT, 'veil')],
        status: 'building', ground: {}, sprites: {}, bloom: {}, grid: {}, veil: {},
      }
      this.programs.set(key, p)
      changed(1)
    }
    this.check(p)
    return p
  }

  /** The last wanted style's programs: building (the painting shows as the background colour meanwhile), ready, or
   *  failed (they stay so). */
  get state(): PainterState {
    const p = this.programs.get(this.programKey)
    return p ? this.check(p) : 'building'
  }

  /** Everything drawn as it will be: its programs built and its sprites' atlas made (a download waits for this). */
  get complete(): boolean {
    return this.state === 'ready' && !this.atlasPending && !this.groundDetail.pending && !this.floorFinishes.pending && !this.floorRelief.pending
  }

  private check(p: Programs): PainterState {
    if (p.status !== 'building' || this.disposed) return p.status
    const { gl } = this
    // Without the extension the build is done by now (compiling waited for it)
    if (this.parallel && !p.builds.every((b) => gl.getProgramParameter(b.program, this.parallel!.COMPLETION_STATUS_KHR))) return 'building'
    const ok = p.builds.every((b) => built(gl, b))
    p.status = ok ? 'ready' : 'failed'
    changed(-1)
    if (ok) {
      const names = (program: WebGLProgram, list: string[]) => Object.fromEntries(list.map((n) => [n, gl.getUniformLocation(program, n)]))
      const lighting = ['uLocalLight', 'uPlacedLight', 'uHasPlacedLight', 'uLightCount', 'uLightGrid', 'uAmbientDirection', 'uEmission']
      p.ground = names(p.builds[0].program, ['uRes', 'uView', 'uCount', 'uTiles', 'uKinds', 'uPalette', 'uGroundDetail',
        'uFloorFinishes', 'uHasFloorFinishes', 'uFloorRelief', 'uHasFloorRelief',
        'uBackground', 'uGridType', 'uSize', 'uOrigin', 'uTime', 'uTint', 'uNight', 'uWind', 'uLocal', ...lighting])
      p.sprites = names(p.builds[1].program, ['uView', 'uTime', 'uAtlas', 'uNightAtlas', 'uGlowAtlas', 'uLight', 'uNight',
        'uGlowColor', 'uPalette', 'uPx', 'uEmitPass', 'uNormalAtlas', 'uFloorFinishes', 'uHasFloorFinishes', 'uRiseMax', 'uCoverLocal', 'uCoverTile', ...lighting])
      p.bloom = names(p.builds[2].program, ['uTex', 'uStep', 'uMode', 'uAmount'])
      p.grid = names(p.builds[3].program, ['uRes', 'uView', 'uGround', 'uFog', 'uHasFog', 'uGridSeen', 'uFogSize', 'uGridType', 'uSize', 'uOrigin',
        'uGridColor', 'uGridOpacity', 'uGridMode', 'uLine', 'uGridStyle', 'uGlow', 'uGlowColor', 'uGlowOpacity', 'uLines', 'uWeather', 'uHasWeather'])
      p.veil = names(p.builds[4].program, ['uRes', 'uWeather', 'uCover', 'uHeight', 'uRiseMax'])
    }
    return p.status
  }

  /** The painting to draw (on this grid, its types drawn as the style's pack says). */
  setData(paint: MapPaint, grid: MapGrid, pack: PaintPack | null, local = false) {
    if (this.disposed) return
    const { gl } = this
    const t = paintTextures(paint, grid, pack)
    this.counts = [t.cols, t.rows]
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const upload = (tex: WebGLTexture, w: number, h: number, bytes: Uint8Array) => {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    }
    upload(this.tiles, t.cols, t.rows, t.tiles)
    upload(this.kinds, t.cols, t.rows, t.kinds)
    upload(this.palette, 256, PALETTE_ROWS, t.palette)
    if (local && pack?.style.materials?.lighting?.look === 'grid') {
      const lighting = bakeLighting(paint, grid, pack, this.lightFootprints)
      upload(this.localLight, t.cols, t.rows * 3, lighting.field)
      if (lighting.samples.length) this.placedLight ??= new PlacedLightPass(gl)
      this.placedLight?.upload(t.cols, t.rows, lighting.samples, lighting.animated)
    } else {
      this.placedLight?.dispose()
      this.placedLight = undefined
      this.lightFootprints.clear()
    }
    this.setTerrainTexture(this.groundDetail, pack?.ground_detail)
    this.setTerrainTexture(this.floorFinishes, pack?.floor_finishes)
    this.setTerrainTexture(this.floorRelief, pack?.floor_relief)
    this.pack = pack
    this.local = local
    this.materials = pack ? resolveMaterials(pack.style.materials) : DEFAULT_MATERIALS
    if (pack) this.prepare(pack.style.key, this.materials)
    this.sprites = paintSprites(paint, grid, pack, local)
    this.hasCutaways = this.sprites.some((sprite) => sprite.cutaway)
    // what glows by nature: lava (ground, lakes, rivers), sprites' glow parts, glowing particles, lava falls
    this.glows = this.sprites.some((s) => s.particle?.glow || s.fall?.lava || (s.name && pack && packSpriteShape(pack, s.name)?.glow))
      || paint.palette.some((e) => {
        const art = typeOf(pack, e.type)?.art
        return Boolean(art && (art.emission || art.liquid === 'lava' || art.look === 'lava' || art.patterns?.some((p) => p.kind === 'lava')))
      })
    this.updateSprites()
    this.drawn = ''
  }

  setOccupied(tiles?: ReadonlySet<number>): boolean {
    const next = tiles ?? new Set<number>()
    if (next.size === this.occupied.size && [...next].every((tile) => this.occupied.has(tile))) return false
    this.occupied = next
    if (!this.hasCutaways || this.disposed) return false
    this.uploadSpriteInstances()
    this.drawn = ''
    return true
  }

  private clearTerrainTexture(layer: TerrainTexture) {
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, layer.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]))
  }

  private setTerrainTexture(layer: TerrainTexture, source: string | undefined) {
    if (layer.source === source) return
    layer.source = source
    layer.pending = Boolean(source)
    layer.ready = false
    this.clearTerrainTexture(layer)
    if (!source) return
    loadArtImage(source).then((image) => {
      const { gl } = this
      if (this.disposed || layer.source !== source) return
      layer.pending = false
      if (gl.isContextLost()) return
      gl.bindTexture(gl.TEXTURE_2D, layer.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      layer.ready = true
      this.drawn = ''
      this.onChange?.()
    }).catch((error) => {
      if (this.disposed || layer.source !== source) return
      layer.pending = false
      console.error('Map painter: ground material did not draw', error)
      this.onChange?.()
    })
  }

  /** The sprites' instances from the atlas we have; a new atlas made in the background when sprites need one. */
  private updateSprites() {
    const { gl, pack } = this
    const wanted = this.sprites.filter((s) => !s.glow && !s.box && !s.particle && !s.fall).map((s) => ({ name: s.name, colors: s.colors, px: s.px }))
    const key = pack ? `${pack.version}|${[...new Set(wanted.map(slotKey))].sort().join(';')}` : ''
    if (pack && wanted.length && key !== this.atlasWanted && typeof document !== 'undefined') {
      this.atlasWanted = key
      this.atlasPending = true
      const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number || 2048)
      buildAtlas(pack, wanted, max).then((atlas) => {
        if (this.disposed || this.atlasWanted !== key) return
        this.atlasPending = false
        this.atlas = atlas
        this.uploadAtlas(atlas)
        this.uploadSpriteInstances()
        this.drawn = ''
        this.onChange?.()
      }).catch((e) => { this.atlasPending = false; console.error('Map painter: the sprites did not draw', e) })
    }
    this.uploadSpriteInstances()
  }

  /** Both cutaway forms share the atlas. Changes in occupancy only update the instance buffer. */
  private uploadSpriteInstances() {
    const { gl } = this
    const slots = this.atlas?.slots
    const data = new Float32Array(this.sprites.length * FLOATS)
    let n = 0
    for (const s of this.sprites) {
      const opacity = cutawayOpacity(s, this.occupied)
      if (opacity === 0) continue
      if (s.particle) {
        const p = s.particle
        data.set([s.x, s.y, s.w, s.h, p.shape, p.lift, p.opacity, 3, p.entry, p.row, p.glow ? 1 : 0, p.night ? 1 : 0,
          p.motion, s.amount, s.speed, s.phase, p.spin, p.twinkle, 0, 0], n * FLOATS)
        n += 1
        continue
      }
      if (s.fall) {
        const f = s.fall
        data.set([s.x, s.y, f.dx, f.dy, f.half, s.h, f.mode, 4, f.entry, f.lava ? 1 : 0, s.phase, f.slope ? 1 : 0,
          f.wx, f.wy, 0, 0, 0, 0, 0, 0], n * FLOATS)
        n += 1
        continue
      }
      if (s.box) {
        const b = s.box
        const profile = (b.plan ? 3 : 0) + (b.cliff ? 1 : 0)
        // (a slope's corner, a cone: its two outward sides in place of Q and the outward side)
        data.set(b.cone ? [s.x, s.y, b.cone[0], b.cone[1], b.thick, s.h, b.plan ? 5 : 2, 2, b.entry, b.look, b.gaps, s.phase,
          b.cone[2], b.cone[3], b.run ?? 0, 0, 0, 0, 0, 0, b.strict ? 1 : 0]
          : [s.x, s.y, b.qx, b.qy, b.thick, s.h, profile, 2, b.entry, b.look, b.gaps, s.phase, b.outX, b.outY,
            b.run ?? 0, b.frameLook ?? b.joined ?? 0, 0, 0, 0, 0, b.strict ? 1 : 0], n * FLOATS)
        n += 1
        continue
      }
      const slot = s.glow ? { u0: 0, v0: 0, u1: 0, v1: 0, night: false, glow: false } : slots?.get(slotKey(s))
      if (!slot) continue
      // (aBox.w: 1 a glow; a picture's 0 or less: minus how much of its foot fades)
      const projection = (s.flip ? -1 : 1) * (s.spinAspect ?? 1)
      data.set([s.x, s.y, s.w, s.h, s.ax, s.ay, projection, s.glow ? 1 : -(s.fade ?? 0), slot.u0, slot.v0, slot.u1, slot.v1,
        s.sway, s.phase, s.spin, (slot.night ? 1 : 0) + (slot.glow ? 2 : 0), s.motion, s.amount, s.speed, s.blink,
        s.angle ?? 0, opacity, s.lightHeight ?? 0, 0], n * FLOATS)
      n += 1
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, Math.max(1, n) * FLOATS), gl.STATIC_DRAW)
    this.instanceCount = n
  }

  private uploadAtlas(atlas: Atlas) {
    const { gl } = this
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    for (const [tex, canvas] of [[this.atlasDay, atlas.day], [this.atlasNight, atlas.night], [this.atlasGlow, atlas.glow]] as const) {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      if (canvas) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.bindTexture(gl.TEXTURE_2D, this.atlasNormal)
    if (atlas.normal) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.normal)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]))
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  /** The night's bloom over the drawn painting: its bright parts at a quarter size, blurred near then wide, added back;
   *  then the wide glow (plan 52): that bloom blurred again, about two and a half times as far, added at half its
   *  strength (at the same quarter size: a smaller texture shimmered as things moved). */
  private bloom(program: WebGLProgram, u: Record<string, WebGLUniformLocation | null>, v: PaintView, night: number) {
    const { gl } = this
    const w = Math.max(1, Math.ceil(v.width / 4)), h = Math.max(1, Math.ceil(v.height / 4))
    const size = (textures: WebGLTexture[], frames: WebGLFramebuffer[], tw: number, th: number) => textures.forEach((tex, i) => {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frames[i])
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    })
    if (this.glowSize[0] !== w || this.glowSize[1] !== h) {
      size(this.glow, this.glowFrames, w, h)
      this.glowSize = [w, h]
    }
    if (this.wideSize[0] !== w || this.wideSize[1] !== h) {
      size(this.wide, this.wideFrames, w, h)
      this.wideSize = [w, h]
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    const pos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    gl.activeTexture(gl.TEXTURE0 + 6)
    gl.uniform1i(u.uTex, 6)
    // (to: a glow texture 0 or 1, a wide one 2 or 3, the painting -1)
    const pass = (from: WebGLTexture, to: number, mode: number, step: [number, number], amount: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to < 0 ? this.frame : to < 2 ? this.glowFrames[to] : this.wideFrames[to - 2])
      if (to < 0) gl.viewport(0, 0, v.width, v.height)
      else gl.viewport(0, 0, w, h)
      gl.bindTexture(gl.TEXTURE_2D, from)
      gl.uniform1f(u.uMode, mode)
      gl.uniform2f(u.uStep, step[0], step[1])
      gl.uniform1f(u.uAmount, amount)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }
    gl.disable(gl.BLEND)
    // bright parts (less of them toward dusk), then near and wide blurs
    pass(this.target, 0, 0, [1 / v.width, 1 / v.height], 0)
    pass(this.glow[0], 1, 1, [1.5 / w, 0], 0)
    pass(this.glow[1], 0, 1, [0, 1.5 / h], 0)
    pass(this.glow[0], 1, 1, [3.5 / w, 0], 0)
    pass(this.glow[1], 0, 1, [0, 3.5 / h], 0)
    // the wide glow: the bloom blurred on, in two widening pairs
    pass(this.glow[0], 3, 1, [3 / w, 0], 0)
    pass(this.wide[1], 2, 1, [0, 3 / h], 0)
    pass(this.wide[0], 3, 1, [6.5 / w, 0], 0)
    pass(this.wide[1], 2, 1, [0, 6.5 / h], 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    // (by day, under the daylight, less of it shows)
    pass(this.glow[0], -1, 2, [0, 0], 0.9 * (0.35 + 0.65 * night))
    pass(this.wide[0], -1, 3, [0, 0], 0.45 * (0.25 + 0.75 * night))
    gl.disable(gl.BLEND)
    gl.disableVertexAttribArray(pos)
  }

  /** Draws the painting for this view into its texture, and returns it (the map shader samples it per pixel); until
   *  the painter is ready (or if it failed), a texture of the background colour. Null once disposed. */
  render(v: PaintView): WebGLTexture | null {
    const { gl } = this
    if (this.disposed) return null
    const style = v.settings.style
    const programs = this.prepare(style, this.pack?.style.key === style ? this.materials : DEFAULT_MATERIALS)
    if (programs.status !== 'ready') {
      this.gridDrawn = false
      this.coverDrawn = false
      const color = v.background.join()
      if (color !== this.placeholderColor) {
        this.placeholderColor = color
        gl.bindTexture(gl.TEXTURE_2D, this.placeholder)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...v.background.map((c) => Math.round(c * 255)), 255]))
      }
      return this.placeholder
    }
    const light = v.light ?? daylight(null, this.local && this.pack?.style.materials?.lighting?.look === 'grid')
    const emission = light.emission ?? 1
    const lines = v.lines && v.grid.type !== 'none' ? v.lines : null
    const weather = v.weather ?? null
    const finish = Boolean(lines || weather) // the ground into its own texture, then the grid pass
    const cover = Boolean(v.cover || weather)
    const g = v.grid
    const look = lines?.look
    const key = JSON.stringify([v.width, v.height, v.view, g.size, g.x, g.y, g.type, v.settings.style, v.background, light, v.wind,
      lines && look && [lines.line, lines.glow, lines.fog ? lines.fogKey : 0, g.cols, g.rows, look.color, look.opacity, look.mode, look.style, look.glow_color, look.glow_opacity],
      weather && [weather.key, weather.height], cover])
    if (!v.time && key === this.drawn) return this.target
    this.drawn = v.time ? '' : key
    this.gridDrawn = Boolean(lines)
    this.coverDrawn = cover
    if (this.size[0] !== v.width || this.size[1] !== v.height) {
      gl.bindTexture(gl.TEXTURE_2D, this.target)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, v.width, v.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0)
      this.size = [v.width, v.height]
    }
    // (with the grid over the terrain, or the weather among the map, the ground into its own texture first)
    if (finish && (this.groundSize[0] !== v.width || this.groundSize[1] !== v.height)) {
      gl.bindTexture(gl.TEXTURE_2D, this.ground)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, v.width, v.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFrame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ground, 0)
      this.groundSize = [v.width, v.height]
    }
    if (cover && (this.coverSize[0] !== v.width || this.coverSize[1] !== v.height)) {
      gl.bindTexture(gl.TEXTURE_2D, this.cover)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, v.width, v.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.coverFrame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cover, 0)
      this.coverSize = [v.width, v.height]
    }
    if (cover) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.coverFrame)
      gl.viewport(0, 0, v.width, v.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    if (weather) {
      // (rows flipped: the painting's texture has the map's top at its top row; the canvas is premultiplied as kept)
      gl.bindTexture(gl.TEXTURE_2D, this.weatherTexture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, weather.canvas)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    }
    if (emission > 0) this.placedLight?.draw(v.time)
    gl.bindFramebuffer(gl.FRAMEBUFFER, finish ? this.groundFrame : this.frame)
    gl.viewport(0, 0, v.width, v.height)
    const [ground, sprites, bloom, gridPass, veil] = programs.builds.map((b) => b.program)
    const bind = (unit: number, tex: WebGLTexture, uniform: WebGLUniformLocation | null) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.uniform1i(uniform, unit)
    }
    const bindLighting = (u: Record<string, WebGLUniformLocation | null>, unit: number) => {
      if (!u.uLocalLight) return
      gl.uniform2f(u.uLightCount, this.counts[0], this.counts[1])
      gl.uniform4f(u.uLightGrid, v.grid.x, v.grid.y, v.grid.size, v.grid.type === 'hex' ? 2 : 1)
      gl.uniform3f(u.uAmbientDirection, ...(light.direction ?? [0, -.47, .88]))
      gl.uniform1f(u.uEmission, emission)
      bind(unit, this.localLight, u.uLocalLight)
      gl.uniform1f(u.uHasPlacedLight, this.placedLight?.active ? 1 : 0)
      bind(0, this.placedLight?.active ? this.placedLight.texture : this.placeholder, u.uPlacedLight)
    }
    // The ground: one pass
    gl.disable(gl.BLEND)
    gl.useProgram(ground)
    const u = programs.ground
    gl.uniform2f(u.uRes, v.width, v.height)
    gl.uniform4f(u.uView, v.view.x, v.view.y, v.view.w, v.view.h)
    gl.uniform1f(u.uGridType, v.grid.type === 'hex' ? 2 : 1)
    gl.uniform1f(u.uSize, v.grid.size)
    gl.uniform2f(u.uOrigin, v.grid.x, v.grid.y)
    gl.uniform1f(u.uTime, v.time)
    gl.uniform2f(u.uCount, this.counts[0], this.counts[1])
    gl.uniform3f(u.uBackground, ...v.background)
    gl.uniform3f(u.uTint, ...light.tint)
    gl.uniform1f(u.uNight, light.night)
    gl.uniform2f(u.uWind, ...(v.wind ?? [0.45, 0.12]))
    gl.uniform1f(u.uLocal, this.local ? 1 : 0)
    bind(3, this.tiles, u.uTiles)
    bind(4, this.kinds, u.uKinds)
    bind(5, this.palette, u.uPalette)
    if (u.uGroundDetail) bind(6, this.groundDetail.texture, u.uGroundDetail)
    if (u.uFloorFinishes) {
      bind(2, this.floorFinishes.texture, u.uFloorFinishes)
      gl.uniform1f(u.uHasFloorFinishes, this.floorFinishes.ready ? 1 : 0)
    }
    if (u.uFloorRelief) {
      bind(1, this.floorRelief.texture, u.uFloorRelief)
      gl.uniform1f(u.uHasFloorRelief, this.floorRelief.ready ? 1 : 0)
    }
    bindLighting(u, 7)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    const pos = gl.getAttribLocation(ground, 'aPos')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.disableVertexAttribArray(pos)
    // The grid over the terrain (plan 61) and the weather among the map (plan 87): the ground with them into the
    // painting's texture
    if (finish) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
      gl.useProgram(gridPass)
      const l = programs.grid
      gl.uniform2f(l.uRes, v.width, v.height)
      gl.uniform4f(l.uView, v.view.x, v.view.y, v.view.w, v.view.h)
      bind(3, this.ground, l.uGround)
      bind(1, lines?.fog ?? this.placeholder, l.uFog)
      bind(2, weather ? this.weatherTexture : this.placeholder, l.uWeather)
      gl.uniform1f(l.uHasWeather, weather ? 1 : 0)
      gl.uniform1f(l.uLines, lines ? 1 : 0)
      gl.uniform1f(l.uHasFog, lines?.fog ? 1 : 0)
      gl.uniform1f(l.uGridSeen, lines?.fog ? 1 : 0)
      gl.uniform2f(l.uFogSize, g.cols, g.rows)
      gl.uniform1f(l.uGridType, g.type === 'hex' ? 2 : 1)
      gl.uniform1f(l.uSize, g.size)
      gl.uniform2f(l.uOrigin, g.x, g.y)
      gl.uniform3f(l.uGridColor, ...rgb(look?.color))
      gl.uniform1f(l.uGridOpacity, look?.opacity ?? 0)
      gl.uniform1f(l.uGridMode, look?.mode === 'inverse' ? 2 : look?.mode === 'contrast' ? 1 : 0)
      gl.uniform1f(l.uLine, lines?.line ?? 0)
      gl.uniform1f(l.uGridStyle, look?.style === 'dot' ? 1 : look?.style === 'crosshair' ? 2 : 0)
      gl.uniform1f(l.uGlow, lines?.glow ?? 0)
      gl.uniform3f(l.uGlowColor, ...rgb(look?.glow_color ?? '#6cc9e0'))
      gl.uniform1f(l.uGlowOpacity, look?.glow_opacity ?? 0.6)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
      const at = gl.getAttribLocation(gridPass, 'aPos')
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      gl.disableVertexAttribArray(at)
    }
    // The sprites over it, nearest last (premultiplied: the atlas was uploaded so)
    const glowing = emission > 0 && (light.night > 0.03 || this.glows)
    const inst = this.instancing
    if (this.instanceCount && inst) {
      gl.enable(gl.BLEND)
      // (premultiplied colour; the alpha keeps the ground's light, covered by what stands on it)
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(sprites)
      const s = programs.sprites
      gl.uniform4f(s.uView, v.view.x, v.view.y, v.view.w, v.view.h)
      gl.uniform1f(s.uTime, v.time)
      gl.uniform3f(s.uLight, ...light.tint)
      gl.uniform1f(s.uNight, light.night)
      const glow = this.pack?.style.light ?? '#ffd27a'
      gl.uniform3f(s.uGlowColor, ...rgb(glow))
      bind(6, this.atlasDay, s.uAtlas)
      bind(7, this.atlasNight, s.uNightAtlas)
      bind(2, this.atlasGlow, s.uGlowAtlas) // (unit 2: free here; the map binds its painting there after)
      gl.uniform1f(s.uEmitPass, 0)
      bind(5, this.palette, s.uPalette)
      bindLighting(s, 3)
      if (s.uNormalAtlas) bind(4, this.atlasNormal, s.uNormalAtlas)
      if (s.uFloorFinishes) {
        bind(1, this.floorFinishes.texture, s.uFloorFinishes)
        gl.uniform1f(s.uHasFloorFinishes, this.floorFinishes.ready ? 1 : 0)
      }
      gl.uniform1f(s.uPx, v.view.w / v.width)
      const riseMax = v.grid.size * 4
      gl.uniform1f(s.uRiseMax, riseMax)
      gl.uniform1f(s.uCoverLocal, this.local ? 1 : 0)
      gl.uniform1f(s.uCoverTile, v.grid.size)
      const used: number[] = []
      gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
      const corner = gl.getAttribLocation(sprites, 'aCorner')
      gl.enableVertexAttribArray(corner)
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
      used.push(corner)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
      for (const [name, offset] of ATTRIBUTES) {
        const at = gl.getAttribLocation(sprites, name)
        if (at < 0) continue
        gl.enableVertexAttribArray(at)
        gl.vertexAttribPointer(at, 4, gl.FLOAT, false, FLOATS * 4, offset * 4)
        inst.vertexAttribDivisorANGLE(at, 1)
        used.push(at)
      }
      inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, this.instanceCount)
      // what they light (glow parts, night lights at night, fires, glowing particles) added into the alpha
      if (glowing) {
        gl.colorMask(false, false, false, true)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.uniform1f(s.uEmitPass, 1)
        inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, this.instanceCount)
        gl.colorMask(true, true, true, true)
      }
      // their cover and height (plan 87), into their own texture (cleared above)
      if (cover) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.coverFrame)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.uniform1f(s.uEmitPass, 2)
        inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, this.instanceCount)
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
      }
      // (attributes are shared with the other programs: put them back as they were)
      for (const at of used) {
        inst.vertexAttribDivisorANGLE(at, 0)
        gl.disableVertexAttribArray(at)
      }
      gl.disable(gl.BLEND)
      // The weather among the map veils what stands lower than its height (plan 87); the painting's alpha (the bloom's
      // light) is kept
      if (weather) {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
        gl.useProgram(veil)
        const w = programs.veil
        gl.uniform2f(w.uRes, v.width, v.height)
        bind(2, this.weatherTexture, w.uWeather)
        bind(3, this.cover, w.uCover)
        gl.uniform1f(w.uHeight, weather.height)
        gl.uniform1f(w.uRiseMax, riseMax)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
        const at = gl.getAttribLocation(veil, 'aPos')
        gl.enableVertexAttribArray(at)
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        gl.disableVertexAttribArray(at)
        gl.disable(gl.BLEND)
      }
    }
    // What lights itself glows over a larger area (painter/bloom.ts): at night, and by day where something glows by nature
    if (glowing) this.bloom(bloom, programs.bloom, v, light.night)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return this.target
  }

  /** Frees its GL objects; it does nothing after this (a late call can't touch deleted objects). */
  dispose() {
    if (this.disposed) return
    const { gl } = this
    for (const p of this.programs.values()) {
      if (p.status === 'building') changed(-1)
      for (const b of p.builds) {
        gl.deleteProgram(b.program)
        gl.deleteShader(b.vs)
        gl.deleteShader(b.fs)
      }
    }
    this.disposed = true
    this.placedLight?.dispose()
    const textures = [this.tiles, this.kinds, this.palette, this.groundDetail.texture, this.floorFinishes.texture, this.floorRelief.texture, this.localLight, this.target, this.placeholder,
      this.atlasDay, this.atlasNight, this.atlasGlow, this.atlasNormal, this.ground, this.weatherTexture, this.cover, ...this.glow, ...this.wide]
    for (const t of textures) gl.deleteTexture(t)
    for (const f of [...this.glowFrames, ...this.wideFrames, this.groundFrame, this.coverFrame]) gl.deleteFramebuffer(f)
    gl.deleteFramebuffer(this.frame)
    for (const b of [this.quad, this.corners, this.instances]) gl.deleteBuffer(b)
  }
}
