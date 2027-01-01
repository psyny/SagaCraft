/**
 * The 3D dice (three.js) over a Dice roller Set: a see-through floor that catches their shadows, room lighting for
 * reflections, and
 * - the tray: the dice waiting in rows along the bottom (they drop in when added, and turn slowly), and
 * - the rolls on the Set: each roll's dice flying from the tray, bouncing off the edges, each other and the dice already
 *   resting there, and landing on their values (physics.ts: the same throw on every screen), then staying. Rolls on
 *   the Set when the scene opens (or is resized) rest where they are; new ones are thrown.
 * The DM clicks a tray die to pick its value (onDieClick); a picked die shows a small gold dot (the DM only). Clicking
 * a rolled die (onRolledClick) hides it for whoever clicked; `showRolled` false hides them all (the DM's choice).
 * Clicks are read over the Set's whole box (a window listener), so a die catches its click even when the Set lets
 * clicks through to what's under it; anywhere else, the click goes on. `spots` tells where the rolled dice are on
 * the screen (the spotlight, stage/sets/dice/Spotlight.tsx).
 * The tray sits along one edge (`edge`) and the dice are thrown from it: everything is laid out and simulated as if
 * the tray were at the bottom, then turned about the vertical axis.
 * Plan 147: `landBy` says what a roll lands by (its character's card, px of the Set): its dice are thrown beside it
 * where there is room, else on it.
 */
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { d100Faces } from './geometry'
import { besideCard, landing, landingZone, qmul, simulate, type Box, type Frame, type Obstacle, type Quat, type Zone } from './physics'
import { dieAssets } from './styles'

export interface SceneDie { id: number; sides: number; color: string; style: string; value?: number; forced?: number | null }
/** A rolled die on the screen: its centre and a radius around it (px of the Set), which die it is, and the radius of
 *  the die itself as drawn (what covers it, no more). */
export type Spot = [x: number, y: number, r: number, die?: number, body?: number]
/** A roll on the Set: its dice (values set) and its throw's seed. */
export interface SceneRoll { id: number; seed: number; dice: SceneDie[] }

interface Props {
  width: number
  height: number
  tray: SceneDie[]
  /** The rolls on the Set, oldest first. */
  rolls?: SceneRoll[]
  onDieClick?: (id: number) => void
  /** A thrown roll came to rest. */
  onSettled?: (rollId: number) => void
  /** Clicking a rolled die (its id). */
  onRolledClick?: (dieId: number) => void
  /** The rolled dice show (false: the DM hid them all). */
  showRolled?: boolean
  /** Rolled dice this person hid (ids): not drawn, and new throws don't bounce off them. */
  hiddenDice?: Set<number>
  /** A preview: the dice centred and close (the User page). */
  preview?: boolean
  /** Where the tray sits (the throw starts there). */
  edge?: TrayEdge
  /** The throw's speed (1: the first version's; above 5: instant). */
  speed?: number
  /** The dice's size (1: normal). */
  size?: number
  /** How far (px) the tray's controls cover the Set from the tray's edge: the waiting dice sit above them, and new
   *  throws land clear of them. */
  trayInset?: number
  /** False until `trayInset` is known: the rolls already there wait for it (so they rest clear of the tray). */
  ready?: boolean
  /** No animations (the member's setting, or the system's reduced motion): rolls show where they land, the tray
   *  doesn't turn, and the scene draws only when something changes. */
  still?: boolean
  /** Plain dice in each roller's colour (the member's setting): no style's textures, relief or effects. */
  simple?: boolean
  /** Plan 63: buttons drawn at the end of the waiting dice (Roll, call it off). */
  trayActions?: ReactNode
  /** Plan 63 (the DM): the number picked for a waiting die, drawn over it. */
  forcedLabels?: boolean
  /** Plan 107 (the spotlight): filled with a function that says where the rolled dice showing now are. */
  spots?: MutableRefObject<(() => Spot[]) | null>
  /** Plan 147: what a roll's dice land by (px of the Set): its character's card. Null: anywhere on the Set. */
  landBy?: (rollId: number) => LandBy | null
}

/** A character's card for a roll to land by: the dice go beside it (under, over, left, right) where there is room
 *  inside `bounds` (its scene) and on none of the `others` (the scene's other cards), else on it (`over`: where on
 *  it, when not the whole card). */
