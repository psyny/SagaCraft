/**
 * The tactical map (plans 65, 66): a map Set's map as a 3D board (three.js, WebGL 2; loaded with the first tactical
 * map). The board comes from maps/tactical/board.ts (a block per tile, walls, holes where tiles are blocked, difficult
 * terrain's insets) and its objects from scene.ts; tokens are pieces standing where they are (their tile's top plus
 * their elevation) with their picture on top, always facing the camera. Routes run over the tiles' tops (climbing on
 * the tile they leave, dropping on the tile they reach; their card past their end), the tiles a planned token can
 * still reach are tinted, planned moves glide along their routes.
 *
 * Styles: "board" (an army's board: shaded blocks, soft light, dark outlines) and "radar" (a sci-fi wireframe: dark
 * translucent blocks, glowing edges). The member's own options: anti-aliasing (a new renderer when it changes) and
 * contact shadows (the light's shadows on the board); each viewer's camera: perspective or isometric (orthographic).
 *
 * Camera: drag to turn around the board, right-drag (two fingers) to move it, wheel (pinch) to zoom; the Set's buttons
 * (`camera`): home, turn left or right. A click (a press that hardly moves) on a token picks it, on a tile acts on the
 * tile, a double-click on a tile asks for its info; with `tokens.onMove` a token is dragged onto a tile, with `onPaint`
 * presses and drags paint tiles (the highlight). Those presses are caught before the camera's controls see them. The
 * scene draws only when something changes.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { apiUrl } from '../../api/client'
import type { LocationMap, MapToken, TacticalStyle } from '../../api/types'
import { tileKey, tilesOutline, type Tile } from '../geometry'
import type { DrawnRoute } from '../MapOverlay'
import { initials, tokenShape, tokenTiles } from '../MapTokens'
import { alongSteps, buildBoard, stepped, type Board } from './board'
import { boardObjects, LOOKS, reachPlates, routeObjects, tilePlates, tokenPiece } from './scene'

interface Props {
  map: LocationMap
  /** Each tile's fog for this viewer (null: none). */
  fog: Uint8Array | null
  dm: boolean
  width: number
  height: number
  look: TacticalStyle
  aa: boolean
  shadows: boolean
  /** An isometric camera (orthographic: every tile the same size), else perspective. */
  iso?: boolean
  onTile?: (tile: Tile, e: { altKey: boolean }) => void
  /** A double-click on a tile: its info. */
  onTileInfo?: (tile: Tile, at: { x: number; y: number }) => void
  /** Painting tiles (the highlight): a press and drag on the board paints instead of turning it; moves without a
   *  button hover ("move" with no buttons). */
  onPaint?: (phase: 'down' | 'move' | 'up', tile: Tile, e: { buttons: number }) => void
  /** Tiles tinted (the highlight's brush, its hidden tiles). */
  tinted?: Tile[]
  tokens?: {
    onPick?: (token: MapToken, at: { x: number; y: number }) => void
    /** Plan 89: a token's menu, on a right click. */
    onMenu?: (token: MapToken, at: { x: number; y: number }) => void
    /** The DM's drags: dropped on a tile. */
    onMove?: (token: MapToken, tile: Tile) => void
    onDragTile?: (token: MapToken, tile: Tile | null) => void
    picked?: string | null
  }
  routes?: DrawnRoute[]
  reach?: Tile[]
  /** Tokens going along their routes: their tiles (where they started first), when they started, ms per tile. */
  glides?: Record<string, TacticalGlide>
  /** The Set's shared view (a focus, a grab, a ping's notice, the minimap): the camera turns to its centre and zoom,
   *  keeping its angle. A new object each time it's set. */
  view?: TacticalFocus | null
  /** The camera's centre and zoom as a shared view, after each turn or zoom (the DM's grab sends it). */
  onView?: (view: TacticalFocus) => void
  /** The camera's buttons: home (on a token, else the map's centre), turn left or right, zoom in or out, look closely
   *  (at a token or a tile). A new object each press. */
  camera?: TacticalCamera | null
  /** Tokens others are dragging (plan 67): where each would land (the piece stands there, as in 2D). */
  remote?: Record<string, Tile>
  /** Plan 68: the ground the camera sees (the screen's corners on the board) and its centre, in map px, a few times a
   *  second while it changes (the minimap draws it). */
  onCamera?: (look: CameraLook) => void
}

/** The camera's view on the map (map px): the ground it sees (four corners) and its centre. */
export interface CameraLook { quad: [number, number][]; center: [number, number] }

