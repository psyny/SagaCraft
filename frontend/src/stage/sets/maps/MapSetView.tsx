/**
 * The Map Set: a location's map on the Stage, fitted to the Set (the Stage zooms).
 * - view (players): their fog in the Set's display (flat, immersive static, immersive animated), resources they
 *   may click (if their role is interactive) open in the resource view; they ping tiles (📍, or Alt+click),
 * - play (DM): in the Set bar's menu row (plan 45) the full editor, the shown location (one click shows another to
 *   everyone) and layer, grab attention (every view takes the DM's zoom and centre; the DM sees it happen), and the
 *   map tools (maps/toolbar): Selection (select: a token's menu, its sheet, focus, grab attention, hide; move: drag
 *   tokens, a click moves one to another layer; highlight tiles or a region, everything else darkens), Fog (reveal,
 *   known, hide), Links, Tokens, Paths, Regions, Labels; the open tool's tools in the tool row under it. The DM pings too,
 * - build (DM): the locations; settings in the side panel.
 * Everyone zooms (wheel, buttons) and pans (drag, once zoomed) inside the map. The controls: "main" (the Set bar's
 * menu row), "sub" (its tool row) and the "zoom" toolbar the Stage places; the map always fills the Set.
 * Pings arrive through realtime/pings.ts and show for a few seconds (maps/MapTokens.tsx).
 */
import { EchoSelect } from '../../../components/EchoControls'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../../api'
import type { MapLink, MapToken, StageSetView } from '../../../api/types'
import FullscreenButton from '../../../components/FullscreenButton'
import Modal from '../../../components/Modal'
import ResourcePicker from '../../../components/ResourcePicker'
import ResourceView, { type ResourceTarget } from '../../../components/ResourceView'
import { brushTiles, distanceLabel, fogFromString, inGrid, routeCost, tileAt, tileCenter, tileIndex, tileKey, tilesBox, type Tile } from '../../../maps/geometry'
import type { DrawnRoute } from '../../../maps/MapOverlay'
import MapEditor from '../../../maps/MapEditor'
import type { DrawnPing } from '../../../maps/MapTokens'
import MapView, { fitScale, ScaleLegend } from '../../../maps/MapView'
import { defaultFogGroups, fogFor } from '../../../maps/tools/FogTool'
import { MapToolButtons, MapToolRow, useMapTools } from '../../../maps/toolbar/MapTools'
import { ArrowIcon, AutoCameraIcon, BullseyeIcon, FocusIcon, HighlightIcon, HomeIcon, IgnoreEffectsIcon, IgnoreTokensIcon, IsoIcon, MagnifierIcon, MinimapIcon, MoveIcon, PingIcon, RouteIcon, SheetIcon, TacticalIcon, TurnIcon } from '../../../maps/toolbar/icons'
import Minimap from './Minimap'
import TileInfo from './TileInfo'
import { Sep, ToolButton } from '../../../maps/toolbar/widgets'
import { PencilIcon } from '../../SetIcons'
import { paintRegion } from '../../../maps/tools/RegionsTool'
import type { MapCommand } from '../../../maps/useLocationMap'
import { PING_MS, usePings } from '../../../realtime/pings'
import Popover from '../../../components/Popover'
import ConditionsGrid from '../../../saga/conditions/ConditionsGrid'
import { tokenShape } from '../../../maps/MapTokens'
import { allowance, allowedModes, checkRoute, DEFAULT_RULES, findPath, MODE_NAMES, moverOf, planTerrain, reachable, REASONS, startState, worldOf } from '../../../maps/movement'
import type { MoveMode } from '../../../api/types'
import { useOptionalSaga } from '../../../saga/SagaContext'
import CharacterSheetModal from '../../../saga/sheet/CharacterSheet'
import { useCanvas } from '../../CanvasContext'
import { useStagePaused } from '../../StagePaused'
import { TITLE_H } from '../../constants'
import Toolbar from '../../Toolbar'
import type { SetViewProps } from '../../types'
import type { MapSetContent } from './types'

// three.js is big: the tactical map (plan 65) loads with the first one shown
const TacticalView = lazy(() => import('../../../maps/tactical/TacticalView'))
type TacticalCamera = import('../../../maps/tactical/TacticalView').TacticalCamera
type CameraLook = import('../../../maps/tactical/TacticalView').CameraLook

/** The Selection tool's modes. */
type Selection = 'select' | 'move' | 'highlight' | 'plan'

const sameTile = (a: Tile, b: Tile) => a[0] === b[0] && a[1] === b[1]
/** A planned move's token, going along its route (plan 59): ms per step at the Set's speed 1 to 9 (10: at once). */
const STEP_MS = [700, 520, 400, 300, 230, 170, 120, 80, 50]
type Glide = { points: [number, number][]; start: number; step: number; end: Tile; tiles: Tile[] }
/** Where a gliding token's centre is now (null: it's done). Eased in each step. */
export function glidePoint(g: Pick<Glide, 'points' | 'start' | 'step'>, now: number): [number, number] | null {
  const t = (now - g.start) / g.step
  const last = g.points.length - 1
  if (t >= last) return null
  const i = Math.max(0, Math.floor(t)), f = t - i
  const e = f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2
  const [a, b] = [g.points[i], g.points[i + 1]]
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]
}
/** A planned move's label: its steps, and what it counts when harder tiles cost more, in the map's units. */
export function routeLabel(map: { grid: Parameters<typeof distanceLabel>[0]; moves?: Parameters<typeof routeCost>[0] }, path: Tile[]): string {
  const cost = routeCost(map.moves, path) ?? path.length
  const steps = `${path.length} ${path.length === 1 ? 'tile' : 'tiles'}`
  return `${cost === path.length ? steps : `${steps}, counts ${cost}`} · ${distanceLabel(map.grid, cost)}`
}
/** A token's elevations to pick (plan 62): the ground, then steps of the rules' elevation step (and its own). */
export function elevationSteps(step: number, current: number): number[] {
  const out = Array.from({ length: 21 }, (_, i) => Math.round(i * step * 100) / 100)
  if (!out.includes(current)) out.push(current)
  return out.sort((a, b) => a - b)
}
/** How long grab attention's feedback shows (the button's pulse, the frame, the notice). */
const GRAB_MS = 2200

/** Each viewer's zoom and centre on a map Set, per location (plan 39): kept when they go to another Stage and come
 * back (and on reload), until the DM grabs attention again (`nonce`: the attention it was saved after). */
type SavedView = { view: SharedView; nonce: number | null }
const VIEW_KEY = (setId: number, locationId: number) => `sagacraft.mapView.${setId}.${locationId}`
export function loadView(setId: number, locationId: number): SavedView | null {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY(setId, locationId)) || 'null') as SavedView | null
    return saved && typeof saved.view?.k === 'number' ? saved : null
  } catch {
    return null
  }
}
function saveView(setId: number, locationId: number, saved: SavedView) {
  try { localStorage.setItem(VIEW_KEY(setId, locationId), JSON.stringify(saved)) } catch { /* storage full or off: not kept */ }
}

/** Where the map sits in the Set's content area: fitted and centred (the same for the DM and players). */
export function mapPlacement(set: StageSetView) {
  const content = set.content as MapSetContent
  const box = { w: set.width, h: set.height - TITLE_H }
  const size = content.map?.size ?? [1, 1]
  const s = fitScale(box, size)
  return { box, s, x: (box.w - size[0] * s) / 2, y: (box.h - size[1] * s) / 2 }
}

/** Grab attention on tiles: their box inside the Set's content area (players' view, or the DM's Play view). */
export function tilesRect(set: StageSetView, target: Record<string, unknown>) {
  const content = set.content as MapSetContent
  const tiles = target.tiles as Tile[] | undefined
  if (!content.map || !tiles?.length || (target.location_id && target.location_id !== content.map.location.id)) return null
  const place = mapPlacement(set)
  const [x, y, w, h] = tilesBox(content.map.grid, tiles)
  return { x: place.x + x * place.s, y: place.y + y * place.s, w: w * place.s, h: h * place.s }
}

/** The map's own zoom inside the Set: 1 fits it; panning keeps the map over the whole box. */
export interface InnerView { k: number; x: number; y: number }
export const INNER_FIT: InnerView = { k: 1, x: 0, y: 0 }
export const MAX_INNER = 8
/** How long the view takes to glide somewhere (ms, plan 67). */
const VIEW_GLIDE_MS = 450

export function clampInner(v: InnerView, w: number, h: number): InnerView {
  const k = Math.max(1, Math.min(MAX_INNER, v.k))
  return { k, x: Math.min(0, Math.max(w * (1 - k), v.x)), y: Math.min(0, Math.max(h * (1 - k), v.y)) }
}