export interface LandBy { card: Box; over?: Box; others: Box[]; bounds: Box; /** A standee: the zone goes over its head, else on it. */ above?: boolean }

export type TrayEdge = 'bottom' | 'top' | 'left' | 'right'
/** The turn about the vertical axis from "tray at the bottom" to each edge. */
const EDGE_ANGLE: Record<TrayEdge, number> = { bottom: 0, top: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }

/** Pure: a point of the "tray at the bottom" frame, turned to the edge's frame (rotation about y). */
export function turn(x: number, z: number, edge: TrayEdge): [number, number] {
  const a = EDGE_ANGLE[edge]
  const c = Math.cos(a), s = Math.sin(a)
  return [x * c + z * s, -x * s + z * c]
}

/** Pure: the inverse of `turn`. */
export function unturn(x: number, z: number, edge: TrayEdge): [number, number] {
  const a = EDGE_ANGLE[edge]
  const c = Math.cos(a), s = Math.sin(a)
  return [x * c - z * s, x * s + z * c]
}

/** One drawn die: a d100 is two (tens and units). */
interface Piece { key: string; die: SceneDie; part: 'tens' | 'units' | null; sides: number; face: number | null }

const pieces = (dice: SceneDie[]): Piece[] => dice.flatMap((d): Piece[] => {
  if (d.sides !== 100) return [{ key: `${d.id}`, die: d, part: null, sides: d.sides, face: d.value ?? null }]
  const [tens, units] = d.value ? d100Faces(d.value) : [null, null]
  return [{ key: `${d.id}:t`, die: d, part: 'tens' as const, sides: 100, face: tens }, { key: `${d.id}:u`, die: d, part: 'units' as const, sides: 100, face: units }]
})

/** Tray places: rows along the bottom of the floor (world units), centred, above `inset` (the tray's controls). */
export function trayPlaces(count: number, w: number, d: number, inset = 0): [number, number][] {
  const step = 2.4
  const perRow = Math.max(1, Math.floor((w - 1) / step))
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow)
    const inRow = Math.min(perRow, count - row * perRow)
    return [((i % perRow) - (inRow - 1) / 2) * step, d / 2 - 2.6 - inset - row * step]
  })
}

/** How much more than the Set the camera sees (its height over the floor is set for it). */
const VIEW = 1.04
const FOV = 12 // degrees, vertical: narrow, so dice at the edges show their top, not their sides

/** Bands the dice don't land in (world units): a margin on top, the waiting dice at the bottom (above the tray's
 *  controls, `trayInset`). */
const TOP_BAND = 1.1, BOTTOM_BAND = 3.6 // the waiting dice's row stays clear of the rolled ones

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** A roll drawn on the Set: its meshes, its throw (frames, the landing turns) and where its dice rest. */
interface RollEntry {
  group: THREE.Group
  meshes: THREE.Mesh[]
  frames: Frame[]
  land: Quat[]
  start: number
  settled: boolean
  /** Its throw was simulated centred in its field, drawn shifted by this (world units, towards the far edge). */
  shift: number
  /** Where its dice rest, as drawn (before the edge's turn). */
  rest: Obstacle[]
}