/** A view of the map: its centre (0..1 across and down the map) and zoom (1: the whole map). */
export interface TacticalFocus { k: number; cx: number; cy: number }
export interface TacticalGlide { tiles: Tile[]; start: number; step: number }
export interface TacticalCamera {
  kind: 'home' | 'left' | 'right' | 'in' | 'out' | 'look' | 'pan'
  token?: string | null
  tile?: Tile | null
  /** `pan` (plan 68, the minimap): the point to centre on (0..1 across and down the map), the angle and zoom kept. */
  at?: [number, number]
}

type Three = {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; controls: OrbitControls
  persp: THREE.PerspectiveCamera; ortho: THREE.OrthographicCamera; camera: THREE.PerspectiveCamera | THREE.OrthographicCamera
  sun: THREE.DirectionalLight; board: THREE.Group; tokens: THREE.Group; marks: THREE.Group
  tileMesh: THREE.InstancedMesh | null; boardData: Board | null
}

/** Throw away a group's children with their geometries, materials and (own) textures. */
function clear(group: THREE.Group) {
  group.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const mat of mats) {
      const map = (mat as THREE.SpriteMaterial).map
      if (map && map.userData.own) map.dispose()
      mat.dispose()
    }
  })
  group.clear()
}

/** How long the camera takes to glide (ms). */
const GLIDE_MS = 450
const FOV = 40
/** The camera's distance when it shows the whole board (k = 1). */
const homeDistance = (b: Board) => Math.max(4, Math.max(...b.extent)) * 1.25
/** The isometric camera's half height at zoom 1: what the perspective one shows at its home distance. */
const isoHalf = (b: Board) => homeDistance(b) * Math.tan(((FOV / 2) * Math.PI) / 180)
/** The camera's tilt and its first turn: 45° up, from a corner. */
const HOME_PHI = Math.PI / 4
const DIAGONAL = Math.PI / 4
/** The top of the board's tile nearest a point (world). */
function topNear(b: Board, x: number, z: number): number {
  let best = Infinity, top = 0
  for (const t of b.tiles) {
    const d = (t.x - x) ** 2 + (t.z - z) ** 2
    if (d < best) { best = d; top = t.top }
  }
  return top
}

/** Where the camera is: what it looks at, its turn (around the vertical) and tilt, its zoom (1: the whole board). */
interface Pose { target: THREE.Vector3; theta: number; phi: number; k: number }
function poseOf(t: Three, b: Board): Pose {
  const s = new THREE.Spherical().setFromVector3(t.camera.position.clone().sub(t.controls.target))
  const k = t.camera === t.ortho ? t.ortho.zoom : homeDistance(b) / Math.max(0.001, s.radius)
  return { target: t.controls.target.clone(), theta: s.theta, phi: s.phi, k }
}
function setPose(t: Three, b: Board, p: Pose) {
  const iso = t.camera === t.ortho
  const radius = iso ? homeDistance(b) * 1.5 : homeDistance(b) / Math.max(0.05, p.k)
  t.controls.target.copy(p.target)
  t.camera.position.copy(p.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(radius, p.phi, p.theta)))
  if (iso) { t.ortho.zoom = p.k; t.ortho.updateProjectionMatrix() }
  t.controls.update()
}
function fitIso(t: Three, b: Board, width: number, height: number) {
  const half = isoHalf(b), aspect = width / Math.max(1, height)
  Object.assign(t.ortho, { left: -half * aspect, right: half * aspect, top: half, bottom: -half })
  t.ortho.updateProjectionMatrix()
}