/** Zoom by a factor around a point of the box (px from its top left). */
export function zoomInner(v: InnerView, factor: number, px: number, py: number, w: number, h: number): InnerView {
  const k = Math.max(1, Math.min(MAX_INNER, v.k * factor))
  return clampInner({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }, w, h)
}

/** A map's view to share: the zoom, and the map point at the centre of the box (0..1 of the map). */
export interface SharedView { k: number; cx: number; cy: number }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Pure: the view someone is looking at (their inner zoom and pan) as a shared view. */
export function viewOf(inner: InnerView, place: ReturnType<typeof mapPlacement>, size: [number, number]): SharedView {
  const bx = (place.box.w / 2 - inner.x) / inner.k
  const by = (place.box.h / 2 - inner.y) / inner.k
  return { k: inner.k, cx: clamp01((bx - place.x) / (size[0] * place.s)), cy: clamp01((by - place.y) / (size[1] * place.s)) }
}

/** Pure: the inner zoom and pan that shows a shared view in this Set (its own size and fit). */
export function innerFor(view: SharedView, place: ReturnType<typeof mapPlacement>, size: [number, number]): InnerView {
  const k = Math.max(1, Math.min(MAX_INNER, view.k))
  const bx = place.x + view.cx * size[0] * place.s
  const by = place.y + view.cy * size[1] * place.s
  return clampInner({ k, x: place.box.w / 2 - bx * k, y: place.box.h / 2 - by * k }, place.box.w, place.box.h)
}