export default function DiceScene({ width, height, tray, rolls = [], onDieClick, onSettled, preview = false, edge = 'bottom', speed = 1, size = 1, trayInset = 0, ready = true, onRolledClick, showRolled = true, hiddenDice, still = false, simple = false, trayActions, forcedLabels = false, spots, landBy }: Props) {
  const landByRef = useRef(landBy)
  landByRef.current = landBy
  // Plan 63: where (px) the waiting dice's row ends (its buttons go there) and where the DM's picked numbers show
  const [marks, setMarks] = useState<{ end: [number, number] | null; forced: { key: string; at: [number, number]; value: number }[] }>({ end: null, forced: [] })
  const host = useRef<HTMLDivElement>(null)
  const three = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; group: THREE.Group; floor: THREE.Mesh
    sun: THREE.DirectionalLight; w: number; d: number; unit: number
  } | null>(null)
  const inset = useRef(0)
  const meshes = useRef<{ mesh: THREE.Mesh; piece: Piece; base: THREE.Vector3; spin: number; born: number }[]>([])
  const trayGroup = useRef<THREE.Group | null>(null)
  const drawn = useRef(new Map<number, RollEntry>())
  const drawnLayout = useRef('')
  const timing = useRef({ edge, speed })
  timing.current = { edge, speed }
  const clicked = useRef(onDieClick)
  clicked.current = onDieClick
  const rolledClicked = useRef(onRolledClick)
  rolledClicked.current = onRolledClick
  const shownRef = useRef({ all: showRolled, hidden: hiddenDice ?? new Set<number>() })
  shownRef.current = { all: showRolled, hidden: hiddenDice ?? new Set<number>() }
  const settled = useRef(onSettled)
  settled.current = onSettled
  const shown = useRef(false) // rolls there when the scene first draws them rest; later ones are thrown
  // Still: nothing moves; draw again only when something changed (`dirty`)
  const stillRef = useRef(still)
  stillRef.current = still
  const calm = () => stillRef.current || reduced()
  const dirty = useRef(true)
  dirty.current = true // a new render of the component: its props may have changed what shows
  const assetsOf = (p: Piece) => dieAssets(p.sides, p.die.style, p.die.color, p.part, simple)

  // The renderer, once
  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      return // no WebGL (tests, old devices): the results still show
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.78
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'dice-canvas'
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.32 // reflections without washing the colours out
    // Tilted, so glossy tops seen from straight above don't mirror the room's ceiling lights (a white wash)
    scene.environmentRotation.set(-0.62, 0.5, 0)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x302838, 0.22))
    const sun = new THREE.DirectionalLight(0xffffff, 1.25)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.radius = 4
    scene.add(sun)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.5 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    const group = new THREE.Group()
    scene.add(group)
    trayGroup.current = new THREE.Group()
    group.add(trayGroup.current)
    // Straight overhead with a narrow view, so dice at rest show their top face square to the screen, even at the edges
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600)
    camera.up.set(0, 0, -1) // the screen's top is the far side
    three.current = { renderer, scene, camera, group, floor, sun, w: 10, d: 6, unit: 40 }

    const raycaster = new THREE.Raycaster()
    // A click over the Set: on a die, the die's; anywhere else it goes on (to the Set or what's under it)
    const onDown = (e: PointerEvent) => {
      if (!three.current || (!clicked.current && !rolledClicked.current)) return
      const target = e.target as Element | null
      if (target?.closest?.('.set-toolbar, .set-bar, .modal, button, input, select, textarea, a, .dice-pick, .canvas-controls')) return
      const r = renderer.domElement.getBoundingClientRect()
      if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
      if (clicked.current) {
        const hit = raycaster.intersectObjects(meshes.current.map((m) => m.mesh))[0]
        const found = hit && meshes.current.find((m) => m.mesh === hit.object)
        if (found) { e.stopPropagation(); clicked.current(found.piece.die.id); return }
      }
      if (rolledClicked.current) {
        const rolled = [...drawn.current.values()].flatMap((d) => d.meshes).filter((m) => m.visible)
        const hit = raycaster.intersectObjects(rolled)[0]
        if (hit) { e.stopPropagation(); rolledClicked.current(hit.object.userData.dieId as number) }
      }
    }
    window.addEventListener('pointerdown', onDown, true)

    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (calm() && !dirty.current) return // still: nothing moved
      dirty.current = false
      for (const [i, m] of meshes.current.entries()) {
        // In the tray: dropping in, then turning slowly
        const t = Math.min(1, (now - m.born) / 450)
        const drop = calm() ? 0 : (1 - t) * (1 - t) * 5
        m.mesh.position.set(m.base.x, m.base.y + drop + (calm() ? 0 : Math.sin(now / 900 + i) * 0.05), m.base.z)
        m.mesh.rotation.set(0.35, m.spin + (calm() ? 0 : now / 2600), 0.2)
      }
      const { edge: at, speed: pace } = timing.current
      const a = EDGE_ANGLE[at]
      const turned: Quat = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
      for (const [id, r] of drawn.current) {
        const frames = r.frames
        const k = calm() || pace > 5 ? frames.length - 1 : Math.max(0, Math.min(frames.length - 1, Math.floor(((now - r.start) / 1000) * 60 * pace))) // (a roll made after this frame began: its first frame)
        const { all, hidden } = shownRef.current
        for (const mesh of r.meshes) mesh.visible = all && !hidden.has(mesh.userData.dieId as number)
        if (r.settled && k === frames.length - 1 && r.meshes[0]?.userData.k === k) continue // at rest: nothing moves
        const fr = frames[k]
        r.meshes.forEach((mesh, i) => {
          const q = qmul(turned, qmul(fr.q[i], r.land[i]))
          const [x, z] = turn(fr.p[i][0], fr.p[i][2] - r.shift, at)
          mesh.position.set(x, fr.p[i][1], z)
          mesh.quaternion.set(q[0], q[1], q[2], q[3])
          mesh.userData.k = k
        })
        if (k === frames.length - 1 && !r.settled) { r.settled = true; settled.current?.(id) }
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', onDown, true)
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      three.current = null
      // A new renderer draws everything again (at rest)
      drawn.current.clear()
      drawnLayout.current = ''
      shown.current = false
    }
  }, [])

  // Plan 107: where the rolled dice are now (thrown ones too, as they fly), for the spotlight
  useEffect(() => {
    if (!spots) return
    const v = new THREE.Vector3()
    spots.current = () => {
      const t = three.current
      if (!t) return []
      t.camera.updateMatrixWorld()
      return [...drawn.current.values()].flatMap((r) => r.meshes).filter((m) => m.visible).map((m): Spot => {
        v.copy(m.position).project(t.camera)
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
        return [((v.x + 1) / 2) * t.w * t.unit, ((1 - v.y) / 2) * t.d * t.unit, t.unit * 1.6, m.userData.dieId as number, (m.geometry.boundingSphere?.radius ?? 1) * 0.95 * t.unit]
      })
    }
    return () => { spots.current = null }
  }, [spots])

  // Size: the floor is the Set (1 world unit ≈ a die's radius)
  useEffect(() => {
    const t = three.current
    if (!t || width <= 0 || height <= 0) return
    const unit = preview ? Math.min(width, height) / 3.6 : Math.max(22, Math.min(46, Math.min(width, height) / 9)) * size
    t.w = width / unit
    t.d = height / unit
    t.unit = unit
    t.renderer.setSize(width, height)
    t.camera.aspect = width / height
    const h = (t.d / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * VIEW
    t.camera.position.set(0, h, 0)
    t.camera.lookAt(0, 0, 0)
    t.camera.updateProjectionMatrix()
    t.floor.scale.set(t.w * 1.4, t.d * 1.4, 1)
    t.sun.position.set(-t.w * 0.3, 20, t.d * 0.4)
    const cam = t.sun.shadow.camera as THREE.OrthographicCamera
    Object.assign(cam, { left: -t.w, right: t.w, top: t.d, bottom: -t.d })
    cam.updateProjectionMatrix()
  }, [width, height, preview, size])

  // The tray: the dice waiting (the DM's pick shows as a gold dot)
  const trayKey = tray.map((d) => `${d.id}${d.forced ?? ''}${d.color}${d.style}`).join(',')
  const layoutKey = `${width}x${height}:${edge}:${size}:${simple ? 'simple' : 'styled'}`
  useEffect(() => {
    const t = three.current
    const holder = trayGroup.current
    if (!t || !holder) return
    inset.current = preview ? 0 : Math.min(trayInset / t.unit, Math.max(0, (edge === 'left' || edge === 'right' ? t.w : t.d) - 6))
    const previous = new Map(meshes.current.map((m) => [m.piece.key, m]))
    // A die taking the place of one that just left, the same shape (the server's die for one shown ahead of its
    // answer): it's the same die to the eye, so it doesn't drop in again
    const was = meshes.current
    holder.clear()
    meshes.current = []
    const list = pieces(tray)
    const side = edge === 'left' || edge === 'right'
    const [cw, cd] = side ? [t.d, t.w] : [t.w, t.d] // the box, seen with the tray at the bottom
    const local = preview ? list.map((_, i): [number, number] => [(i - (list.length - 1) / 2) * 2.3, 0]) : trayPlaces(list.length, cw, cd, inset.current)
    const places = local.map(([x, z]) => (preview ? [x, z] : turn(x, z, edge)) as [number, number])
    list.forEach((piece, i) => {
      const assets = assetsOf(piece)
      const mesh = new THREE.Mesh(assets.geometry, assets.material)
      mesh.castShadow = true
      mesh.scale.setScalar(0.95)
      const [x, z] = places[i]
      const base = new THREE.Vector3(x, assets.inradius * 0.95 + 0.25, z)
      if (piece.die.forced) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xe8c46a }))
        dot.position.set(0, assets.inradius + 0.5, 0)
        mesh.add(dot)
      }
      holder.add(mesh)
      meshes.current.push({ mesh, piece, base, spin: i * 1.7, born: previous.get(piece.key)?.born ?? (was[i] && was[i].piece.sides === piece.sides && was[i].piece.part === piece.part && !list.some((p) => p.key === was[i].piece.key) ? was[i].born : performance.now()) })
    })
    // Plan 63: the row's end and the picked numbers, on screen (the camera looks straight down)
    t.camera.updateMatrixWorld()
    const screen = (x: number, y: number, z: number): [number, number] => {
      const v = new THREE.Vector3(x, y, z).project(t.camera)
      return [Math.round(((v.x + 1) / 2) * width), Math.round(((1 - v.y) / 2) * height)]
    }
    let end: [number, number] | null = null
    if (!preview && local.length) {
      const [lx, lz] = local[local.length - 1]
      const room = cw / 2 - 1.6
      const [ex, ez] = lx + 2.6 <= room ? [lx + 2.6, lz] : [Math.min(room, lx), lz - 2.4]
      const [tx, tz] = turn(ex, ez, edge)
      end = screen(tx, 1, tz)
    }
    const forced = forcedLabels ? meshes.current.filter((m) => m.piece.die.forced && m.piece.part !== 'tens').map((m) => ({
      key: m.piece.key, at: ((p) => [p[0], p[1] - t.unit * 0.95] as [number, number])(screen(m.base.x, m.base.y, m.base.z)), value: m.piece.die.forced!,
    })) : []
    setMarks({ end, forced })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trayKey, layoutKey, Math.round(trayInset / 8), forcedLabels])

  // The rolls on the Set: new ones thrown (bouncing off the dice already there), gone ones taken off
  const rollsKey = rolls.map((r) => r.id).join(',')
  useEffect(() => {
    const t = three.current
    if (!t || !ready) return
    const entries = drawn.current
    let atRest = !shown.current
    if (drawnLayout.current !== layoutKey) { // another size or tray edge: everything again, at rest
      for (const r of entries.values()) t.group.remove(r.group)
      entries.clear()
      drawnLayout.current = layoutKey
      atRest = true
    }
    const ids = new Set(rolls.map((r) => r.id))
    for (const [id, r] of entries) if (!ids.has(id)) { t.group.remove(r.group); entries.delete(id) }
    const side = edge === 'left' || edge === 'right'
    const [cw, cd] = side ? [t.d, t.w] : [t.w, t.d]
    const a = EDGE_ANGLE[edge]
    const screenUp: [number, number, number] = [Math.sin(a), 0, -Math.cos(a)]
    for (const roll of rolls) {
      if (entries.has(roll.id)) continue
      const list = pieces(roll.dice)
      // The throw happens between the far edge's margin and the waiting dice (above the tray's controls): simulated
      // centred, drawn shifted and turned; around the dice already resting there
      const bottom = BOTTOM_BAND + inset.current
      const shift = (bottom - TOP_BAND) / 2
      const local = trayPlaces(list.length, cw, cd, inset.current)
      const depth = Math.max(3, cd - TOP_BAND - bottom)
      // Thrown from the tray: from the field's near edge, where the waiting dice were
      const starts = list.map((p, i) => ({ x: local[i][0], z: Math.min(local[i][1] + shift, depth / 2 - 0.95), rest: assetsOf(p).inradius * 0.95, reach: 0.95 }))
      const hidden = shownRef.current.hidden // dice this person hid: not in the way
      const obstacles = [...entries.values()].flatMap((r) => r.rest.filter((_, i) => !hidden.has(r.meshes[i].userData.dieId as number)))
        .map((o) => ({ ...o, p: [o.p[0], o.p[1], o.p[2] + shift] as typeof o.p }))
      // Plan 147: by its character's card, when that is on the Set: a zone there, with room for the dice already in it
      let zone: Zone | null = null
      const by = landByRef.current?.(roll.id)
      if (by) {
        const per = VIEW / t.unit // world units per px (the camera sees a little past the Set's edges)
        // Where the dice may land, on the screen: the card's scene, less the Set's bands (the far edge, the tray)
        const far = TOP_BAND / per, near = bottom / per
        const field: Box = edge === 'bottom' ? { x: 0, y: far, w: width, h: height - far - near } : edge === 'top' ? { x: 0, y: near, w: width, h: height - far - near }
          : edge === 'left' ? { x: near, y: 0, w: width - far - near, h: height } : { x: far, y: 0, w: width - far - near, h: height }
        const x0 = Math.max(field.x, by.bounds.x), y0 = Math.max(field.y, by.bounds.y)
        const room: Box = { x: x0, y: y0, w: Math.min(field.x + field.w, by.bounds.x + by.bounds.w) - x0, h: Math.min(field.y + field.h, by.bounds.y + by.bounds.h) - y0 }
        const zoneFor = (count: number): Zone | null => {
          // The zone's size for these dice (the card's shape), then its place: beside the card, else on it
          const size = landingZone({ x: 0, z: 0, hw: (by.card.w / 2) * per, hd: (by.card.h / 2) * per }, count, 1e6, 1e6)!
          const box = besideCard(by.card, by.others, room, (size.hw * 2) / per, (size.hd * 2) / per, 6, by.above) ?? by.over ?? by.card
          const [x, z] = unturn((box.x + box.w / 2 - width / 2) * per, (box.y + box.h / 2 - height / 2) * per, edge)
          const [hw, hd] = side ? [box.h, box.w] : [box.w, box.h]
          return landingZone({ x, z: z + shift, hw: (hw / 2) * per, hd: (hd / 2) * per }, count, cw, depth)
        }
        const first = zoneFor(list.length)
        const there = first ? obstacles.filter((o) => Math.abs(o.p[0] - first.x) < first.hw && Math.abs(o.p[2] - first.z) < first.hd).length : 0
        zone = there ? zoneFor(list.length + there) : first
      }
      const frames = simulate(starts, cw, depth, roll.seed, obstacles, zone)
      const last = frames[frames.length - 1]
      // Each die lands on its value, its number upright on the screen (the screen's top, before the tray edge's turn)
      const land = list.map((p, i) => {
        const face = assetsOf(p).faces.find((f) => f.value === p.face)
        return face ? landing(last.q[i], face.normal, face.up, screenUp) : landing(last.q[i], [0, 1, 0])
      })
      const group = new THREE.Group()
      const made = list.map((piece) => {
        const assets = assetsOf(piece)
        const mesh = new THREE.Mesh(assets.geometry, assets.material)
        mesh.userData.dieId = piece.die.id
        mesh.castShadow = true
        mesh.scale.setScalar(0.95)
        group.add(mesh)
        return mesh
      })
      t.group.add(group)
      entries.set(roll.id, {
        group, meshes: made, frames: atRest ? [last] : frames, land, start: performance.now(), settled: atRest, shift,
        rest: last.p.map((p) => ({ p: [p[0], p[1], p[2] - shift] as typeof p, reach: 0.95 })),
      })
    }
    shown.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollsKey, layoutKey, ready])

  return (
    <>
      <div ref={host} className={`dice-scene ${onDieClick ? 'pickable' : ''}`} style={{ width, height }} />
      {(marks.forced.length > 0 || (trayActions && marks.end)) && (
        <div className="dice-scene-marks" style={{ width, height }}>
          {marks.forced.map((f) => (
            <span key={f.key} className="dice-forced-label" style={{ left: f.at[0], top: f.at[1] }} title="The number it lands on (only you see this)">{f.value}</span>
          ))}
          {trayActions && marks.end && (
            <div className="dice-tray-actions" data-interactive style={{ left: marks.end[0], top: marks.end[1] }} onPointerDown={(e) => e.stopPropagation()}>{trayActions}</div>
          )}
        </div>
      )}
    </>
  )
}