/** A token's face: its picture in a circle (else its initials), ringed in its colour. */
function drawFace(t: MapToken, img: HTMLImageElement | null): HTMLCanvasElement {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const circle = () => { ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 10, 0, Math.PI * 2) }
  circle()
  ctx.fillStyle = '#1b1722'
  ctx.fill()
  if (img) {
    ctx.save()
    circle()
    ctx.clip()
    const s = Math.max(size / img.width, size / img.height)
    ctx.drawImage(img, (size - img.width * s) / 2, (size - img.height * s) / 2, img.width * s, img.height * s)
    ctx.restore()
  } else {
    ctx.fillStyle = '#ece6da'
    ctx.font = `${size * 0.36}px serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initials(t.name), size / 2, size / 2)
  }
  circle()
  ctx.lineWidth = 16
  ctx.strokeStyle = t.color && t.color !== '#000000' ? t.color : '#cfc7b4'
  ctx.stroke()
  return canvas
}

/** A token's face with its picture (its initials' face if it has none or it fails), cached. */
const faces = new Map<string, Promise<HTMLCanvasElement>>()
function tokenFace(t: MapToken): Promise<HTMLCanvasElement> {
  const key = `${t.icon?.url ?? ''}|${t.color}|${t.name ?? ''}`
  const cached = faces.get(key)
  if (cached) return cached
  const job = (async () => {
    if (!t.icon?.url) return drawFace(t, null)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.crossOrigin = 'anonymous'
        i.onload = () => resolve(i)
        i.onerror = reject
        i.src = apiUrl(t.icon!.url)
      })
      return drawFace(t, img)
    } catch { return drawFace(t, null) }
  })()
  faces.set(key, job)
  if (faces.size > 200) faces.delete(faces.keys().next().value as string)
  return job
}

const faceTexture = (canvas: HTMLCanvasElement) => {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.userData.own = true
  return texture
}

/** Where a token stands on a tile (world): its centre, its ground (its tiles' highest top) and its base. */
function standing(map: LocationMap, board: Board, token: MapToken, tile: Tile) {
  const size = map.grid.size || 1
  const shape = tokenShape(map.grid, tile, token.size)
  const ground = Math.max(...tokenTiles(map.grid, tile, token.size).map((tt) => board.tops.get(tileKey(tt)) ?? 0))
  return { x: shape.cx / size, z: shape.cy / size, ground, base: ground + (token.elevation ?? 0) * board.lift }
}

type Press = { x: number; y: number; token: MapToken | null; dragging: boolean; tile: Tile | null; paint: boolean }

export default function TacticalView({ map, fog, dm, width, height, look, aa, shadows, iso = false, onTile, onTileInfo, onPaint, tinted = [],
  tokens, routes = [], reach = [], glides = {}, view, onView, camera, remote, onCamera }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const three = useRef<Three | null>(null)
  const [failed, setFailed] = useState(false)
  const [frame, setFrame] = useState(0)
  const wanted = useRef(false)
  const invalidate = useRef(() => undefined as void)
  const board = useMemo(() => buildBoard(map, fog, dm),
    [map.grid, map.moves, map.elevation, map.walls, map.paint, map.regions, map.highlight, map.tactical, fog, dm]) // eslint-disable-line react-hooks/exhaustive-deps
  const palette = LOOKS[look]
  /** The map the camera was last framed for ("": none yet). */
  const framed = useRef('')
  const latest = useRef({ map, board, onView, onCamera })
  latest.current = { map, board, onView, onCamera }
  // The camera's glides (home, turns, a shared view): one at a time
  const gliding = useRef(0)
  const glideTo = (to: Pose, ms = GLIDE_MS) => {
    const t = three.current
    if (!t) return
    cancelAnimationFrame(gliding.current)
    const b = latest.current.board
    const from = poseOf(t, b)
    let turn = to.theta - from.theta
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) // the short way round
    const start = performance.now()
    const step = () => {
      const u = ms > 0 ? Math.min(1, (performance.now() - start) / ms) : 1
      const e = u * u * (3 - 2 * u)
      setPose(t, b, {
        target: from.target.clone().lerp(to.target, e), theta: from.theta + turn * e, phi: from.phi + (to.phi - from.phi) * e,
        k: Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e),
      })
      invalidate.current()
      if (u < 1) gliding.current = requestAnimationFrame(step)
    }
    step()
  }

  // The renderer, scene, cameras and controls (again when anti-aliasing changes)
  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: aa, alpha: false })
    } catch {
      setFailed(true)
      return
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const persp = new THREE.PerspectiveCamera(FOV, 1, 0.05, 2000)
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 4000)
    const controls = new OrbitControls(persp, renderer.domElement)
    controls.maxPolarAngle = 1.45
    controls.minDistance = 1.5
    controls.minZoom = 0.4
    controls.maxZoom = 14
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3340, 1.1))
    const sun = new THREE.DirectionalLight(0xffffff, 1.7)
    sun.shadow.mapSize.set(2048, 2048)
    scene.add(sun, sun.target)
    const groups = { board: new THREE.Group(), tokens: new THREE.Group(), marks: new THREE.Group() }
    scene.add(groups.board, groups.tokens, groups.marks)
    three.current = { renderer, scene, persp, ortho, camera: persp, controls, sun, ...groups, tileMesh: null, boardData: null }
    framed.current = '' // a new camera: framed again
    let raf = 0
    // Plan 68: the camera's view on the map, for the minimap: sent a few times a second while it changes, and once more
    // when it stops
    let sent = 0, last = '', trailing = 0
    const reportLook = () => {
      const t = three.current
      const { map: m, board: b, onCamera: report } = latest.current
      if (!t || !report) return
      const size = m.grid.size || 1
      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
      const ray = new THREE.Raycaster()
      const far = homeDistance(b) * 2.5
      const quad = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([nx, ny]) => {
        ray.setFromCamera(new THREE.Vector2(nx, ny), t.camera)
        const hit = new THREE.Vector3()
        const at = ray.ray.intersectPlane(ground, hit)
        // above the horizon (or very far): as far as the board reaches, that way
        const point = at && at.distanceTo(ray.ray.origin) < far * 2 ? at
          : ray.ray.origin.clone().add(new THREE.Vector3(ray.ray.direction.x, 0, ray.ray.direction.z).normalize().multiplyScalar(far))
        return [point.x * size, point.z * size] as [number, number]
      })
      const look = { quad, center: [t.controls.target.x * size, t.controls.target.z * size] as [number, number] }
      const key = JSON.stringify(look.quad.map(([x, y]) => [Math.round(x), Math.round(y)]))
      if (key === last) return
      const now = performance.now()
      window.clearTimeout(trailing)
      if (now - sent < 120) { trailing = window.setTimeout(reportLook, 140); return }
      sent = now
      last = key
      report(look)
    }
    const draw = () => {
      raf = 0
      const t = three.current
      if (!t) return
      renderer.render(scene, t.camera)
      if (wanted.current) setFrame((f) => f + 1) // the route cards follow the camera
      reportLook()
    }
    invalidate.current = () => { if (!raf) raf = requestAnimationFrame(draw) }
    controls.addEventListener('change', () => invalidate.current())
    controls.addEventListener('end', () => { // turned or zoomed by hand: its view, as a shared one
      const t = three.current
      const { map: m, board: b, onView: report } = latest.current
      if (!report || !t) return
      const size = m.grid.size || 1
      report({ k: Math.max(1, poseOf(t, b).k), cx: Math.max(0, Math.min(1, (controls.target.x * size) / m.size[0])),
        cy: Math.max(0, Math.min(1, (controls.target.z * size) / m.size[1])) })
    })
    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(gliding.current)
      window.clearTimeout(trailing)
      controls.dispose()
      for (const g of Object.values(groups)) clear(g)
      renderer.dispose()
      renderer.domElement.remove()
      three.current = null
    }
  }, [aa])

  // Size
  useEffect(() => {
    const t = three.current
    if (!t || width <= 0 || height <= 0) return
    t.renderer.setSize(width, height)
    t.persp.aspect = width / height
    t.persp.updateProjectionMatrix()
    fitIso(t, board, width, height)
    invalidate.current()
  }, [width, height, aa, board])

  // The camera: home on the whole board (from a corner, 45° up), again for another map
  useEffect(() => {
    const t = three.current
    if (!t) return
    const key = `${map.location.id}:${map.layer}:${aa}`
    if (framed.current === key) return
    framed.current = key
    t.controls.maxDistance = homeDistance(board) * 3
    setPose(t, board, { target: new THREE.Vector3(board.center[0], 0, board.center[1]), theta: DIAGONAL, phi: HOME_PHI, k: 1 })
    invalidate.current()
  }, [board, map.location.id, map.layer, aa])

  // Perspective or isometric: the same place and zoom, the other camera
  useEffect(() => {
    const t = three.current
    if (!t) return
    const want = iso ? t.ortho : t.persp
    if (t.camera === want) return
    const pose = poseOf(t, board)
    t.camera = want
    t.controls.object = want
    fitIso(t, board, width, height)
    setPose(t, board, pose)
    invalidate.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso, aa])

  // The minimap shown (plan 68): a draw, so it gets the camera's view at once
  const reporting = Boolean(onCamera)
  useEffect(() => { if (reporting) invalidate.current() }, [reporting])

  // The shared view: the camera glides to its centre (on the board's top there) and zoom, keeping its angle
  useEffect(() => {
    const t = three.current
    if (!t || !view) return
    const b = latest.current.board
    const size = map.grid.size || 1
    const whole = view.k <= 1.01
    const x = whole ? b.center[0] : (view.cx * map.size[0]) / size
    const z = whole ? b.center[1] : (view.cy * map.size[1]) / size
    const now = poseOf(t, b)
    glideTo({ ...now, target: new THREE.Vector3(x, whole ? 0 : topNear(b, x, z), z), k: Math.max(1, view.k) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, aa])

  // The camera's buttons: home (a token, else the board; from the corner nearest the current turn, 45° up), turn
  useEffect(() => {
    const t = three.current
    if (!t || !camera) return
    const b = latest.current.board
    const now = poseOf(t, b)
    const token = camera.token ? (map.tokens ?? []).find((x) => x.id === camera.token) : null
    const at = token ? standing(map, b, token, token.tile) : null
    if (camera.kind === 'home') {
      const theta = Math.round((now.theta - DIAGONAL) / (Math.PI / 2)) * (Math.PI / 2) + DIAGONAL
      glideTo({ target: at ? new THREE.Vector3(at.x, at.base, at.z) : new THREE.Vector3(b.center[0], 0, b.center[1]), theta, phi: HOME_PHI, k: at ? 2.5 : 1 })
    } else if (camera.kind === 'in' || camera.kind === 'out') {
      glideTo({ ...now, k: Math.max(0.5, Math.min(14, now.k * (camera.kind === 'in' ? 1.5 : 1 / 1.5))) }, 250)
    } else if (camera.kind === 'pan' && camera.at) { // the minimap: centred there, the angle and zoom kept
      const size = map.grid.size || 1
      const x = (camera.at[0] * map.size[0]) / size, z = (camera.at[1] * map.size[1]) / size
      glideTo({ ...now, target: new THREE.Vector3(x, topNear(b, x, z), z) }, 160)
    } else if (camera.kind === 'look') { // close on a token or a tile, keeping the angle
      const size = map.grid.size || 1
      const tile = camera.tile ?? null
      const shape = tile ? tokenShape(map.grid, tile, 1) : null
      const target = at ? new THREE.Vector3(at.x, at.base, at.z)
        : shape && tile ? new THREE.Vector3(shape.cx / size, b.tops.get(tileKey(tile)) ?? 0, shape.cy / size) : null
      if (target) glideTo({ ...now, target, k: Math.max(now.k, 5) })
    } else {
      glideTo({ ...now, theta: now.theta + (camera.kind === 'left' ? -Math.PI / 2 : Math.PI / 2) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera])

  // The board: blocks, insets, outlines, walls; the light and its shadows
  useEffect(() => {
    const t = three.current
    if (!t) return
    clear(t.board)
    t.tileMesh = null
    t.boardData = board
    t.scene.background = new THREE.Color(palette.background)
    t.renderer.shadowMap.enabled = shadows
    const [cx, cz] = board.center
    const span = Math.max(4, Math.max(...board.extent))
    t.sun.position.set(cx - span * 0.35, span * 1.1, cz + span * 0.55)
    t.sun.target.position.set(cx, 0, cz)
    t.sun.castShadow = shadows
    Object.assign(t.sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 })
    t.sun.shadow.camera.updateProjectionMatrix()
    t.sun.shadow.bias = -0.0008
    const built = boardObjects(board, look, shadows)
    if (built.objects.length) t.board.add(...built.objects)
    t.tileMesh = built.tiles
    invalidate.current()
  }, [board, look, shadows, aa, palette])

  // Tokens: a piece where it stands, its face on top (facing the camera); elevated: thick dashes down to a ring
  const press = useRef<Press | null>(null)
  // A token being dragged stands on the tile under the pointer; dropped, it stays there until the map has moved it
  const [dragAt, setDragAt] = useState<{ id: string; tile: Tile } | null>(null)
  useEffect(() => {
    if (!dragAt || press.current?.dragging) return
    const timer = window.setTimeout(() => setDragAt(null), 4000) // a move that didn't go through
    return () => window.clearTimeout(timer)
  }, [dragAt])
  useEffect(() => { if (!press.current?.dragging) setDragAt(null) }, [map.tokens])
  const remoteKey = JSON.stringify(remote ?? {})
  const tokenList = useMemo(() => (map.tokens ?? []).map((t) => (dragAt?.id === t.id ? { ...t, tile: dragAt.tile }
    : remote?.[t.id] ? { ...t, tile: remote[t.id] } : t)), [map.tokens, dragAt, remoteKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const tokensKey = JSON.stringify(tokenList.map((t) => [t.id, t.tile, t.size, t.elevation ?? 0, t.color, t.icon?.url, t.name])) + (tokens?.picked ?? '')
  useEffect(() => {
    const t = three.current
    if (!t) return
    clear(t.tokens)
    let alive = true
    const size = map.grid.size || 1
    for (const token of tokenList) {
      const { x, z, ground, base } = standing(map, board, token, token.tile)
      const scale = Math.max(1, token.size) * (map.grid.type === 'hex' && token.size > 1 ? 0.8 : 1)
      // Size 2 and up: a base the shape of its tiles (its 2D outline)
      const footprint = token.size > 1 && map.grid.type !== 'none'
        ? (tilesOutline(map.grid, tokenTiles(map.grid, token.tile, token.size))[0] ?? []).map(([px, py]) => [px / size, py / size] as [number, number])
        : null
      // Its initials at once; its picture once loaded (never a blank face meanwhile)
      const { piece, face: material } = tokenPiece(token, { x, z, ground, base, scale, footprint }, look, shadows, tokens?.picked === token.id, faceTexture(drawFace(token, null)))
      piece.userData.home = piece.position.clone()
      t.tokens.add(piece)
      void tokenFace(token).then((canvas) => {
        if (!alive) return
        material.map?.dispose()
        material.map = faceTexture(canvas)
        material.needsUpdate = true
        invalidate.current()
      })
    }
    invalidate.current()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokensKey, board, look, shadows, aa])

  // Planned moves: the pieces go along their routes (each step eased, as in 2D), climbing and dropping on their tiles;
  // a glide that's over keeps its piece at its end until the Set lets it go (the map has it there by then)
  const glidesKey = JSON.stringify(glides)
  useEffect(() => {
    const t = three.current
    if (!t) return
    const paths = new Map<string, { points: [number, number, number][]; g: TacticalGlide }>()
    for (const [id, g] of Object.entries(glides)) {
      const token = (map.tokens ?? []).find((x) => x.id === id)
      if (!token || g.tiles.length < 2) continue
      paths.set(id, { g, points: g.tiles.map((tile) => { const s = standing(map, board, token, tile); return [s.x, s.base, s.z] }) })
    }
    const place = () => {
      const now = performance.now()
      let moving = false
      for (const piece of t.tokens.children) {
        const path = paths.get(piece.userData.tokenId)
        const marks = piece.children.filter((c) => c.userData.elevation)
        if (!path) {
          piece.position.copy(piece.userData.home)
          marks.forEach((m) => { m.visible = true })
          continue
        }
        const u = (now - path.g.start) / path.g.step
        const last = path.points.length - 1
        if (u < last) moving = true
        const i = Math.max(0, Math.floor(u)), f = Math.max(0, u - i)
        const e = u >= last ? last : i + (f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2)
        piece.position.set(...alongSteps(path.points, e))
        marks.forEach((m) => { m.visible = false })
      }
      invalidate.current()
      return moving
    }
    let raf = 0
    const tick = () => { if (place()) raf = requestAnimationFrame(tick) }
    tick()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glidesKey, tokensKey, board, aa])

  // Routes over the tiles' tops, the tiles a planned token can still reach, the tinted ones
  const routesKey = JSON.stringify(routes.map((r) => [r.key, r.from, r.path, r.color, r.over])) + JSON.stringify(reach) + JSON.stringify(tinted)
  useEffect(() => {
    const t = three.current
    if (!t) return
    clear(t.marks)
    const size = map.grid.size || 1
    const at = (tile: Tile, lift: number) => {
      const shape = tokenShape(map.grid, tile, 1)
      return new THREE.Vector3(shape.cx / size, (board.tops.get(tileKey(tile)) ?? 0) + lift, shape.cy / size)
    }
    if (reach.length) t.marks.add(reachPlates(reach.map((tile) => at(tile, 0.03)), board.square, look))
    const tint = tinted.filter((tile) => board.tops.has(tileKey(tile)))
    if (tint.length) t.marks.add(tilePlates(tint.map((tile) => at(tile, 0.035)), board.square, palette.tint, 0.45))
    for (const r of routes) {
      if (r.path.length) t.marks.add(...routeObjects([r.from, ...r.path].map((tile) => at(tile, 0.12)), r.color, r.over))
    }
    wanted.current = routes.some((r) => r.path.length > 0)
    invalidate.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routesKey, board, look, aa])

  // Pointer: a click (a press that hardly moves) picks a token or acts on a tile; the DM's drags move tokens; painting
  // paints. Presses that drag a token or paint are caught first (capture), so the camera's controls never start.
  const raycast = (e: { clientX: number; clientY: number }, what: { tokens?: boolean; tiles?: boolean } = { tokens: true, tiles: true }) => {
    const t = three.current
    if (!t) return { token: null as MapToken | null, tile: null as Tile | null }
    const rect = t.renderer.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), t.camera)
    const hitToken = what.tokens ? ray.intersectObjects(t.tokens.children, true).find((h) => h.object.userData.tokenId && h.object.visible) : undefined
    const token = hitToken ? tokenList.find((x) => x.id === hitToken.object.userData.tokenId) ?? null : null
    const hitTile = what.tiles && t.tileMesh ? ray.intersectObject(t.tileMesh)[0] : undefined
    const tile = hitTile?.instanceId !== undefined && t.boardData ? t.boardData.tiles[hitTile.instanceId]?.tile ?? null : null
    return { token, tile }
  }
  const live = useRef({ raycast, tokens, onTile, onTileInfo, onPaint })
  live.current = { raycast, tokens, onTile, onTileInfo, onPaint }
  useEffect(() => {
    const el = host.current
    if (!el || failed) return
    let hover = ''
    const release = () => { if (three.current) three.current.controls.enabled = true }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const L = live.current
      const t = three.current
      if (!t) return
      if (L.onPaint) {
        const { tile } = L.raycast(e, { tiles: true })
        t.controls.enabled = false
        press.current = { x: e.clientX, y: e.clientY, token: null, dragging: true, tile, paint: true }
        el.setPointerCapture(e.pointerId)
        if (tile) L.onPaint('down', tile, { buttons: 1 })
        return
      }
      const { token } = L.raycast(e, { tokens: true })
      press.current = { x: e.clientX, y: e.clientY, token, dragging: false, tile: null, paint: false }
      if (token && L.tokens?.onMove) {
        t.controls.enabled = false // dragging the token, not turning the board
        el.setPointerCapture(e.pointerId)
      }
    }
    const move = (e: PointerEvent) => {
      const L = live.current
      const p = press.current
      const canvas = three.current?.renderer.domElement
      if (!p) {
        if (L.onPaint) {
          const { tile } = L.raycast(e, { tiles: true })
          const key = tile ? tileKey(tile) : ''
          if (tile && key !== hover) L.onPaint('move', tile, { buttons: 0 })
          hover = key
          if (canvas) canvas.style.cursor = 'crosshair'
        } else if (canvas) {
          canvas.style.cursor = L.raycast(e, { tokens: true }).token && (L.tokens?.onPick || L.tokens?.onMove) ? 'pointer' : 'grab'
        }
        return
      }
      if (p.paint) {
        const { tile } = L.raycast(e, { tiles: true })
        if (tile && (!p.tile || tileKey(tile) !== tileKey(p.tile))) { p.tile = tile; L.onPaint?.('move', tile, { buttons: 1 }) }
        return
      }
      if (p.token && L.tokens?.onMove && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) {
        p.dragging = true
        const { tile } = L.raycast(e, { tiles: true })
        if (tile && (!p.tile || tileKey(tile) !== tileKey(p.tile))) { p.tile = tile; setDragAt({ id: p.token.id, tile }); L.tokens.onDragTile?.(p.token, tile) }
      }
    }
    const up = (e: PointerEvent) => {
      const L = live.current
      const p = press.current
      press.current = null
      release()
      if (!p) return
      if (p.paint) { if (p.tile) L.onPaint?.('up', p.tile, { buttons: 0 }); return }
      if (p.dragging && p.token) {
        if (p.tile && tileKey(p.tile) !== tileKey(p.token.tile)) { setDragAt({ id: p.token.id, tile: p.tile }); L.tokens?.onMove?.(p.token, p.tile) }
        else { setDragAt(null); L.tokens?.onDragTile?.(p.token, null) }
        return
      }
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return // the board was turned
      const { token, tile } = L.raycast(e)
      if (token && L.tokens?.onPick) L.tokens.onPick(token, { x: e.clientX, y: e.clientY })
      else if (tile) L.onTile?.(tile, { altKey: e.altKey })
    }
    const cancel = () => {
      const p = press.current
      press.current = null
      release()
      if (p?.dragging && p.token) { setDragAt(null); live.current.tokens?.onDragTile?.(p.token, null) }
    }
    const double = (e: MouseEvent) => {
      const L = live.current
      if (!L.onTileInfo) return
      const { token, tile } = L.raycast(e)
      if (!token && tile) L.onTileInfo(tile, { x: e.clientX, y: e.clientY })
    }
    const menu = (e: MouseEvent) => {
      e.preventDefault()
      const L = live.current
      if (!L.tokens?.onMenu) return
      const { token } = L.raycast(e, { tokens: true })
      if (token) L.tokens.onMenu(token, { x: e.clientX, y: e.clientY })
    }
    el.addEventListener('pointerdown', down, { capture: true })
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('dblclick', double)
    el.addEventListener('contextmenu', menu)
    return () => {
      el.removeEventListener('pointerdown', down, { capture: true })
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('dblclick', double)
      el.removeEventListener('contextmenu', menu)
    }
  }, [failed])

  // The route cards, past where the routes end on screen, on the side that covers the least of the route (first choice:
  // away from its last step), so the route stays in sight
  void frame
  const cards = (() => {
    const t = three.current
    if (!t) return []
    const size = map.grid.size || 1
    const screen = (x: number, y: number, z: number) => {
      const v = new THREE.Vector3(x, y, z).project(t.camera)
      return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, behind: v.z > 1 }
    }
    const atTile = (tile: Tile) => {
      const shape = tokenShape(map.grid, tile, 1)
      return [shape.cx / size, (board.tops.get(tileKey(tile)) ?? 0) + 0.12, shape.cy / size] as [number, number, number]
    }
    return routes.filter((r) => r.path.length).map((r) => {
      const points = stepped([r.from, ...r.path].map(atTile))
      // the route on screen, a point every fifth of a tile
      const dots = points.flatMap((p, i) => {
        if (!i) return [screen(...p)]
        const q = points[i - 1]
        const n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 5))
        return Array.from({ length: n }, (_, k) => screen(q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n, q[2] + (p[2] - q[2]) * (k + 1) / n))
      })
      const end = screen(...atTile(r.path[r.path.length - 1]))
      const before = screen(...atTile(r.path.length > 1 ? r.path[r.path.length - 2] : r.from))
      const [dx, dy] = [end.x - before.x, end.y - before.y]
      const away = Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'below' : 'above'
      // the card's box on each side (its size roughly: its lines and buttons)
      const w = 170, h = 34 + 18 * (r.lines?.length ?? 0) + (r.mine ? 34 : 0)
      const box = (side: string) => side === 'above' ? [end.x - w / 2, end.y - 14 - h, w, h]
        : side === 'below' ? [end.x - w / 2, end.y + 14, w, h]
        : side === 'right' ? [end.x + 18, end.y - h / 2, w, h] : [end.x - 18 - w, end.y - h / 2, w, h]
      const covered = (side: string) => {
        const [x0, y0, bw, bh] = box(side)
        return dots.filter((d) => d.x > x0 - 6 && d.x < x0 + bw + 6 && d.y > y0 - 6 && d.y < y0 + bh + 6).length
      }
      const sides = [away, ...['above', 'below', 'right', 'left'].filter((x) => x !== away)]
      const side = sides.reduce((best, x) => (covered(x) < covered(best) ? x : best), sides[0])
      return { r, x: end.x, y: end.y, behind: end.behind, side }
    })
  })()

  if (failed) return <div className="tactical-failed panel-empty">This screen can't draw the tactical map (no WebGL). The DM can turn it off.</div>
  return (
    <div className="tactical-view" style={{ width, height }} data-wheel>
      <div ref={host} className="tactical-canvas" />
      {cards.filter((c) => !c.behind).map(({ r, x, y, side }) => (
        <div key={r.key} className={`tactical-route-card ${side} ${r.warn ? 'warn' : ''}`} style={{ left: x, top: y, borderColor: r.color }}>
          <strong>{r.label}</strong>
          {(r.lines ?? []).map((l, i) => <span key={i} className={l.startsWith('⚠') ? 'warn' : ''}>{l}</span>)}
          {r.mine && (r.onUndo || r.onClear || r.onMove) && (
            <span className="tactical-route-buttons">
              <button type="button" aria-label="Undo the last point" title="Undo the last point" disabled={!r.onUndo} onClick={r.onUndo}>↶</button>
              <button type="button" aria-label="Clear the route" title="Clear the route (the token stays picked)" disabled={!r.onClear} onClick={r.onClear}>✕</button>
              <button type="button" className="go" aria-label="Make the move" title={r.onMove ? 'Make the move' : "It can't move there yet"} disabled={!r.onMove} onClick={r.onMove}>✓</button>
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