export default function MapSetView({ set, mode, editor, attention, menuOpen }: SetViewProps) {
  const content = set.content as MapSetContent
  const map = content.map
  const saga = useOptionalSaga()
  const { scale } = useCanvas()
  const [tool, setTool] = useState<Selection>('select')
  // A token clicked (Select: its menu; Move: its layers) and a character's sheet opened from it
  const [tokenMenu, setTokenMenu] = useState<{ token: MapToken; at: { x: number; y: number } } | null>(null)
  // Plan 76: the Conditions grid for a character's token (from its menu)
  const [conditionsOf, setConditionsOf] = useState<{ ref: number; name: string; at: { x: number; y: number } } | null>(null)
  const [sheetOf, setSheetOf] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<ResourceTarget | null>(null)
  const [highlightDraft, setHighlightDraft] = useState<Tile[] | null>(null)
  const admin = content.locations !== undefined
  const playing = mode === 'play' && Boolean(editor) && admin
  const command = (name: string, args: Record<string, unknown>) => editor && editor.run(() => api.setCommand(editor.sagaId, set.id, name, args))
  // The DM shows a location: one of this map's, or another (added to the map, then shown)
  const [pickingMap, setPickingMap] = useState(false)
  const showLocation = (id: number) => {
    if (!editor || id === content.current) return
    const onMap = content.locations?.some((l) => l.id === id)
    void editor.run(async () => {
      if (!onMap) await api.addActors(editor.sagaId, set.id, { resource_ids: [id] })
      return api.setCommand(editor.sagaId, set.id, 'location.show', { location_id: id })
    })
  }
  // The map tools from the Stage go straight to the location's map, on the shown layer (the same commands as the
  // location page's)
  const run: MapCommand = async (name, args = {}) => {
    if (!editor || !map) return null
    let result = null
    await editor.run(async () => { result = await api.mapCommand(editor.sagaId, map.location.id, name, { layer: map.layer, ...args }) })
    return result
  }
  // The map tools (maps/toolbar): the same as the map editor's
  const tools = useMapTools({
    map, run, enabled: playing && Boolean(map),
    onOpenLink: (link) => setViewing({ id: link.resource_id, kind: link.kind, setId: set.id }),
    tokenActions: (token) => (
      <>
        <Sep />
        {token.kind === 'character' && token.ref && saga && (
          <ToolButton icon={<SheetIcon />} label="Open its sheet" text="Sheet" onClick={() => setSheetOf(token.ref!)} />
        )}
        <ToolButton icon={<FocusIcon />} label="Focus on it (your view)" text="Focus" onClick={() => focusToken(token)} />
        <ToolButton icon={<BullseyeIcon />} label="Grab attention on it" text="Grab" disabled={tokenHidden(token)}
          title={tokenHidden(token) ? 'Show it to players first' : 'Every view of this map zooms to it'} onClick={() => grabToken(token)} />
      </>
    ),
    onSelectionEscape: () => { if (tool === 'select') return false; setTool('select'); return true },
  })
  const selecting = tools.tool === 'select'
  const painting = playing && tools.tool === 'fog'

  const place = mapPlacement(set)
  // The map's own zoom and pan (wheel, buttons, drag once zoomed); grab attention brings it back to the whole map
  const body = useRef<HTMLDivElement>(null)
  const [inner, setInner] = useState<InnerView>(INNER_FIT)
  const pan = useRef<{ x: number; y: number; view: InnerView } | null>(null)
  // Grab attention: the DM's view (zoom and centre), else the whole map; another location: the whole map. Coming back
  // to this Stage: the view you left (unless the DM grabbed attention since)
  const sharedView = attention?.target?.view as SharedView | undefined
  const nonce = attention?.nonce ?? null
  const shownLocation = useRef<number | null>(null)
  useEffect(() => {
    if (!map) return
    const saved = loadView(set.id, map.location.id)
    const next = saved && saved.nonce === nonce ? innerFor(saved.view, place, map.size)
      : sharedView ? innerFor(sharedView, place, map.size) : INNER_FIT
    // Plan 67: the same map, the DM grabbing attention: the view glides there
    if (shownLocation.current === map.location.id) glideView(next, false)
    else setInner(next)
    shownLocation.current = map.location.id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, map?.location.id])
  // What you zoom or pan to is kept (what the Set sets by itself isn't: a fresh "fit" would overwrite it)
  const moved = useRef(false)
  const moveView: typeof setInner = (next) => {
    cancelAnimationFrame(viewGlide.current)
    moved.current = true
    setInner(next)
  }
  // Plan 67: the view glides (the zoomed layer's transform animated here, the view set at its end) to a grab, a focus,
  // a ping's notice, the auto camera's events; `mine`: kept as the viewer's own view (not a grab's nor the auto camera's)
  const zoomEl = useRef<HTMLDivElement>(null)
  const innerNow = useRef(inner)
  innerNow.current = inner
  const viewGlide = useRef(0)
  const glideView = (next: InnerView, mine = true) => {
    cancelAnimationFrame(viewGlide.current)
    const el = zoomEl.current
    const done = () => { if (mine) moveView(next); else setInner(next) }
    if (!el || tacticalRef.current) return done() // the 3D camera glides by itself
    const from = innerNow.current
    const w = place.box.w, h = place.box.h
    const centre = (v: InnerView) => [(w / 2 - v.x) / v.k, (h / 2 - v.y) / v.k]
    const [c0, c1] = [centre(from), centre(next)]
    const start = performance.now()
    const step = () => {
      const u = Math.min(1, (performance.now() - start) / VIEW_GLIDE_MS)
      const e = u * u * (3 - 2 * u)
      const k = from.k * Math.pow(next.k / from.k, e)
      const cx = c0[0] + (c1[0] - c0[0]) * e, cy = c0[1] + (c1[1] - c0[1]) * e
      el.style.transform = `translate(${w / 2 - cx * k}px, ${h / 2 - cy * k}px) scale(${k})`
      if (u < 1) viewGlide.current = requestAnimationFrame(step)
      else done()
    }
    step()
  }
  useEffect(() => () => cancelAnimationFrame(viewGlide.current), [])
  useEffect(() => {
    if (moved.current && map) saveView(set.id, map.location.id, { view: viewOf(inner, place, map.size), nonce })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inner])
  // Plan 65: the tactical map (the DM's toggle, for everyone) draws the map in 3D, with its own camera
  // Plan 66: players (and viewers) turn it on or off for themselves; their choice holds until the DM changes it
  const OWN_TACTICAL_KEY = `sagacraft.tactical.${set.id}`
  const sharedTactical = Boolean(content.tactical)
  const [ownTactical, setOwnTacticalState] = useState<{ dm: boolean; on: boolean } | null>(() => {
    try { return JSON.parse(localStorage.getItem(OWN_TACTICAL_KEY) ?? 'null') } catch { return null }
  })
  const setOwnTactical = (on: boolean) => {
    const own = { dm: sharedTactical, on }
    setOwnTacticalState(own)
    try { localStorage.setItem(OWN_TACTICAL_KEY, JSON.stringify(own)) } catch { /* not kept */ }
  }
  const tacticalOn = !admin && ownTactical && ownTactical.dm === sharedTactical ? ownTactical.on : sharedTactical
  const tactical = Boolean(tacticalOn && map)
  // Each viewer's camera (plan 66): perspective or isometric, kept in this browser; the camera's buttons
  const [iso, setIsoState] = useState(() => { try { return localStorage.getItem('sagacraft.tactical.iso') !== '0' } catch { return true } }) // isometric by default (plan 67)
  const setIso = (on: boolean) => { setIsoState(on); try { localStorage.setItem('sagacraft.tactical.iso', on ? '1' : '0') } catch { /* not kept */ } }
  const [cameraMove, setCameraMove] = useState<TacticalCamera | null>(null)
  /** Plan 68: the 3D camera's view on the map (the minimap draws it). */
  const [cameraLook, setCameraLook] = useState<CameraLook | null>(null)
  /** The last tile clicked on the tactical map (its magnifier looks there when no token is picked). */
  const [lastTile, setLastTile] = useState<Tile | null>(null)
  const [tileInfo, setTileInfo] = useState<{ tile: Tile; at: { x: number; y: number } } | null>(null)
  const tacticalRef = useRef(tactical)
  useEffect(() => { if (tactical && tools.tool !== 'select') tools.setTool('select') }, [tactical]) // eslint-disable-line react-hooks/exhaustive-deps
  tacticalRef.current = tactical
  // Its camera follows the Set's view (a focus, a grab, a ping's notice, the minimap: their centre and zoom, each keeping
  // their angle); turned by hand, its own view is what the DM's grab sends
  const sharedNow = useMemo(() => (map ? viewOf(inner, place, map.size) : null), [inner]) // eslint-disable-line react-hooks/exhaustive-deps
  const cameraView = useRef<SharedView | null>(null)
  useEffect(() => { cameraView.current = null }, [inner, tactical, map?.location.id])
  const shownView = () => (map ? (tactical && cameraView.current) || viewOf(inner, place, map.size) : null)
  useEffect(() => {
    const el = body.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (tacticalRef.current) return // the 3D board zooms itself
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const sx = rect.width / el.clientWidth || 1 // the Stage's zoom
      const px = (e.clientX - rect.left) / sx, py = (e.clientY - rect.top) / sx
      moveView((v) => zoomInner(v, Math.exp(-e.deltaY * 0.0015), px, py, el.clientWidth, el.clientHeight))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  // Pings: players and the DM (not viewers, not the live link's screen), on the live Stage
  const role = saga?.saga.me.role
  const paused = useStagePaused() // players: the DM paused the game (plan 58)
  const canPing = Boolean(map) && mode !== 'build' && ((role === 'player' && !paused) || (role === 'admin' && playing))
  const [pingArmed, setPingArmed] = useState(false)
  const [pings, setPings] = useState<DrawnPing[]>([])
  const subscribe = usePings()
  // Tokens the DM is dragging (plan 39): drawn where they'd land; dropped, they stay there until the map has moved
  // them (no jump back), cancelled they go back at once; a drag left hanging goes after a while
  const [remoteDrags, setRemoteDrags] = useState<Record<string, { tile: Tile; live: boolean }>>({})
  // Moves others are planning (plan 59): their routes, by token
  const [remoteRoutes, setRemoteRoutes] = useState<Record<string, { path: Tile[]; origin: Tile }>>({})
  // Planned moves being made (plan 59): the tokens go along their routes at the Set's speed
  const [glides, setGlides] = useState<Record<string, Glide>>({})
  const [frame, setFrame] = useState(0)
  const speed = content.move_speed ?? 5
  const glideAlong = (token: string, from: Tile, path: Tile[]) => {
    const t = map?.tokens?.find((x) => x.id === token)
    if (!map || !t || speed >= 10 || !path.length) return
    const points = [from, ...path].map((tile) => { const s = tokenShape(map.grid, tile, t.size); return [s.cx, s.cy] as [number, number] })
    setGlides((g) => ({ ...g, [token]: { points, start: performance.now(), step: STEP_MS[Math.max(1, speed) - 1], end: path[path.length - 1], tiles: [from, ...path] } }))
  }
  const glideRef = useRef(glideAlong) // the socket's listener calls the latest (the map, the speed)
  glideRef.current = glideAlong
  const gliding = Object.keys(glides).length > 0
  useEffect(() => {
    if (!gliding) return
    let raf = 0
    const tick = () => {
      const now = performance.now()
      // Done: once the map has the token where it went (or a while after the route's end)
      setGlides((g) => {
        const done = Object.entries(g).filter(([id, x]) => glidePoint(x, now) === null && (
          now - x.start > x.step * x.points.length + 2500 || map?.tokens?.some((t) => t.id === id && sameTile(t.tile, x.end))))
        if (!done.length) return g
        const next = { ...g }
        done.forEach(([id]) => delete next[id])
        return next
      })
      setFrame((f) => f + 1)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gliding, map?.tokens])
  const glidePoints: Record<string, [number, number]> = {}
  if (gliding) {
    const now = performance.now()
    for (const [id, g] of Object.entries(glides)) glidePoints[id] = glidePoint(g, now) ?? g.points[g.points.length - 1]
  }
  void frame
  const dragTimers = useRef<Record<string, number>>({})
  const forgetDrag = (token: string) => setRemoteDrags((d) => {
    if (!(token in d)) return d
    const next = { ...d }
    delete next[token]
    return next
  })
  useEffect(() => {
    const tokens = map?.tokens ?? []
    setRemoteDrags((d) => {
      const done = Object.keys(d).filter((id) => !d[id].live && tokens.some((t) => t.id === id && t.tile[0] === d[id].tile[0] && t.tile[1] === d[id].tile[1]))
      if (!done.length) return d
      const next = { ...d }
      done.forEach((id) => delete next[id])
      return next
    })
  }, [map?.tokens])
  useEffect(() => subscribe?.((p) => {
    const auto = autoRef.current
    const sizeOf = (id: string) => auto.tokens.find((t) => t.id === id)?.size ?? 1
    if (p.type === 'action_focus') { // plan 67: an action ran on a character: the auto camera goes to its token
      const token = auto.tokens.find((t) => t.kind === 'character' && t.ref === p.resource_id)
      if (auto.on && token) auto.focus(token.tile, token.size)
      return
    }
    if (p.set_id !== set.id || p.location_id !== map?.location.id) return
    if (p.type === 'token_route') { // a move someone is planning (plan 59): its route, until it's made or dropped
      const { path, origin, token } = p
      if (auto.on && path?.length) auto.focus(path[path.length - 1], sizeOf(token))
      if (p.moved && path && origin) glideRef.current(token, origin, path) // made: it goes along its route
      setRemoteRoutes((r) => {
        const next = { ...r }
        if (path && path.length && origin && !p.moved) next[token] = { path, origin }
        else delete next[token]
        return next
      })
      return
    }
    if (p.type === 'token_drag') {
      window.clearTimeout(dragTimers.current[p.token])
      const tile = p.tile
      if (tile && auto.on) auto.focus(tile, sizeOf(p.token))
      if (tile) {
        setRemoteDrags((d) => ({ ...d, [p.token]: { tile, live: true } }))
        dragTimers.current[p.token] = window.setTimeout(() => forgetDrag(p.token), 30000)
      } else if (p.dropped) {
        setRemoteDrags((d) => (d[p.token] ? { ...d, [p.token]: { ...d[p.token], live: false } } : d))
        dragTimers.current[p.token] = window.setTimeout(() => forgetDrag(p.token), 3000)
      } else forgetDrag(p.token)
      return
    }
    const key = `${p.member_id}-${Date.now()}`
    setPings((list) => [...list.filter((x) => !x.key.startsWith(`${p.member_id}-`)), { key, tile: p.tile, color: p.color, name: p.name }])
    window.setTimeout(() => setPings((list) => list.filter((x) => x.key !== key)), PING_MS)
  }), [subscribe, set.id, map?.location.id])
  const [pingError, setPingError] = useState('')
  // Plan 67: the auto camera (each viewer's, kept in this browser): the view goes, about ten tiles around, to a token
  // someone else drags, a move someone else plans (its route's end), a character an action runs on. Grab attention and
  // the viewer's own pans still work: the next event takes the view again.
  const AUTO_KEY = `sagacraft.autocam.${set.id}`
  const [autoCam, setAutoCamState] = useState(() => { try { return localStorage.getItem(AUTO_KEY) === '1' } catch { return false } })
  const setAutoCam = (on: boolean) => { setAutoCamState(on); try { localStorage.setItem(AUTO_KEY, on ? '1' : '0') } catch { /* not kept */ } }
  const autoFocus = (tile: Tile, size = 1) => {
    if (!map) return
    const shape = tokenShape(map.grid, tile, size)
    const across = 21 * (map.grid.size || 1) * place.s // ten tiles each way, at zoom 1
    const k = Math.max(1, Math.min(MAX_INNER, Math.min(place.box.w, place.box.h) / Math.max(1, across)))
    glideView(innerFor({ k, cx: shape.cx / map.size[0], cy: shape.cy / map.size[1] }, place, map.size), false)
  }
  const autoRef = useRef({ on: autoCam, focus: autoFocus, tokens: map?.tokens ?? [] })
  autoRef.current = { on: autoCam, focus: autoFocus, tokens: map?.tokens ?? [] }
  // A ping's notice (top right of the screen, for everyone who sees the map): clicking it zooms the map to the tile
  const goToPing = (tile: Tile) => {
    if (!map) return
    const [x, y] = tileCenter(map.grid, tile[0], tile[1])
    glideView(innerFor({ k: Math.max(shownView()?.k ?? inner.k, 2.5), cx: x / map.size[0], cy: y / map.size[1] }, place, map.size))
  }
  useEffect(() => {
    if (!pingArmed) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPingArmed(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pingArmed])
  const sendPing = (tile: Tile) => {
    const sagaId = editor?.sagaId ?? saga?.sagaId
    if (!sagaId || !map || !inGrid(map.grid, tile)) return
    setPingArmed(false)
    api.ping(sagaId, set.id, tile).catch((e: Error) => { setPingError(e.message); window.setTimeout(() => setPingError(''), 2500) })
  }
  // Alt+click pings straight away: the tile under the pointer
  const tileUnder = (e: ReactPointerEvent): Tile | null => {
    const world = body.current?.querySelector('.map-world')
    if (!world || !map) return null
    const rect = world.getBoundingClientRect()
    return tileAt(map.grid, ((e.clientX - rect.left) / rect.width) * map.size[0], ((e.clientY - rect.top) / rect.height) * map.size[1])
  }

  const canPan = !tactical && inner.k > 1 && !(playing && (tools.armed || (selecting && tool === 'highlight')))
  const startPan = (e: ReactPointerEvent) => {
    if (canPing && e.altKey && e.button === 0) {
      const tile = tileUnder(e)
      if (tile) { e.stopPropagation(); sendPing(tile) }
      return
    }
    if (!canPan || e.button !== 0) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    pan.current = { x: e.clientX, y: e.clientY, view: inner }
  }
  const movePan = (e: ReactPointerEvent) => {
    const p = pan.current
    const el = body.current
    if (!p || !el) return
    const sx = el.getBoundingClientRect().width / el.clientWidth || 1
    moveView(clampInner({ ...p.view, x: p.view.x + (e.clientX - p.x) / sx, y: p.view.y + (e.clientY - p.y) / sx }, el.clientWidth, el.clientHeight))
  }
  // Plan 64: the minimap, by Ping (each viewer's own choice, kept in this browser)
  const MINIMAP_KEY = `sagacraft.minimap.${set.id}`
  const [minimap, setMinimapState] = useState(() => { try { return localStorage.getItem(MINIMAP_KEY) === '1' } catch { return false } })
  const setMinimap = (on: boolean) => { setMinimapState(on); try { localStorage.setItem(MINIMAP_KEY, on ? '1' : '0') } catch { /* not kept */ } }
  /** What the Set shows now, in map px (the minimap's box). */
  const shownRect = () => {
    const s = place.s || 1
    const x0 = (-inner.x / inner.k - place.x) / s, y0 = (-inner.y / inner.k - place.y) / s
    return { x: x0, y: y0, w: place.box.w / inner.k / s, h: place.box.h / inner.k / s }
  }
  const zoomBy = (factor: number) => {
    const el = body.current
    if (el) moveView(zoomInner(inner, factor, el.clientWidth / 2, el.clientHeight / 2, el.clientWidth, el.clientHeight))
  }
  const fog = !map ? null : map.fog.states !== undefined
    ? (map.fog.states ? fogFromString(map.fog.states) : null)
    : painting ? tools.fog.fog : fogFor(map, defaultFogGroups(map))

  const clickLink = (link: MapLink) => {
    if (admin && link.kind === 'location' && content.locations?.some((l) => l.id === link.resource_id)) {
      void command('location.show', { location_id: link.resource_id })
      return
    }
    if (admin || content.interactive) setViewing({ id: link.resource_id, kind: link.kind, setId: set.id })
  }

  // Highlight: the DM keeps the tiles while it's off (players get them only when on)
  const savedHighlight: Tile[] = (admin ? content.config?.highlight : map?.highlight) ?? []
  const highlightOn = admin ? content.config?.highlight_on !== false : true
  const [highlightBrush, setHighlightBrush] = useState(1)
  const [highlightHover, setHighlightHover] = useState<Tile[]>([])
  const highlightMode = useRef<'add' | 'remove'>('add')
  const highlighting = playing && selecting && tool === 'highlight' && Boolean(map)
  // A stroke starting on a highlighted tile removes, else adds (brush size); saved when released
  const onHighlight = highlighting && map ? {
    onTile: (phase: 'down' | 'move' | 'up', tile: Tile, _p: unknown, e: { buttons: number }) => {
      if (phase === 'up') {
        if (highlightDraft) void command('highlight', { tiles: highlightDraft.length ? highlightDraft : null })
        setHighlightDraft(null)
        return
      }
      const tiles = inGrid(map.grid, tile) ? brushTiles(map.grid, tile, highlightBrush) : []
      if (phase === 'move' && !e.buttons) {
        setHighlightHover(tiles)
      } else if (phase === 'down' && tiles.length) {
        highlightMode.current = savedHighlight.some((t) => tileKey(t) === tileKey(tile)) ? 'remove' : 'add'
        setHighlightDraft(paintRegion(savedHighlight, tiles, highlightMode.current))
      } else if (phase === 'move' && highlightDraft) {
        setHighlightDraft(paintRegion(highlightDraft, tiles, highlightMode.current))
      }
    },
  } : {}
  // Grab attention: every view of this Set takes the DM's zoom and centre. The DM sees it happen: the button pulses,
  // a frame flashes around what players now see, a notice says so (or why not)
  const [grabbed, setGrabbed] = useState<{ key: number; text: string; ok: boolean } | null>(null)
  const grabTimer = useRef(0)
  const grabFeedback = (ok: boolean, text: string) => {
    window.clearTimeout(grabTimer.current)
    setGrabbed({ key: Date.now(), ok, text })
    grabTimer.current = window.setTimeout(() => setGrabbed(null), GRAB_MS)
  }
  useEffect(() => () => window.clearTimeout(grabTimer.current), [])
  const grabView = (view: SharedView, what: string) => {
    if (!editor) return
    if (!editor.stage.is_live) return grabFeedback(false, 'Make this Stage live first: players see only the live Stage')
    void editor.run(() => api.grabAttention(editor.sagaId, set.id, null, { view })).then(() => grabFeedback(true, what))
  }
  const grabAttention = () => { const v = shownView(); if (v) grabView(v, 'Players now see your view') }
  // Tokens: the DM drags them in Play with ✥ Move; Select opens a token's menu
  // While dragging, the others see where it would land (the live Stage only); the drop's end goes once it's saved
  const live = Boolean(editor?.stage.is_live)
  const dragTile = (token: MapToken, tile: Tile | null) => {
    if (editor && live) void api.tokenDrag(editor.sagaId, set.id, token.id, tile).catch(() => undefined)
  }
  // Plan 114: the token stays on the tile it was dropped on while the server catches up (never back and out again)
  const moveToken = (token: MapToken, tile: Tile) => {
    setRemoteDrags((d) => ({ ...d, [token.id]: { tile, live: false } }))
    const settled = () => setRemoteDrags((d) => {
      if (d[token.id]?.live !== false || d[token.id].tile[0] !== tile[0] || d[token.id].tile[1] !== tile[1]) return d
      const { [token.id]: _done, ...rest } = d
      return rest
    })
    void run('tokens.move', { id: token.id, tile }).then(() => {
      if (editor && live) void api.tokenDrag(editor.sagaId, set.id, token.id, null, true).catch(() => undefined)
    }).then(() => window.setTimeout(settled, 4000), settled) // (a refused move: back where it was)
  }
  const pickToken = (token: MapToken, at: { x: number; y: number }) => setTokenMenu({ token, at })
  // Plan 89: with Select, a click on a character's token opens its sheet; its menu (any token's) on a right click or a
  // two-finger tap; tokens without a sheet keep their menu on a click
  const clickToken = (token: MapToken, at: { x: number; y: number }) => {
    if (token.kind === 'character' && token.ref && saga) { setTokenMenu(null); setSheetOf(token.ref) }
    else pickToken(token, at)
  }
  // Players and viewers: a click on a character's token they can see opens its sheet; they move the tokens the DM lets
  // them (`movable`, plan 58) by planning the move (plan 59: below).
  const memberSaga = !admin && mode === 'view' ? saga?.sagaId : undefined
  // Planning a move (plan 59): pick a token you may move, then tiles (each touching the last, or a far one: the cheapest
  // way there); everyone sees the route while it's planned; Move makes it. Players plan (they no longer drag, plan 58);
  // the DM drags, or plans with the Selection tool's Plan. Plan 62: by the Saga template's movement rules
  // (maps/movement.ts): a movement mode, ignoring tokens or temporary effects, the token's allowance (its speed) and the
  // tiles it can still reach; the server checks the move the same way.
  type Plan = { token: string | null; path: Tile[]; mode: MoveMode; ignoreTokens: boolean; ignoreEffects: boolean }
  const [plan, setPlanState] = useState<Plan | null>(null)
  const setPlan = (next: Partial<Plan> | null) => setPlanState((p) => (next === null ? null
    : { token: null, path: [], mode: 'walk', ignoreTokens: false, ignoreEffects: false, ...(p ?? {}), ...next }))
  const planSaga = editor?.sagaId ?? memberSaga
  const planToken = plan?.token ? map?.tokens?.find((t) => t.id === plan.token) : undefined
  const mayPlan = (t: MapToken) => admin || Boolean(t.movable)
  const known = (t: Tile) => admin || !fog || (map ? fog[tileIndex(map.grid, t)] >= 1 : false) // 1 known, 2 visible (geometry.mergeFog)
  const rules = map?.movement ?? DEFAULT_RULES
  const modes = allowedModes(rules)
  const flags = { ignoreTokens: Boolean(plan?.ignoreTokens), ignoreEffects: Boolean(plan?.ignoreEffects) }
  const moveWorld = map && planToken ? worldOf(map, admin ? undefined : known) : null
  const mover = planToken && plan ? moverOf(planToken, plan.mode, rules) : null
  const checked = moveWorld && mover && plan ? checkRoute(moveWorld, mover, plan.path, flags) : null
  const budget = planToken && plan && map ? allowance(planToken, plan.mode, map.grid) : null
  const shareRoute = (token: string, path: Tile[]) => {
    if (planSaga && live) void api.tokenRoute(planSaga, set.id, token, path.length ? path : null).catch(() => undefined)
  }
  const startPlan = () => { setTokenMenu(null); setPlan({ token: null, path: [] }) }
  const pickForPlan = (t: MapToken) => {
    if (!mayPlan(t)) return
    if (plan?.token && plan.token !== t.id) shareRoute(plan.token, [])
    setPlan({ token: t.id, path: [], mode: modes.some((m) => m.key === plan?.mode) ? plan!.mode : modes[0]?.key ?? 'walk' })
  }
  const planTo = (tile: Tile) => {
    if (!plan?.token || !planToken || !map || !inGrid(map.grid, tile) || !moveWorld || !mover) return
    const back = plan.path.findIndex((t) => sameTile(t, tile))
    let path: Tile[]
    if (sameTile(tile, planToken.tile)) path = []
    else if (back >= 0) path = plan.path.slice(0, back + 1)
    else {
      const from = checked?.ok ? checked.end : startState(moveWorld, mover)
      const steps = findPath(moveWorld, mover, from, tile, flags)
      if (!steps) return grabFeedback(false, "No way there (blocked, a wall, a creature, too steep, or tiles you don't know)")
      path = [...(checked?.ok ? plan.path : []), ...steps]
    }
    setPlan({ path })
    shareRoute(plan.token, path)
  }
  const undoStep = () => {
    if (!plan?.token || !plan.path.length) return
    const path = plan.path.slice(0, -1)
    setPlan({ path })
    shareRoute(plan.token, path)
  }
  const clearRoute = () => {
    if (!plan?.token) return
    setPlan({ path: [] })
    shareRoute(plan.token, [])
  }
  const stopPlan = () => {
    if (plan?.token) shareRoute(plan.token, [])
    setPlan(null)
    if (tool === 'plan') setTool('select')
  }
  const canMove = Boolean(plan?.token && plan.path.length && checked?.ok && checked.stop)
  const makeMove = () => {
    if (!plan?.token || !plan.path.length || !planSaga || !canMove) return
    const { token, path, mode } = plan
    if (planToken) glideAlong(token, planToken.tile, path) // it goes along its route at once, here
    const done = () => { shareRoute(token, []); setPlan(editor ? { token: null, path: [] } : null) }
    const move = () => api.act(planSaga, set.id, 'token.move', { id: token, path, mode, ignore_tokens: flags.ignoreTokens, ignore_effects: flags.ignoreEffects })
    if (editor) void editor.run(move).then(done)
    else void move().then(done).catch((e: Error) => grabFeedback(false, e.message))
  }
  const planning = plan !== null && Boolean(map) && (admin ? playing && selecting && tool === 'plan' : Boolean(memberSaga) && !paused)
  // Plan 63: a tool is on only while it's picked and its menu is open. Another map tool, another Selection mode, or the
  // Map's menu closing (the Set bar closed, another Set opened) ends the plan; closing the menu also takes the map
  // back to Select, so nothing out of sight acts on a click
  useEffect(() => {
    if (plan && admin && !selecting) stopPlan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tools.tool])
  useEffect(() => {
    if (menuOpen !== false) return
    if (plan) stopPlan()
    tools.setTool('select')
    setTool('select')
    setTokenMenu(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen])
  // A plan whose token can't be moved any more (its turn ended, the game paused) goes
  useEffect(() => {
    if (plan?.token && !admin && (!planToken || !planToken.movable || paused)) { shareRoute(plan.token, []); setPlan(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planToken?.movable, paused])
  // What's left of its allowance, and the tiles it can still reach with it
  const spent = checked?.ok ? checked.cost : 0
  const left = budget !== null ? Math.round((budget - spent) * 100) / 100 : null
  const reach = useMemo(() => {
    if (!planning || !moveWorld || !mover || left === null || left <= 0 || (checked && !checked.ok)) return []
    const from = checked?.ok ? checked.end : startState(moveWorld, mover)
    return [...reachable(moveWorld, mover, from, left, flags).keys()].map((k) => k.split(',').map(Number) as Tile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planning, map, plan?.token, plan?.path, plan?.mode, plan?.ignoreTokens, plan?.ignoreEffects, left])
  // Plan 63: the terrain as the planner shows it, for the planned token's walking step (none picked: the default size's)
  const walkStep = mover?.walk ?? rules.sizes.find((x) => x.key === rules.default_size)?.walk ?? 5
  const terrain = useMemo(() => (planning && map ? planTerrain(map, walkStep, admin ? undefined : known) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planning, map?.moves, map?.elevation, map?.grid, walkStep, fog])
  const units = (tiles: number) => (map ? distanceLabel(map.grid, Math.round(tiles * 100) / 100) : '')
  const unit = map?.grid.unit || 'units'
  const routeInfo = (): { label: string; lines: string[]; warn: boolean; over?: number } | null => {
    if (!plan?.path.length || !map || !checked) return null
    const n = plan.path.length
    const lines: string[] = []
    if (checked.vertical > 0) lines.push(`↕ ${Math.round(checked.vertical * 100) / 100} ${unit} up and down`)
    if (!checked.ok) lines.push(`⚠ ${REASONS[checked.reason!]}`)
    else if (!checked.stop) lines.push(`⚠ ${REASONS.stop}`)
    let over: number | undefined
    if (budget !== null && checked.ok) {
      over = checked.totals.findIndex((t) => t > budget + 1e-9)
      if (over < 0) over = undefined
      lines.push(left! >= 0 ? `${units(left!)} left of ${units(budget)}` : `⚠ ${units(-left!)} too far (of ${units(budget)})`)
    }
    const cost = checked.ok ? checked.cost : n
    return { label: `${n} ${n === 1 ? 'tile' : 'tiles'} · ${units(cost)}`, lines, warn: !checked.ok || !checked.stop || (left !== null && left < 0), over }
  }
  const hint = !plan?.token ? 'Pick a token to move'
    : !plan.path.length ? (budget !== null ? `Click tiles: one by one, or a far one (${units(budget)} ${MODE_NAMES[plan.mode].toLowerCase()})` : 'Click tiles: one by one, or a far one')
    : !checked?.ok ? REASONS[checked!.reason!] : !checked.stop ? REASONS.stop
    : left !== null && left < 0 ? `${units(-left)} past its allowance` : ''
  const planControls = plan && (
    <>
      {/* Fixed places (plan 62): mode, the toggles, Undo, Move, then the hint; nothing moves as the plan changes */}
      <select className="small plan-mode" aria-label="Movement mode" disabled={!plan.token || modes.length < 2} value={plan.mode}
        title="How it moves (the Saga template's movement rules)" onChange={(e) => setPlan({ mode: e.target.value as MoveMode })}>
        {modes.map((m) => <option key={m.key} value={m.key}>{MODE_NAMES[m.key]}</option>)}
      </select>
      <ToolButton icon={<IgnoreTokensIcon />} label="Ignore tokens" on={plan.ignoreTokens} disabled={!plan.token}
        title={plan.ignoreTokens ? 'Ignoring other tokens: click to count them again' : 'Ignore other tokens (move through them)'}
        onClick={() => setPlan({ ignoreTokens: !plan.ignoreTokens })} />
      <ToolButton icon={<IgnoreEffectsIcon />} label="Ignore temporary effects" on={plan.ignoreEffects} disabled={!plan.token}
        title={plan.ignoreEffects ? 'Ignoring temporary effects: click to count them again' : "Ignore temporary effects (regions' difficult terrain)"}
        onClick={() => setPlan({ ignoreEffects: !plan.ignoreEffects })} />
      <Sep />
      <button type="button" className="small" disabled={!plan.token || !plan.path.length} onClick={undoStep} title="Take back the last point">Undo</button>
      <button type="button" className="small primary" disabled={!canMove} onClick={makeMove}
        title={canMove ? 'Make the move: it goes along its route' : 'Plan a route it can take first'}>✓ Move</button>
      {hint && <span className="map-tool-hint">{hint}</span>}
      <button type="button" className="small ghost" onClick={stopPlan} aria-label="Stop planning">✕</button>
    </>
  )
  const routes: DrawnRoute[] = map ? [
    ...Object.entries(remoteRoutes).flatMap(([id, r]) => {
      const t = map.tokens?.find((x) => x.id === id)
      return t && id !== plan?.token ? [{ key: id, from: r.origin, path: r.path, color: t.color, label: routeLabel(map, r.path) }] : []
    }),
    ...(planning && plan?.token && planToken && plan.path.length
      ? [{ key: 'mine', from: planToken.tile, path: plan.path, color: planToken.color, mine: true, onUndo: undoStep, onClear: clearRoute,
        onMove: canMove ? makeMove : undefined,
        ...(routeInfo() ?? { label: routeLabel(map, plan.path), lines: [], warn: false }) }] : []),
  ] : []
  const memberTokens = memberSaga ? (planning
    ? { onPick: pickForPlan, picked: plan?.token ?? null }
    : { onPick: (t: MapToken) => { if (t.kind === 'character' && t.ref) setSheetOf(t.ref) } }) : {}
  // The view centred on a token (closer than now, at least ×2.5)
  const tokenView = (token: MapToken): SharedView | null => {
    if (!map) return null
    const shape = tokenShape(map.grid, token.tile, token.size)
    return { k: Math.max(shownView()?.k ?? inner.k, 2.5), cx: shape.cx / map.size[0], cy: shape.cy / map.size[1] }
  }
  const focusToken = (token: MapToken) => {
    const view = tokenView(token)
    if (view && map) glideView(innerFor(view, place, map.size))
  }
  const grabToken = (token: MapToken) => {
    const view = tokenView(token)
    if (!view || !map) return
    grabView(view, `Players now look at ${token.name ?? 'the token'}`)
    if (editor?.stage.is_live) glideView(innerFor(view, place, map.size)) // you look there too
  }
  const playersGroup = saga?.saga.groups.find((g) => g.key === 'players')
  const tokenHidden = (token: MapToken) => !token.visibility || (!token.visibility.groups.length && !token.visibility.members.length && !token.visibility.owner)
  const setTokenHidden = (token: MapToken, hide: boolean) => void run('tokens.save', {
    token: { id: token.id, visibility: hide ? { groups: [], members: [] } : { groups: playersGroup ? [playersGroup.id] : [], members: [] } },
  })

  const shownMap = map && admin ? { ...map, highlight: highlightOn ? (highlightDraft ?? savedHighlight) : null } : map
  const toolProps = playing && !selecting ? tools.mapProps : {}
  // Off: the DM still sees (and paints) the kept tiles, outlined
  const highlightPreview = highlighting ? [...(highlightOn ? [] : (highlightDraft ?? savedHighlight)), ...(highlightDraft ? [] : highlightHover)] : []

  return (
    <div className={`map-set mode-${mode}`}>
      {!admin && memberSaga && map && (
        // Players and viewers (plan 59): the Map in their Set bar, with what they may do: Select (open what they click)
        // and Move (plan a move of a token the DM lets them move; its controls in the tool row)
        <>
          <Toolbar id="main">
            <ToolButton icon={<ArrowIcon />} label="Select" text="Select" on={!plan}
              title="Click a character's token for its sheet, a linked place to open it" onClick={stopPlan} />
            <ToolButton icon={<RouteIcon />} label="Move" text="Move" on={Boolean(plan)} disabled={paused || !map.tokens?.some((t) => t.movable)}
              title={paused ? 'The DM paused the game' : map.tokens?.some((t) => t.movable)
                ? 'Plan a move: pick your token, then its route (everyone sees it); Move makes it'
                : "The DM hasn't let you move a token here (yet)"}
              onClick={() => (plan ? undefined : startPlan())} />
            <Sep />
            <ToolButton icon={<TacticalIcon />} label="Tactical map" text="Tactical" on={tactical}
              title={tactical ? 'The tactical map (3D), on your screen: click for the flat map' : 'See the map as a 3D tactical board (on your screen)'}
              onClick={() => setOwnTactical(!tactical)} />
          </Toolbar>
          {plan && <Toolbar id="sub">{planControls}</Toolbar>}
        </>
      )}
      {admin && mode !== 'view' && (
        <Toolbar id="main">
          {playing && map && (
            <>
              <ToolButton icon={<PencilIcon />} label="Full editor" title="The full map editor (grid, fog, background, layers, pictures)" onClick={() => setEditing(true)} />
              <Sep />
            </>
          )}
          {/* The shown location: a picker, this map's locations on top, every other one below */}
          <button className="small map-pick" title="Players see this location: pick another" onClick={() => setPickingMap(true)}>
            <span className="scene-tab-dot" />{content.locations!.find((l) => l.id === content.current)?.name ?? 'Pick a location…'} ▾
          </button>
          {map && map.layers.length > 1 && (
            <EchoSelect className="small map-layer-select" aria-label="Layer" title="The layer players see" value={map.layer}
              onChange={(picked) => void command('layer.show', { layer_id: picked })}>
              {[...map.layers].reverse().map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </EchoSelect>
          )}
          {map && (
            <ToolButton icon={<TacticalIcon />} label="Tactical map" text="Tactical" on={Boolean(content.tactical)}
              title={content.tactical ? 'The tactical map (3D) is on, for everyone: click for the flat map' : 'Show the map as a 3D tactical board, for everyone'}
              onClick={() => void command('tactical.set', { on: !content.tactical })} />
          )}
          {playing && map && (
            <>
              <Sep />
              <ToolButton icon={<BullseyeIcon />} label="Grab attention" className={`map-tool-main ${grabbed?.ok ? 'pulse' : ''}`}
                title={editor?.stage.is_live ? 'Grab attention: every view of this map takes your zoom and centre' : 'Grab attention (make this Stage live first)'}
                onClick={grabAttention} />
              <MapToolButtons tools={tools} only={tactical ? ['select'] : undefined} />
            </>
          )}
          <ResourcePicker open={pickingMap} title="Show a location" kinds={['location']} multiple={false}
            favorites={content.locations!.map((l) => l.id)} favoritesLabel="On this map" othersLabel="Other locations"
            onPick={([id]) => id !== undefined && showLocation(id)} onClose={() => setPickingMap(false)} />
        </Toolbar>
      )}
      {playing && map && (
        <Toolbar id="sub">
          <MapToolRow tools={tools} selection={(
            <>
              <ToolButton icon={<ArrowIcon />} label="Select" text="Select" on={tool === 'select'}
                title="Drag the map; click a character's token for its sheet; right-click a token (two fingers on touch) for its menu (focus, grab attention, hide)" onClick={() => { if (plan) stopPlan(); setTool('select'); setTokenMenu(null) }} />
              <ToolButton icon={<MoveIcon />} label="Move" text="Move" on={tool === 'move'}
                title="Drag tokens (or the map); click a token to move it to another layer" onClick={() => { if (plan) stopPlan(); setTool('move'); setTokenMenu(null) }} />
              <ToolButton icon={<HighlightIcon />} label="Highlight" text="Highlight" on={tool === 'highlight'}
                title="Light up tiles or a region; everything else darkens" onClick={() => { if (plan) stopPlan(); setTool('highlight'); setTokenMenu(null) }} />
              <ToolButton icon={<RouteIcon />} label="Plan" text="Plan" on={tool === 'plan'}
                title="Plan a move: pick a token, then its route (everyone sees it); Move makes it" onClick={() => { setTool('plan'); startPlan() }} />
              {tool === 'plan' && <><Sep />{planControls}</>}
              {tool === 'highlight' && (
                <>
                  <Sep />
                  <label className="inline-slider">Brush
                    <input type="range" min={1} max={8} value={highlightBrush} onChange={(e) => setHighlightBrush(Number(e.target.value))} aria-label="Highlight brush size" />
                  </label>
                  {(map.regions?.length ?? 0) > 0 && (
                    <select className="small" aria-label="Highlight a region" value=""
                      onChange={(e) => {
                        const region = map.regions.find((r) => r.id === e.target.value)
                        if (region?.tiles.length) void command('highlight', { tiles: region.tiles, on: true })
                      }}>
                      <option value="">Region…</option>
                      {map.regions.filter((r) => r.tiles.length).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  )}
                  {savedHighlight.length > 0 && (
                    <>
                      <button className={`small ${highlightOn ? 'primary' : ''}`} aria-pressed={highlightOn}
                        title={highlightOn ? 'Everyone sees the highlight. Click to hide it (the tiles are kept)' : 'Hidden: only you see these tiles. Click to show them again'}
                        onClick={() => void command('highlight', { on: !highlightOn })}>{highlightOn ? '◉ On' : '○ Off'}</button>
                      <button className="small ghost" onClick={() => void command('highlight', { tiles: null })}>Clear</button>
                    </>
                  )}
                </>
              )}
            </>
          )} />
        </Toolbar>
      )}
      <div ref={body} className={`map-set-body ${canPan ? 'pannable' : ''}`} style={{ height: place.box.h, top: 0 }} data-wheel
        data-interactive={canPan ? true : undefined} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={() => { pan.current = null }}>
        {!map && <div className="panel-empty">{mode === 'build' ? 'Add a location from the side panel.' : ''}</div>}
        {grabbed && (
          <>
            {grabbed.ok && <div key={grabbed.key} className="grab-flash" aria-hidden />}
            {/* Plan 63: over everything (the Set bar too), at the top of the screen */}
            {createPortal(
              <div key={`n${grabbed.key}`} className={`grab-notice ${grabbed.ok ? '' : 'warn'}`} role="status">
                {grabbed.ok && <BullseyeIcon size={16} />}{grabbed.text}
              </div>,
              document.body,
            )}
          </>
        )}
        {shownMap && tactical && (
          <Suspense fallback={<div className="panel-empty">Loading the tactical map…</div>}>
            <TacticalView map={shownMap} fog={fog} dm={admin} width={place.box.w} height={place.box.h}
              look={shownMap.tactical?.style ?? 'board'} aa={Boolean(saga?.saga.me.tactical_aa)} shadows={Boolean(saga?.saga.me.tactical_shadows)}
              onTile={(tile, e) => {
                setLastTile(tile)
                if (pingArmed || (e.altKey && canPing)) sendPing(tile)
                else if (planning && plan?.token) planTo(tile)
              }}
              tokens={memberSaga
                ? (planning ? { onPick: pickForPlan, picked: plan?.token ?? null } : { onPick: (t: MapToken) => { if (t.kind === 'character' && t.ref) setSheetOf(t.ref) } })
                : planning && admin ? { onPick: pickForPlan, picked: plan?.token ?? null }
                : playing && selecting && tool === 'select' ? { onPick: clickToken, onMenu: pickToken, picked: tokenMenu?.token.id ?? null }
                : playing && selecting && tool === 'move' ? { onMove: moveToken, onDragTile: dragTile, onMenu: pickToken, picked: tokenMenu?.token.id ?? null }
                : {}}
              routes={routes} reach={planning ? reach : []} view={sharedNow} onView={(v) => { cameraView.current = v }}
              iso={iso} camera={cameraMove} glides={glides}
              // Plan 66: the Highlight tool paints in 3D too; Select's double-click on a tile shows what it is
              onPaint={highlighting ? (phase, tile, e) => onHighlight.onTile?.(phase, tile, null, e) : undefined}
              tinted={highlighting ? highlightPreview : []}
              onTileInfo={(memberSaga && !planning) || (playing && selecting && tool === 'select') ? (tile, at) => { setLastTile(tile); setTileInfo({ tile, at }) } : undefined}
              remote={Object.fromEntries(Object.entries(remoteDrags).map(([id, d]) => [id, d.tile]))}
              onCamera={minimap ? setCameraLook : undefined} />
          </Suspense>
        )}
        {shownMap && !tactical && (
          <div ref={zoomEl} className="map-set-zoom" style={{ transform: `translate(${inner.x}px, ${inner.y}px) scale(${inner.k})` }}>
          <div className="map-set-map" style={{ left: place.x, top: place.y, width: shownMap.size[0] * place.s, height: shownMap.size[1] * place.s }}>
            <MapView
              map={shownMap}
              fog={fog}
              fitted
              zoom={scale * inner.k}
              lineZoom={inner.k}
              // Plan 66: in Play the DM sees the players' fog (what they show), and with the Fog tool its edit view
              display={painting ? 'edit' : mode === 'build' ? 'flat' : content.fog.display}
              fogLook={content.fog}
              showGrid={content.show_grid}
              gridOnlySeen={mode !== 'build' && !painting}
              seeThrough={admin && mode === 'build' ? 0.45 : 0}
              onLinkClick={(admin && mode !== 'build') || (!admin && content.interactive) ? clickLink : undefined}
              onDoor={admin && playing && !planning && !painting && !highlighting && !pingArmed
                ? (door) => void run('paint.door.set', { edge: door.edge, open: !door.open }) : undefined}
              onEffect={playing && menuOpen && selecting && tool === 'select' && !pingArmed
                ? (effect) => void run('paint.effect.set', { tile: effect.tile, on: !effect.on }) : undefined}
              onLight={playing && menuOpen && selecting && tool === 'select' && !pingArmed
                ? (light) => void run('paint.light.set', { id: light.id, on: !light.on }) : undefined}
              {...toolProps}
              {...onHighlight}
              {...(pingArmed ? { onTile: (phase: string, tile: Tile) => phase === 'down' && sendPing(tile) } : {})}
              {...(planning && plan?.token ? { onTile: (phase: string, tile: Tile) => phase === 'down' && planTo(tile) } : {})}
              overlay={{
                ...(planning ? { costs: true, walls: true, reach, terrain } : {}),
                routes,
                ...(highlighting ? { preview: { tiles: highlightPreview, tone: 'select' as const } } : {}),
                ...toolProps.overlay,
                tokens: {
                  ...memberTokens,
                  ...(planning && admin ? { onPick: pickForPlan, picked: plan?.token ?? null } : {}),
                  ...(playing && selecting && tool === 'select' ? { onPick: clickToken, onMenu: pickToken, picked: tokenMenu?.token.id }
                    : playing && selecting && tool === 'move' ? { onMove: moveToken, onDragTile: dragTile, onPick: (map?.layers.length ?? 0) > 1 ? pickToken : undefined, onMenu: pickToken, picked: tokenMenu?.token.id }
                    : {}),
                  ...toolProps.overlay?.tokens,
                  remote: remoteDrags,
                  glide: glidePoints,
                },
                pings,
              }}
            >
              <ScaleLegend map={shownMap} />
            </MapView>
          </div>
          </div>
        )}
      </div>
      {shownMap && (
        // The DM's (and the live link's screen): where the DM placed it; players': their bar (plan 59)
        // Where the DM placed it, for everyone (Ping for players and the DM)
        <Toolbar id="zoom">
          {tactical && (
            // Plan 66: the tactical camera: home (the picked token, else the whole map), turn a quarter, isometric
            <>
              <button className="small" aria-label="Zoom out" onClick={() => setCameraMove({ kind: 'out' })}>−</button>
              <button className="small" aria-label="Zoom in" onClick={() => setCameraMove({ kind: 'in' })}>＋</button>
              <button className="small icon-button" aria-label="Home" title="Home: the picked token (or the whole map), from a corner"
                onClick={() => setCameraMove({ kind: 'home', token: plan?.token ?? tokenMenu?.token.id ?? null })}><HomeIcon size={15} /></button>
              {(() => {
                const token = plan?.token ?? tokenMenu?.token.id ?? null
                return (
                  <button className="small icon-button" aria-label="Look closely" disabled={!token && !lastTile}
                    title={token ? 'Look closely at the picked token' : lastTile ? 'Look closely at the tile you clicked' : 'Pick a token (or click a tile) to look closely at it'}
                    onClick={() => setCameraMove({ kind: 'look', token, tile: token ? null : lastTile })}><MagnifierIcon size={15} /></button>
                )
              })()}
              <button className="small icon-button" aria-label="Turn left" title="Turn the board a quarter, counter-clockwise"
                onClick={() => setCameraMove({ kind: 'left' })}><TurnIcon size={15} /></button>
              <button className="small icon-button" aria-label="Turn right" title="Turn the board a quarter, clockwise"
                onClick={() => setCameraMove({ kind: 'right' })}><TurnIcon size={15} right /></button>
              <button className={`small icon-button ${iso ? 'primary' : ''}`} aria-pressed={iso} aria-label="Isometric view"
                title={iso ? 'Isometric (every tile the same size): click for perspective' : 'Perspective: click for an isometric view (every tile the same size)'}
                onClick={() => setIso(!iso)}><IsoIcon size={15} /></button>
            </>
          )}
          {!tactical && (
            <>
              <button className="small" aria-label="Zoom out" disabled={inner.k <= 1} onClick={() => zoomBy(1 / 1.4)}>−</button>
              {inner.k > 1 && <button className="small" onClick={() => moveView(INNER_FIT)} title="The whole map">Fit</button>}
              <button className="small" aria-label="Zoom in" disabled={inner.k >= MAX_INNER} onClick={() => zoomBy(1.4)}>＋</button>
            </>
          )}
          {canPing && (
            <button className={`small ${pingArmed ? 'primary' : ''}`} aria-pressed={pingArmed} onClick={() => setPingArmed(!pingArmed)}
              title={pingArmed ? 'Click a tile to ping it (Esc: cancel)' : 'Ping a tile: everyone sees it in your colour (or Alt+click a tile)'}>
              <PingIcon size={15} /> {pingArmed ? 'Click a tile' : 'Ping'}
            </button>
          )}
          {pingError && <span className="small error-inline">{pingError}</span>}
          <button className={`small icon-button ${autoCam ? 'primary' : ''}`} aria-pressed={autoCam} aria-label="Auto camera"
            title={autoCam ? 'Auto camera: on. The view goes to what happens (drags, planned moves, actions). Click to stop'
              : 'Auto camera: the view goes to what happens: a token dragged, a move planned, an action on a character'}
            onClick={() => setAutoCam(!autoCam)}><AutoCameraIcon size={15} /></button>
          <button className={`small map-minimap-toggle ${minimap ? 'primary' : ''}`} aria-pressed={minimap} aria-label="Minimap"
            title={minimap ? 'Hide the minimap' : 'Show the minimap: the whole map, its creatures, and what you see of it'}
            onClick={() => setMinimap(!minimap)}><MinimapIcon size={15} /></button>
          {minimap && map && (
            // Plan 68: on the tactical map, the board from above and the camera's view; a click pans the camera there
            <Minimap map={tactical && shownMap ? shownMap : map} view={tactical ? null : shownRect()}
              onLook={tactical ? (cx, cy) => setCameraMove({ kind: 'pan', at: [cx, cy] })
                : (cx, cy) => moveView(innerFor({ k: inner.k, cx, cy }, place, map.size))}
              tactical={tactical ? { fog, dm: admin, look: shownMap?.tactical?.style ?? 'board', camera: cameraLook } : null} />
          )}
        </Toolbar>
      )}
      {pings.length > 0 && createPortal(
        <div className="ping-notices" aria-live="polite">
          {pings.map((p) => (
            <button key={p.key} className="ping-notice" style={{ borderColor: p.color }} onClick={() => goToPing(p.tile)} title="Show me where">
              <span className="dice-dot" style={{ background: p.color }} />
              <strong>{p.name}</strong> pinged {map?.location.name ? <>on {map.location.name}</> : 'the map'}
              <span className="muted small">· show me</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
      <div className="portal-guard" onPointerDown={(e) => e.stopPropagation()}>
        {saga && <ResourceView target={viewing} onClose={() => setViewing(null)} />}
        {tileInfo && shownMap && (
          <Popover anchor={{ left: tileInfo.at.x, top: tileInfo.at.y, width: 0, height: 0 }} onClose={() => setTileInfo(null)}>
            <TileInfo map={shownMap} tile={tileInfo.tile} dm={admin} />
          </Popover>
        )}
        {tokenMenu && map && editor && (() => {
          const token = map.tokens?.find((t) => t.id === tokenMenu.token.id) ?? tokenMenu.token
          const close = () => setTokenMenu(null)
          const hidden = tokenHidden(token)
          return (
            <Popover anchor={{ left: tokenMenu.at.x, top: tokenMenu.at.y, width: 0, height: 0 }} onClose={close}>
              <div className="menu">
                <div className="menu-title">{token.name ?? 'Unnamed token'}{hidden && <span className="muted small"> · hidden from players</span>}</div>
                {tool === 'move' ? (
                  <>
                    <span className="menu-note muted small">Drag it to move it on this layer, or move it to:</span>
                    {[...map.layers].reverse().filter((l) => l.id !== map.layer).map((l) => (
                      <button key={l.id} className="menu-item" onClick={() => { void run('tokens.layer', { id: token.id, to: l.id }); close() }}>
                        <span className="menu-icon">⇅</span>{l.name}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    {token.kind === 'character' && token.ref && saga && (
                      <button className="menu-item" onClick={() => { setSheetOf(token.ref!); close() }}>
                        <span className="menu-icon">❏</span>Open sheet
                      </button>
                    )}
                    {token.kind === 'character' && token.ref && saga && admin && (
                      <button className="menu-item" onClick={() => { setConditionsOf({ ref: token.ref!, name: token.name ?? '?', at: tokenMenu.at }); close() }}>
                        <span className="menu-icon">✦</span>Conditions…
                      </button>
                    )}
                    <button className="menu-item" onClick={() => { focusToken(token); close() }}>
                      <span className="menu-icon">⌖</span>Focus on it <span className="muted small">(your view)</span>
                    </button>
                    <button className="menu-item" disabled={hidden}
                      title={hidden ? 'Show it to players first' : 'Every view of this map zooms to it'}
                      onClick={() => { grabToken(token); close() }}>
                      <span className="menu-icon">◎</span>Grab attention
                    </button>
                    <button className="menu-item" onClick={() => { setTokenHidden(token, !hidden); close() }}>
                      <span className="menu-icon">{hidden ? '👁' : '⦸'}</span>{hidden ? 'Show to players' : 'Hide from players'}
                    </button>
                    {/* Plan 62: how far above its ground it is, and whether others move through it freely */}
                    <div className="menu-sep" />
                    <label className="menu-field">
                      <span className="menu-icon">⇡</span>Elevation
                      <EchoSelect className="small" aria-label="Elevation above its ground" value={token.elevation ?? 0}
                        onChange={(picked) => void run('tokens.save', { token: { id: token.id, elevation: Number(picked) } })}>
                        {elevationSteps(rules.vertical.step, token.elevation ?? 0).map((v) => <option key={v} value={v}>{v ? `${v} ${unit}` : 'On the ground'}</option>)}
                      </EchoSelect>
                    </label>
                    <button className="menu-item" role="menuitemcheckbox" aria-checked={Boolean(token.unblocking)}
                      title="Others move through it freely (it never blocks a move)"
                      onClick={() => void run('tokens.save', { token: { id: token.id, unblocking: !token.unblocking } })}>
                      <span className="menu-icon">{token.unblocking ? '✓' : ''}</span>Unblocking <span className="muted small">(others pass through)</span>
                    </button>
                  </>
                )}
              </div>
            </Popover>
          )
        })()}
        {conditionsOf && saga && (
          <Popover anchor={{ left: conditionsOf.at.x, top: conditionsOf.at.y, width: 0, height: 0 }} onClose={() => setConditionsOf(null)} className="cond-pop">
            <ConditionsGrid targets={[['character', conditionsOf.ref]]} name={conditionsOf.name} onDone={() => setConditionsOf(null)} />
          </Popover>
        )}
        {saga && sheetOf !== null && (
          <CharacterSheetModal sagaId={saga.sagaId} resourceId={sheetOf} setId={set.id} actorId={null} refreshKey={JSON.stringify(map?.tokens ?? [])}
            initialMode="informative" editable={!paused} onClose={() => setSheetOf(null)} />
        )}
        {editor && map && (
          <Modal open={editing} wide title={`${map.location.name ?? 'Map'}: map editor`} onClose={() => setEditing(false)} className="map-editor-modal"
            actions={<FullscreenButton />}>
            {editing && <MapEditor sagaId={editor.sagaId} locationId={map.location.id} layer={map.layer}
              onOpenLink={(link) => setViewing({ id: link.resource_id, kind: link.kind, setId: set.id })} />}
          </Modal>
        )}
      </div>
    </div>
  )
}
