/**
 * The map painter's tools on the map tools bar (plans 47, 48; the map editor only), one per layer, bottom to top:
 * - Terrain (grounds, water) and Scenery (forests, mountains, settlements): category ▾, type ▾ | brush size, brush
 *   shape ▾ (Scenery: density ▾, plan 56: how many of its sprites a tile, 1% to 100% of its category's most, the same
 *   scale for every type of a category; its hint: about how many a tile, the type's named densities: Village, Town,
 *   City; a type starts at its own) | Paint, Erase, Pick | the type's three colours, ↺ (the type's own). Drag on the
 *   map: the stroke shows at once and is saved when released.
 * - Boundaries (walls, fences, cliffs, hedges; plan 50): on the edges between tiles. category ▾, type ▾ | Paint, Erase,
 *   Pick, Turn (cliffs: the high ground on the other side) | colours, ↺. A stroke takes the edges it passes over: across
 *   the line between two tiles, that edge; along the grid's lines, a continuous wall. The edge under the pointer shows.
 *   (Roads open gates in them, rivers fall over them.)
 * - Effects (fireflies, mist, smoke, embers, leaves, bubbles...): a brush like Scenery's.
 * - Routes (roads and rivers): category ▾, type ▾ | Paint, Erase, Pick | Width ▾ (plan 56: 5% to 100%, 100% four times
 *   the type's own, 25% its own; routes of two widths meet smoothly; a route drawn into another leaves it as it is) |
 *   Flow ▾ (rivers) | colours,
 *   ↺. The link between
 *   two centres under the pointer shows: a click adds it (or, erasing, parts it); a drag goes on from tile to tile,
 *   each step joining (or parting) two tiles; a click on a tile's centre while erasing clears it. A river's flow
 *   (plan 52): Surrounding (as the rivers it joins; direction A when it joins none), Direction A (toward the south or
 *   east), Direction B (toward the north or west); painting over one sets its flow again.
 * - Features (plan 78: a paint tool, no list): category ▾, type ▾ | Size ▾, Rotation ▾, Offset X ▾ and Offset Y ▾
 *   (ranges: each one placed takes values at random within them; an offset is from the snapped spot, ±100% a tile's
 *   half: its edges), Mirror, Look (Random or one of the type's) | Snap ▾ (tiles' centres; also edges and corners;
 *   free) | Paint, Erase, Pick, Select | colours, ↺.
 *   Paint: the next one's outline follows the pointer (its size, rotation and look already rolled); a click places
 *   one, a drag a row (one a snapped spot, a width apart). Erase: a click or drag over features. Pick: a feature's
 *   type, colours, size, rotation, mirror and look. Select: a click picks the feature in front under the pointer; its
 *   box has corner handles (size) and a knob (rotation, by 15°; Shift: free); a drag moves it. The row then shows it:
 *   its size, rotation, mirror, look, eye, delete, colours. Keys: [ ] size, R a quarter rotation (Shift+R back),
 *   M mirror, L next look, Delete. Hidden features are outlined.
 * Every tool's row starts with Theme ▾ (plan 72: Fantasy, Modern, Future): the map's (its painting settings), shared by
 * every tool; categories and types are the theme's (a type may be in several). Pick on a type of another theme switches
 * to a theme that has it. Themes only filter what's offered: what's painted never changes.
 * Pick (the eyedropper) takes a tile's type and colours (and density, width), then Paint again. What can be painted (types, colours' roles
 * and defaults) comes from the map's style (painter/pack.ts).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { LocationMap, MapGrid, PaintFeature, PaintKind, PaintLayer, PaintPack, PaintType } from '../../api/types'
import { brushTiles, edgeEnds, edgeNear, edgesAlong, inGrid, linkNear, tileAt, tileCenter, type Edge, type Point, type Tile } from '../geometry'
import type { MapViewProps } from '../MapView'
import type { MapCommand } from '../useLocationMap'
import { StageEyeIcon } from '../../stage/SetIcons'
import { ArrowIcon, BinIcon, BrushIcon, EraserIcon, LooksIcon, MirrorIcon, PipetteIcon, ReverseIcon } from '../toolbar/icons'
import { ColorTool, MenuTool, RangeTool, Sep, SliderTool, ToolButton, TrayTool } from '../toolbar/widgets'
import { boundaryAt, edgeSlot, emptyPaint, rleDecode, stepsBetween, withConnections, withEdges, withTiles, withTurned, type PaintEntry, type RiverFlow } from './data'
import { angleTo, boxCorners, boxPoint, clampSize, featureAt, featureBox, handleAt, handleSize, inBox, knobPoint, snapAngle, snapPoint,
  type FeatureBox, type FeatureSnap } from './features'
import BrushPicker from './BrushPicker'
import { typeOf } from './pack'
import { onPaintersBuilding, paintersBuilding } from './renderer'
import { featurePoint, mostPerTile, ownPerTile, sided } from './sprites'

type Colors = [string, string, string]

/** The map's theme (plan 72): its painting settings' (the first theme when none), set for every tool at once. */
function useTheme(map: LocationMap | null, run: MapCommand, setMap: (m: LocationMap) => void, pack: PaintPack | null) {
  const themes = pack?.themes ?? []
  const saved = map?.painter?.theme
  const theme = themes.some((t) => t.key === saved) ? saved! : themes[0]?.key ?? 'fantasy'
  const setTheme = (key: string) => {
    if (!map || key === theme) return
    setMap({ ...map, painter: { ...(map.painter ?? { style: 'storybook', kind: 'world', animated: false }), theme: key } })
    void run('painter.set', { changes: { theme: key } })
  }
  return { theme, themes, setTheme }
}

/** Does a type belong to a theme (plan 72; none listed: every theme)? */
export const inTheme = (type: PaintType, theme: string) => !type.themes || type.themes.includes(theme)

/** Picking a type: the theme (the map's), its category, the type in it, its colours (reset to the type's own when it
 *  changes). */
function useTypePick(pack: PaintPack | null, kinds: PaintKind[], layer: PaintLayer, mapKind: 'world' | 'local',
  { theme, themes, setTheme }: ReturnType<typeof useTheme>) {
  const all = pack?.types.filter((t) => kinds.includes(t.kind)) ?? []
  const [category, setCategory] = useState<string | null>(null)
  const [typeKey, setTypeKey] = useState<string | null>(null)
  const [pickedKind, setPickedKind] = useState<'world' | 'local' | null>(null)
  const [colors, setColors] = useState<Colors | null>(null)
  const fits = (type: PaintType) => !type.map_kinds || type.map_kinds.includes(mapKind)
  const types = all.filter((t) => t.picker !== false && inTheme(t, theme) && (fits(t) || (pickedKind === mapKind && t.key === typeKey)))
  const categories = (pack?.categories ?? []).filter((c) => c.layer === layer && types.some((t) => t.category === c.key))
  const cat = categories.some((c) => c.key === category) ? category! : categories[0]?.key ?? ''
  const inCat = types.filter((t) => t.category === cat)
  const saved = pickedKind === mapKind ? all.find((t) => t.picker === false && t.key === typeKey && inTheme(t, theme)) : null
  const type = saved ?? inCat.find((t) => t.key === typeKey) ?? inCat[0] ?? null
  const custom = type?.key === typeKey ? colors : null
  const shown: Colors = custom ?? (type?.colors ?? ['#888888', '#444444', '#cccccc'])
  /** The eyedropper: this type in these colours (the type's own: no change of colours kept); a type of another theme
   *  switches to the first theme that has it. */
  const take = (key: string, taken: string[]) => {
    const t = all.find((x) => x.key === key)
    if (!t) return false
    if (!inTheme(t, theme)) setTheme(themes.find((th) => inTheme(t, th.key))?.key ?? theme)
    setCategory(t.category)
    setTypeKey(key)
    setPickedKind(fits(t) && t.picker !== false ? null : mapKind)
    const own = t.colors.every((c, i) => c.toLowerCase() === (taken[i] ?? '').toLowerCase())
    setColors(own ? null : ([...taken] as Colors))
    return true
  }
  // the brush picker (plan 79): the theme and category on top, the brushes' pictures below
  const pickFrom = (t: PaintType) => { setCategory(t.category); setTypeKey(t.key); setPickedKind(null); setColors(null) }
  const head = pack ? (
    <BrushPicker pack={pack} kind={mapKind} themes={themes} theme={theme} setTheme={setTheme} categories={categories}
      category={cat} types={types} current={type} onPick={pickFrom} />
  ) : <span className="map-tool-hint">Loading…</span>
  const colorTools = type && (
    <>
      {type.roles.map((role, i) => (
        <ColorTool key={`${type.key}-${i}`} label={role} value={shown[i]} onChange={(c) => {
          const next = [...shown] as Colors
          next[i] = c
          setTypeKey(type.key)
          setColors(next)
        }} />
      ))}
      <ToolButton icon={<ReverseIcon />} label="The type's own colours" title={custom ? "Back to the type's own colours" : "These are the type's own colours"}
        disabled={!custom} onClick={() => setColors(null)} />
    </>
  )
  const entry: PaintEntry | null = type ? { type: type.key, colors: shown } : null
  return { type, colors: shown, entry, head, colorTools, take }
}

type Mode = 'paint' | 'erase' | 'pick'

/** Paint, Erase, Pick (the eyedropper: a click on a tile takes its type and colours, then Paint again). */
function ModeTools({ mode, setMode, paintTitle, eraseTitle, pickTitle = 'Pick: click a tile to paint with what is there' }: {
  mode: string; setMode: (m: Mode) => void; paintTitle?: string; eraseTitle?: string; pickTitle?: string }) {
  return (
    <>
      <ToolButton icon={<BrushIcon />} label="Paint" text="Paint" title={paintTitle} on={mode === 'paint'} onClick={() => setMode('paint')} />
      <ToolButton icon={<EraserIcon />} label="Erase" text="Erase" title={eraseTitle} on={mode === 'erase'} onClick={() => setMode('erase')} />
      <ToolButton icon={<PipetteIcon />} label="Pick" text="Pick" title={pickTitle} on={mode === 'pick'}
        onClick={() => setMode(mode === 'pick' ? 'paint' : 'pick')} />
    </>
  )
}

type EntryChannel = 'tiles' | 'scenery' | 'effects' | 'road_kinds' | 'river_kinds'

/** A tile's palette entry in a channel (null: nothing there). */
function entryAt(map: LocationMap, channel: EntryChannel, tile: Tile) {
  const paint = map.paint
  if (!paint) return null
  const { cols, rows } = map.grid
  const index = rleDecode(paint[channel] ?? '', cols * rows)[tile[1] * cols + tile[0]]
  return index ? paint.palette[index - 1] ?? null : null
}

const noGrid = (map: LocationMap | null) => !map || map.grid.type === 'none'

/** While the painter's shaders build (seconds, the first time on Windows): strokes are kept and show when it's ready. */
function PainterBuilding() {
  const building = useSyncExternalStore(onPaintersBuilding, paintersBuilding)
  return building ? <span className="map-tool-hint" role="status">Getting the painter ready…</span> : null
}

/** The tiles a brush covers: round (by distance) or square. */
function brushOf(grid: MapGrid, center: Tile, size: number, shape: 'round' | 'square'): Tile[] {
  if (shape === 'round') return brushTiles(grid, center, size)
  const out: Tile[] = []
  for (let r = center[1] - size + 1; r <= center[1] + size - 1; r += 1) {
    for (let c = center[0] - size + 1; c <= center[0] + size - 1; c += 1) if (inGrid(grid, [c, r])) out.push([c, r])
  }
  return out
}

interface ToolProps { map: LocationMap | null; run: MapCommand; setMap: (m: LocationMap) => void; active: boolean; pack: PaintPack | null }

/** A painter tool's type picker with the map's theme. */
const usePick = ({ map, run, setMap, pack }: ToolProps, kinds: PaintKind[], layer: PaintLayer) =>
  useTypePick(pack, kinds, layer, map?.painter?.kind ?? 'world', useTheme(map, run, setMap, pack))

/** The Density tray's hint (plan 56): the type's name for that density (`n` sprites a tile), about how many a tile. */
export function densityHint(type: PaintType | null, n: number): string {
  if (!type) return ''
  const named = (type.art.densities ?? []).filter(([from]) => from <= n + 1e-6).pop()?.[1]
  const many = n >= 1.5 ? `about ${Math.round(n)} a tile` : n >= 0.75 ? 'about one a tile' : n > 0 ? `about one every ${Math.round(1 / n)} tiles` : 'none'
  return named ? `${named} · ${many}` : many
}

// -- Terrain, Scenery and Effects: brushes ---------------------------------------------------------------------------

const BRUSHES = {
  terrain: { channel: 'tiles', kind: 'terrain', command: 'paint.tiles' },
  scenery: { channel: 'scenery', kind: 'scenery', command: 'paint.scenery' },
  effects: { channel: 'effects', kind: 'effect', command: 'paint.effects' },
} as const

function useBrushTool(props: ToolProps & { layer: keyof typeof BRUSHES }) {
  const { map, run, setMap, active, pack, layer } = props
  const { channel, kind, command } = BRUSHES[layer]
  const pick = usePick(props, [kind], layer)
  const [size, setSize] = useState(2)
  // Scenery's density (plan 56): sprites a tile, chosen for a type (another type starts at its own)
  const [chosen, setChosen] = useState<{ type: string; perTile: number } | null>(null)
  const dense = layer === 'scenery'
  const hex = map?.grid.type === 'hex'
  const most = pick.type ? mostPerTile(pack, pick.type) : 100
  const perTile = chosen && chosen.type === pick.type?.key ? chosen.perTile : null
  const shownPerTile = perTile ?? (pick.type ? Math.min(most, Math.max(most / 100, ownPerTile(pick.type, hex))) : most / 4)
  const entry: PaintEntry | null = pick.entry && (dense && perTile !== null ? { ...pick.entry, per_tile: perTile } : pick.entry)
  const [shape, setShape] = useState<'round' | 'square'>('round')
  const [mode, setMode] = useState<Mode>('paint')
  const erase = mode === 'erase'
  const [hover, setHover] = useState<Tile[]>([])
  const stroke = useRef<{ base: LocationMap; tiles: Map<string, Tile> } | null>(null)

  const onTile: MapViewProps['onTile'] = (phase, tile, _point, event) => {
    if (!map || noGrid(map) || !entry) return
    if (mode === 'pick') {
      if (phase === 'move' && !event.buttons) setHover(inGrid(map.grid, tile) ? [tile] : [])
      if (phase !== 'down' || !inGrid(map.grid, tile)) return
      const found = entryAt(map, channel, tile)
      if (found && pick.take(found.type, found.colors)) {
        setMode('paint')
        if (dense) setChosen(found.per_tile !== undefined ? { type: found.type, perTile: found.per_tile } : null)
      }
      return
    }
    const tiles = inGrid(map.grid, tile) ? brushOf(map.grid, tile, size, shape) : []
    if (phase === 'move' && !event.buttons) { setHover(tiles); return }
    if (phase === 'down') stroke.current = { base: map, tiles: new Map() }
    const s = stroke.current
    if (!s) return
    if (phase !== 'up') {
      let grew = false
      for (const t of tiles) if (!s.tiles.has(`${t[0]},${t[1]}`)) { s.tiles.set(`${t[0]},${t[1]}`, t); grew = true }
      if (grew) setMap({ ...s.base, paint: withTiles(s.base.paint ?? emptyPaint(), s.base.grid, erase ? null : entry, [...s.tiles.values()], channel) })
      return
    }
    stroke.current = null
    const painted = [...s.tiles.values()]
    if (painted.length) {
      void run(command, { type: erase ? null : entry.type, colors: pick.colors, tiles: painted, ...(!erase && entry.per_tile !== undefined ? { per_tile: entry.per_tile } : {}) })
    }
  }

  const row = noGrid(map) ? <span className="map-tool-hint">Painting is on tiles: pick a grid first (Grid tab)</span> : (
    <>
      <PainterBuilding />
      {pick.head}
      <Sep />
      <TrayTool label="Brush size" button={<><span className="map-tool-label">Size</span><span className="map-tool-text">{size}</span><span className="caret">▾</span></>}>
        {() => (
          <label className="slider tray-slider">
            <span className="slider-head">Brush size <span className="muted">{size} ([ ])</span></span>
            <input type="range" min={1} max={8} value={size} autoFocus aria-label="Brush size" onChange={(e) => setSize(Number(e.target.value))} />
          </label>
        )}
      </TrayTool>
      <MenuTool label="Shape" value={shape} options={[['round', 'Round'], ['square', 'Square']] as const} onChange={setShape} />
      {dense && pick.type && (
        <SliderTool label="Density" value={Math.max(1, Math.round((shownPerTile / most) * 100))} min={1} max={100}
          onSave={(v) => setChosen({ type: pick.type!.key, perTile: Math.round((v * most) / 10) / 10 })}
          hint={(v) => densityHint(pick.type, (v * most) / 100)}
          title={`How many of its pictures stand on each tile: 100% is ${most} a tile for every type of this category`} />
      )}
      <Sep />
      <ModeTools mode={mode} setMode={setMode} />
      <Sep />
      {pick.colorTools}
    </>
  )

  // [ and ] change the brush's size
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return
      if (e.key === '[') setSize((v) => Math.max(1, v - 1))
      else if (e.key === ']') setSize((v) => Math.min(8, v + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  const mapProps: Partial<MapViewProps> = active && map && !noGrid(map) ? {
    onTile, overlay: { preview: { tiles: hover, tone: erase ? 'unknown' : 'select' } },
  } : {}
  return { row, mapProps, armed: active, escape: () => false }
}

export const useTerrainTool = (props: ToolProps) => useBrushTool({ ...props, layer: 'terrain' })
export const useSceneryTool = (props: ToolProps) => useBrushTool({ ...props, layer: 'scenery' })
/** Environmental effects (fireflies, mist, embers, leaves...): painted on tiles like scenery. */
export const useEffectsTool = (props: ToolProps) => useBrushTool({ ...props, layer: 'effects' })

// -- Boundaries: on the edges between tiles ---------------------------------------------------------------------------

type EdgeMode = Mode | 'turn'

/** Boundaries (walls, cliffs, hedges; plan 50): a stroke takes the edges it passes over (across the line between two
 *  tiles, or along the grid's lines); Turn puts cliffs' high ground on their other side. */
export function useBoundariesTool(props: ToolProps) {
  const { map, run, setMap, active } = props
  const pick = usePick(props, ['boundary'], 'boundaries')
  const [chosen, setMode] = useState<EdgeMode>('paint')
  const turns = sided(pick.type?.art.look)
  const mode: EdgeMode = chosen === 'turn' && !turns ? 'paint' : chosen // (Turn is cliffs' and slopes')
  const [hover, setHover] = useState<Edge | null>(null)
  const stroke = useRef<{ base: LocationMap; edges: Map<string, Edge>; last: Point } | null>(null)

  const onTile: MapViewProps['onTile'] = (phase, _tile, point, event) => {
    if (!map || noGrid(map) || !pick.entry) return
    const grid = map.grid
    const near = edgeNear(grid, point)
    const at = near && edgeSlot(grid, near) ? near : null
    if (phase === 'move' && !event.buttons) { setHover(at); return }
    if (mode === 'pick') {
      if (phase !== 'down' || !at || !map.paint) return
      const found = boundaryAt(map.paint, grid, at)
      if (found && pick.take(found.type, found.colors)) setMode('paint')
      return
    }
    if (phase === 'down') stroke.current = { base: map, edges: new Map(), last: point }
    const s = stroke.current
    if (!s) return
    if (phase !== 'up') {
      let grew = false
      for (const e of edgesAlong(grid, s.last, point)) {
        const slot = edgeSlot(grid, e)
        if (slot && !s.edges.has(`${slot[0]}:${slot[1]}`)) { s.edges.set(`${slot[0]}:${slot[1]}`, e); grew = true }
      }
      s.last = point
      setHover(at)
      if (grew) {
        const base = s.base.paint ?? emptyPaint()
        const edges = [...s.edges.values()]
        setMap({ ...s.base, paint: mode === 'turn' ? withTurned(base, grid, edges) : withEdges(base, grid, mode === 'erase' ? null : pick.entry, edges) })
      }
      return
    }
    stroke.current = null
    const edges = [...s.edges.values()]
    if (!edges.length) return
    if (mode === 'turn') void run('paint.boundaries.turn', { edges })
    else void run('paint.boundaries', { type: mode === 'erase' ? null : pick.entry.type, colors: pick.colors, edges })
  }

  const row = noGrid(map) ? <span className="map-tool-hint">Boundaries stand between tiles: pick a grid first (Grid tab)</span> : (
    <>
      <PainterBuilding />
      {pick.head}
      <Sep />
      <ModeTools mode={mode} setMode={setMode} paintTitle="Drag across the line between two tiles, or along the grid's lines for a long wall"
        eraseTitle="Drag over boundaries to take them away" pickTitle="Pick: click a boundary to paint with it" />
      {turns && (
        <ToolButton icon={<ReverseIcon />} label="Turn" text="Turn" title="Turn: drag over cliffs and slopes to put their high ground on the other side"
          on={mode === 'turn'} onClick={() => setMode(mode === 'turn' ? 'paint' : 'turn')} />
      )}
      <Sep />
      {pick.colorTools}
    </>
  )

  const ends = hover && map ? edgeEnds(map.grid, hover[0], hover[1], hover[2]) : null
  const mapProps: Partial<MapViewProps> = active && map && !noGrid(map) ? {
    onTile, overlay: { preview: { tiles: [], edges: ends ? [ends] : [], tone: mode === 'erase' ? 'unknown' : 'select' } },
  } : {}
  return { row, mapProps, armed: active, escape: () => false }
}

// -- Routes: roads and rivers -----------------------------------------------------------------------------------------

export function useRoutesTool(props: ToolProps) {
  const { map, run, setMap, active } = props
  const pick = usePick(props, ['road', 'river'], 'routes')
  const [mode, setMode] = useState<Mode>('paint')
  const erase = mode === 'erase'
  const [hover, setHover] = useState<{ tiles: Tile[]; link: [Point, Point] | null }>({ tiles: [], link: null })
  const [flow, setFlow] = useState<RiverFlow>('join')
  const [width, setWidth] = useState(1) // plan 56: times the type's own (the tray shows it as 25%; 100% is 4 times)
  const stroke = useRef<{ base: LocationMap; steps: Tile[] } | null>(null)
  const channel: 'road' | 'river' = pick.type?.kind === 'river' ? 'river' : 'road'
  const entry: PaintEntry | null = pick.entry && { ...pick.entry, width }

  const onTile: MapViewProps['onTile'] = (phase, tile, point, event) => {
    if (!map || noGrid(map) || !entry) return
    // under the pointer: the link between two tiles' centres, or (near a centre) the tile
    const link = linkNear(map.grid, point)
    setHover(link ? { tiles: [], link: [tileCenter(map.grid, ...link[0]), tileCenter(map.grid, ...link[1])] }
      : { tiles: inGrid(map.grid, tile) ? [tile] : [], link: null })
    if (phase === 'move' && !event.buttons) return
    if (mode === 'pick') {
      if (phase !== 'down' || !inGrid(map.grid, tile)) return
      // the tile's road or river (the kind being painted first)
      const road = entryAt(map, 'road_kinds', tile), river = entryAt(map, 'river_kinds', tile)
      const found = channel === 'river' ? river ?? road : road ?? river
      if (found && pick.take(found.type, found.colors)) { setMode('paint'); setWidth(found.width ?? 1) }
      return
    }
    if (phase === 'down') {
      // on a link: that link (a click is enough); near a tile's centre: a stroke from it
      const steps: Tile[] = link ? [link[0], link[1]] : inGrid(map.grid, tile) ? [tile] : []
      if (!steps.length) return
      stroke.current = { base: map, steps }
      if (erase || steps.length > 1) setMap({ ...map, paint: withConnections(map.paint ?? emptyPaint(), map.grid, channel, erase ? null : entry, steps, erase, flow) })
      return
    }
    const s = stroke.current
    if (!s) return
    const last = s.steps[s.steps.length - 1]
    if (phase === 'move' && inGrid(map.grid, tile) && (tile[0] !== last[0] || tile[1] !== last[1])) {
      s.steps.push(...stepsBetween(map.grid, last, tile, (t) => tileCenter(map.grid, t[0], t[1])).filter((t) => inGrid(map.grid, t)))
      setMap({ ...s.base, paint: withConnections(s.base.paint ?? emptyPaint(), s.base.grid, channel, entry, s.steps, erase, flow) })
      return
    }
    if (phase === 'up') {
      stroke.current = null
      if (s.steps.length > 1 || erase) {
        void run('paint.connect', { channel, type: erase ? null : entry.type, colors: pick.colors, tiles: s.steps, erase,
          ...(channel === 'river' ? { flow } : {}), ...(erase ? {} : { width }) })
      }
    }
  }

  const row = noGrid(map) ? <span className="map-tool-hint">Routes join tiles: pick a grid first (Grid tab)</span> : (
    <>
      <PainterBuilding />
      {pick.head}
      <Sep />
      <ModeTools mode={mode} setMode={setMode} paintTitle="Click the line between two tiles, or drag from tile to tile"
        eraseTitle="Click a link or drag along it to part tiles; click a tile's centre to clear it" />
      <SliderTool label="Width" value={Math.round(width * 25)} min={5} max={100} onSave={(v) => setWidth(v / 25)}
        hint="25% is the type's own. Routes of two widths meet smoothly." />
      {channel === 'river' && (
        <MenuTool label="Flow" value={flow} onChange={setFlow}
          options={[['join', 'Surrounding'], ['a', 'Direction A (south, east)'], ['b', 'Direction B (north, west)']] as const} />
      )}
      <Sep />
      {pick.colorTools}
    </>
  )

  const mapProps: Partial<MapViewProps> = active && map && !noGrid(map) ? {
    onTile, overlay: { preview: { tiles: hover.tiles, edges: hover.link ? [hover.link] : [], tone: erase ? 'unknown' : 'select' } },
  } : {}
  return { row, mapProps, armed: active, escape: () => false }
}

// -- Features (plan 78) ----------------------------------------------------------------------------------------------

type FeatureMode = Mode | 'select'
type FeatureDrag =
  | { kind: 'paint'; base: LocationMap; placed: PaintFeature[] }
  | { kind: 'erase'; base: LocationMap; gone: Set<string> }
  | { kind: 'move' | 'turn' | 'size'; base: LocationMap; id: string; start: Point; from: PaintFeature; box: FeatureBox; changes: Partial<PaintFeature> }

const SNAPS = [['tiles', 'Tiles'], ['edges', 'Tiles, edges, corners'], ['free', 'Free']] as const
const withFeatures = (map: LocationMap, features: PaintFeature[]): LocationMap => ({ ...map, paint: { ...(map.paint ?? emptyPaint()), features } })
const nextLook = (look: number | null, count: number) => (look === null ? 0 : look + 1 >= count ? null : look + 1)
type Range = [number, number]
/** A value at random within a range. */
const between = ([lo, hi]: Range) => lo + Math.random() * (hi - lo)
/** A rotation range (degrees, -180 to 180) turned by `by` degrees, kept within -180 to 180. */
export function turnRange([lo, hi]: Range, by: number): Range {
  if (hi - lo >= 360) return [lo, hi]
  let a = lo + by, b = hi + by
  if (b > 180) { a -= 360; b -= 360 }
  if (a < -180) { a += 360; b += 360 }
  return [Math.max(-180, a), Math.min(180, b)]
}
/** A feature's rotation (0 to 360) as the rotation range's (-180 to 180). */
const signed = (angle: number) => (angle > 180 ? angle - 360 : angle)
/** Half a tile across and down, in tile sizes: an offset of ±100% (a hex: its sides across, its corners down). */
export const halfTile = (grid: MapGrid): [number, number] => [0.5, grid.type === 'hex' ? 1 / Math.sqrt(3) : 0.5]
const round3 = (v: number) => Math.round(v * 1000) / 1000
/** A feature's offset as percentages of half a tile (the Offset tools). */
const offsetPct = (grid: MapGrid, offset: [number, number] | undefined): [number, number] =>
  [0, 1].map((i) => Math.round(((offset?.[i] ?? 0) / halfTile(grid)[i]) * 100)) as [number, number]
/** A snapped spot moved by an offset (fractions of half a tile, ±1 its edges): it stays on its tile while within it,
 *  else it goes to the tile it lands on (off the grid: kept on its own tile's edge). */
export function offsetSpot(grid: MapGrid, spot: { tile: Tile; offset: [number, number] }, [ox, oy]: [number, number]) {
  if (!ox && !oy) return spot
  const [hx, hy] = halfTile(grid)
  const dx = spot.offset[0] + ox * hx, dy = spot.offset[1] + oy * hy
  if (Math.abs(dx) <= hx + 1e-9 && Math.abs(dy) <= hy + 1e-9) return { tile: spot.tile, offset: [round3(dx), round3(dy)] as [number, number] }
  const [cx, cy] = tileCenter(grid, spot.tile[0], spot.tile[1])
  const [x, y] = [cx + dx * grid.size, cy + dy * grid.size]
  const tile = tileAt(grid, x, y)
  if (!inGrid(grid, tile)) {
    return { tile: spot.tile, offset: [round3(Math.max(-hx, Math.min(hx, dx))), round3(Math.max(-hy, Math.min(hy, dy)))] as [number, number] }
  }
  const [tx, ty] = tileCenter(grid, tile[0], tile[1])
  return { tile, offset: [round3((x - tx) / grid.size), round3((y - ty) / grid.size)] as [number, number] }
}
/** Features just painted, until the server gives them their ids. */
let placedCount = 0

export function useFeaturesTool(props: ToolProps) {
  const { map, run, setMap, active, pack } = props
  const pick = usePick(props, ['feature'], 'features')
  const [mode, setModeState] = useState<FeatureMode>('paint')
  const [snap, setSnap] = useState<FeatureSnap>('tiles')
  // the next ones painted: their size range and look (Random: null) for its type; their rotation range and mirror
  const [chosen, setChosen] = useState<{ type: string; sizes: Range | null; look: number | null }>({ type: '', sizes: null, look: null })
  const [rotation, setRotation] = useState<Range>([0, 0])
  const [offsets, setOffsets] = useState<{ x: Range; y: Range }>({ x: [0, 0], y: [0, 0] }) // % of half a tile
  const [flip, setFlip] = useState(false)
  // the next one's size, rotation, offset and look, rolled within the ranges (its outline shows it); rolled again once
  // placed
  const roll = useRef<{ key: string; size: number; angle: number; offset: [number, number]; variant: number } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [pointer, setPointer] = useState<Point | null>(null)
  const drag = useRef<FeatureDrag | null>(null)

  const grid = map?.grid
  const features = map?.paint?.features ?? []
  const feature = mode === 'select' ? features.find((f) => f.id === selected) ?? null : null
  const type = pick.type
  const mine = Boolean(type) && chosen.type === type!.key
  const sizes: Range = (mine && chosen.sizes) || [type?.size ?? 1, type?.size ?? 1]
  const looks = type?.art.variants?.length ?? 1
  const look = mine ? chosen.look : null
  const choose = (changes: Partial<typeof chosen>) => type && setChosen({ ...(mine ? chosen : { sizes: null, look: null }), type: type.key, ...changes })
  const rolled = () => {
    const key = `${type?.key}|${sizes}|${rotation}|${offsets.x}|${offsets.y}|${look}|${looks}`
    if (roll.current?.key !== key) {
      roll.current = { key, size: clampSize(between(sizes)), angle: ((Math.round(between(rotation)) % 360) + 360) % 360,
        offset: [Math.round(between(offsets.x)) / 100, Math.round(between(offsets.y)) / 100], variant: look ?? Math.floor(Math.random() * looks) }
    }
    return roll.current
  }
  const setMode = (m: FeatureMode) => { setModeState(m); if (m !== 'select') setSelected(null) }

  /** A change to the selected feature: shown at once, then saved (one undo step). */
  const change = (changes: Partial<PaintFeature>, f = feature) => {
    if (!map || !f) return
    setMap(withFeatures(map, features.map((x) => (x.id === f.id ? { ...x, ...changes } : x))))
    void run('paint.features.save', { feature: { id: f.id, ...changes } })
  }
  const remove = (f = feature) => {
    if (!map || !f) return
    setSelected(null)
    setMap(withFeatures(map, features.filter((x) => x.id !== f.id)))
    void run('paint.features.delete', { id: f.id })
  }
  /** The next one painted at a snapped spot: its size, rotation and look as rolled (placing it rolls the next). */
  const brushAt = (snapped: { tile: Tile; offset: [number, number] }): PaintFeature | null => {
    if (!type || !grid) return null
    const { size, angle, offset, variant } = rolled()
    const spot = offsetSpot(grid, snapped, offset)
    return {
      id: `new-${(placedCount += 1)}`, type: type.key, tile: spot.tile, size, colors: pick.colors, variant,
      ...(angle ? { angle } : {}), ...(flip ? { flip: true } : {}), ...(spot.offset[0] || spot.offset[1] ? { offset: spot.offset } : {}),
    }
  }
  const sizeOf = (f: PaintFeature) => featureBox(map!.grid, pack, f)

  const onTile: MapViewProps['onTile'] = (phase, _tile, point, event) => {
    if (!map || !grid || noGrid(map)) return
    setPointer(point)
    const d = drag.current
    if (phase === 'move' && !event.buttons && !d) return
    if (phase === 'down') {
      if (mode === 'pick') {
        const f = featureAt(grid, pack, features, point)
        if (f && pick.take(f.type, f.colors)) {
          setChosen({ type: f.type, sizes: [f.size, f.size], look: f.variant })
          setRotation([signed(f.angle ?? 0), signed(f.angle ?? 0)])
          const [px, py] = offsetPct(grid, f.offset)
          setOffsets({ x: [px, px], y: [py, py] })
          setFlip(Boolean(f.flip))
          setMode('paint')
        }
        return
      }
      if (mode === 'erase') {
        const f = featureAt(grid, pack, features, point)
        drag.current = { kind: 'erase', base: map, gone: new Set(f ? [f.id] : []) }
        if (f) setMap(withFeatures(map, features.filter((x) => x.id !== f.id)))
        return
      }
      if (mode === 'select') {
        // the selected one's handles first; then the feature in front under the pointer (or the selected one's box)
        const box = feature && sizeOf(feature)
        const handle = box ? handleAt(grid, box, point) : null
        const under = handle ? feature : featureAt(grid, pack, features, point) ?? (box && inBox(box, point, grid.size * 0.04) ? feature : null)
        setSelected(under?.id ?? null)
        const underBox = under && (under === feature ? box : sizeOf(under))
        if (under && underBox) drag.current = { kind: handle ?? 'move', base: map, id: under.id, start: point, from: under, box: underBox, changes: {} }
        return
      }
      const spot = snapPoint(grid, point, snap)
      const made = spot && brushAt(spot)
      if (!made) return
      roll.current = null
      drag.current = { kind: 'paint', base: map, placed: [made] }
      setMap(withFeatures(map, [...features, made]))
      return
    }
    if (!d) return
    if (phase === 'move') {
      if (d.kind === 'paint') {
        const spot = snapPoint(grid, point, snap)
        const next = spot && brushAt(spot)
        const box = next && featureBox(grid, pack, next)
        if (!next || !box || d.placed.length >= 100) return
        // a row: one a snapped spot, at least the feature's width from the others
        const gap = Math.max(grid.size * 0.25, (box.x1 - box.x0) * 0.9)
        if (d.placed.some((f) => { const [x, y] = featurePoint(grid, f); return Math.hypot(x - box.x, y - box.y) < gap })) return
        d.placed.push(next)
        roll.current = null
        setMap(withFeatures(d.base, [...(d.base.paint?.features ?? []), ...d.placed]))
      } else if (d.kind === 'erase') {
        const f = featureAt(grid, pack, (d.base.paint?.features ?? []).filter((x) => !d.gone.has(x.id)), point)
        if (!f) return
        d.gone.add(f.id)
        setMap(withFeatures(d.base, (d.base.paint?.features ?? []).filter((x) => !d.gone.has(x.id))))
      } else {
        if (d.kind === 'move') {
          const [sx, sy] = featurePoint(grid, d.from)
          const spot = snapPoint(grid, [sx + point[0] - d.start[0], sy + point[1] - d.start[1]], snap)
          if (!spot) return
          d.changes = { tile: spot.tile, offset: spot.offset }
        } else if (d.kind === 'turn') {
          d.changes = { angle: snapAngle(angleTo(d.box, point), event.shiftKey) }
        } else {
          const from = Math.hypot(d.start[0] - d.box.x, d.start[1] - d.box.y)
          const to = Math.hypot(point[0] - d.box.x, point[1] - d.box.y)
          if (from > 1) d.changes = { size: clampSize((d.from.size * to) / from) }
        }
        setMap(withFeatures(d.base, (d.base.paint?.features ?? []).map((x) => (x.id === d.id ? { ...x, ...d.changes } : x))))
      }
      return
    }
    // up
    drag.current = null
    if (d.kind === 'paint') {
      void run('paint.features.add', { features: d.placed.map(({ id: _id, ...f }) => f) })
    } else if (d.kind === 'erase') {
      if (d.gone.size) void run('paint.features.delete', { ids: [...d.gone] })
    } else if (Object.keys(d.changes).length) {
      void run('paint.features.save', { feature: { id: d.id, ...d.changes } })
    }
  }

  // Keys: [ ] size, R a quarter turn (Shift+R back), M mirror, L the next look, Delete the selected one
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    const f = feature
    if (key === '[' || key === ']') {
      const step = key === '[' ? -0.1 : 0.1
      if (f) change({ size: clampSize(f.size + step) })
      else choose({ sizes: [clampSize(sizes[0] + step), clampSize(sizes[1] + step)] })
    } else if (key === 'r') {
      const by = e.shiftKey ? -90 : 90
      if (f) change({ angle: snapAngle((f.angle ?? 0) + by, true) })
      else setRotation((r) => turnRange(r, by))
    } else if (key === 'm') {
      if (f) change({ flip: !f.flip })
      else setFlip((v) => !v)
    } else if (key === 'l') {
      const count = f ? typeOf(pack, f.type)?.art.variants?.length ?? 1 : looks
      if (count < 2) return
      if (f) change({ variant: (f.variant + 1) % count })
      else choose({ look: nextLook(look, count) })
    } else if ((key === 'delete' || key === 'backspace') && f) {
      remove(f)
    } else return
    e.preventDefault()
  }
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  // -- the row --
  const sizeTool = (value: number, onSave: (v: number) => void) => (
    <SliderTool label="Size" value={Math.round(value * 100)} min={25} max={400} step={5} onSave={(v) => onSave(v / 100)}
      hint="Times its type's height ([ ])" />
  )
  const rotationTool = (value: number, onSave: (v: number) => void) => (
    <SliderTool label="Rotation" unit="°" value={Math.round(value)} min={0} max={355} step={5} onSave={onSave}
      hint="Clockwise (R: a quarter)" />
  )
  const mirrorTool = (on: boolean, onClick: () => void) => (
    <ToolButton icon={<MirrorIcon />} label="Mirror" text="Mirror" title="Mirror it (M)" on={on} onClick={onClick} />
  )
  const lookTool = (text: string, count: number, onClick: () => void) => count > 1 && (
    <ToolButton icon={<LooksIcon />} label="Look" text={text} title="Its type's looks: the next one (L)" onClick={onClick} />
  )
  const snapTool = <MenuTool label="Snap" value={snap} options={SNAPS} onChange={setSnap} />
  const modes = (
    <>
      <ModeTools mode={mode} setMode={setMode} paintTitle="Click to place one, drag to place a row"
        eraseTitle="Click or drag over features to take them away" pickTitle="Pick: click a feature to paint more like it" />
      <ToolButton icon={<ArrowIcon />} label="Select" text="Select" title="Select: click a feature to move, size or rotate it"
        on={mode === 'select'} onClick={() => setMode(mode === 'select' ? 'paint' : 'select')} />
    </>
  )
  const selectedType = feature ? typeOf(pack, feature.type) : null
  const selectedLooks = selectedType?.art.variants?.length ?? 1
  const row = noGrid(map) ? <span className="map-tool-hint">Features stand on tiles: pick a grid first (Grid tab)</span> : mode === 'select' ? (
    <>
      <PainterBuilding />
      {feature ? (
        <span className={`entity-chip ${feature.hidden ? 'hidden-thing' : ''}`} title={feature.hidden ? 'Only you see it' : 'Players see it'}>
          <span className="color-dot" style={{ background: feature.colors[0] }} />
          <span className="entity-label">{selectedType?.name ?? 'Feature'}</span>
          <button type="button" className="entity-chip-x" aria-label="Deselect" title="Deselect (Esc)" onClick={() => setSelected(null)}>✕</button>
        </span>
      ) : <span className="map-tool-hint">Click a feature to select it</span>}
      {feature && (
        <>
          <Sep />
          {sizeTool(feature.size, (v) => change({ size: v }))}
          {rotationTool(feature.angle ?? 0, (v) => change({ angle: v }))}
          {(['X', 'Y'] as const).map((axis, i) => (
            <SliderTool key={axis} label={`Offset ${axis}`} value={offsetPct(grid!, feature.offset)[i]} min={-100} max={100} step={5}
              onSave={(v) => {
                const next = [...(feature.offset ?? [0, 0])] as [number, number]
                next[i] = round3((v / 100) * halfTile(grid!)[i])
                change({ offset: next })
              }}
              hint={i ? 'From its tile’s centre: -100% its top edge, 100% its bottom one' : 'From its tile’s centre: -100% its left edge, 100% its right one'} />
          ))}
          {mirrorTool(Boolean(feature.flip), () => change({ flip: !feature.flip }))}
          {lookTool(`${feature.variant + 1} of ${selectedLooks}`, selectedLooks, () => change({ variant: (feature.variant + 1) % selectedLooks }))}
        </>
      )}
      <Sep />
      {snapTool}
      {feature && (
        <>
          <ToolButton icon={<StageEyeIcon open={!feature.hidden} size={20} />} label={feature.hidden ? 'Show it to players' : 'Hide it from players'}
            title={feature.hidden ? 'Only you see it: show it to players' : 'Players see it: hide it (only you)'} on={Boolean(feature.hidden)}
            onClick={() => change({ hidden: !feature.hidden })} />
          <ToolButton icon={<BinIcon />} label="Delete it" title="Delete it (Delete)" onClick={() => remove()} />
        </>
      )}
      <Sep />
      {modes}
      {feature && (
        <>
          <Sep />
          {(selectedType?.roles ?? ['A', 'B', 'C']).map((role, i) => (
            <ColorTool key={`${feature.id}-${i}`} label={role} value={feature.colors[i]} onChange={(c) => {
              const next = [...feature.colors] as Colors
              next[i] = c
              change({ colors: next })
            }} />
          ))}
          <ToolButton icon={<ReverseIcon />} label="The type's own colours"
            disabled={!selectedType || selectedType.colors.every((c, i) => c.toLowerCase() === feature.colors[i].toLowerCase())}
            onClick={() => selectedType && change({ colors: selectedType.colors })} />
        </>
      )}
    </>
  ) : (
    <>
      <PainterBuilding />
      {pick.head}
      <Sep />
      <RangeTool label="Size" value={[Math.round(sizes[0] * 100), Math.round(sizes[1] * 100)]} min={25} max={400} step={5}
        onSave={([lo, hi]) => choose({ sizes: [lo / 100, hi / 100] })}
        hint="Each one placed: a size at random between these (100%: its type's height; [ ])" />
      <RangeTool label="Rotation" unit="°" value={rotation} min={-180} max={180} step={5} onSave={setRotation}
        hint="Each one placed: a rotation at random between these, clockwise (R: a quarter)" />
      <RangeTool label="Offset X" value={offsets.x} min={-100} max={100} step={5} onSave={(x) => setOffsets({ ...offsets, x })}
        hint="Each one placed: this far from where it snaps, at random between these; ±100% is half a tile (its edges)" />
      <RangeTool label="Offset Y" value={offsets.y} min={-100} max={100} step={5} onSave={(y) => setOffsets({ ...offsets, y })}
        hint="Each one placed: this far from where it snaps, at random between these; ±100% is half a tile (its edges)" />
      {mirrorTool(flip, () => setFlip(!flip))}
      {lookTool(look === null ? 'Random' : `${look + 1} of ${looks}`, looks, () => choose({ look: nextLook(look, looks) }))}
      <Sep />
      {snapTool}
      <Sep />
      {modes}
      <Sep />
      {pick.colorTools}
    </>
  )

  // -- on the map: the next one's outline (Paint), the one under the pointer, the selected one's box and handles,
  // hidden ones dotted --
  let overlay: ReactNode = null
  if (active && map && grid && !noGrid(map)) {
    const outline = (box: FeatureBox | null, className: string, key: string) =>
      box && <polygon key={key} className={className} points={boxCorners(box).map((p) => p.join(',')).join(' ')} />
    const marks: ReactNode[] = features.filter((f) => f.hidden && f.id !== feature?.id).map((f) => outline(sizeOf(f), 'map-feature-hidden', `h-${f.id}`))
    const dragging = drag.current
    if (mode === 'paint' && pointer && !dragging) {
      const spot = snapPoint(grid, pointer, snap)
      const next = spot && brushAt(spot)
      marks.push(outline(next && featureBox(grid, pack, next), 'map-feature-ghost', 'ghost'))
    } else if (mode !== 'paint' && pointer && !dragging) {
      const under = featureAt(grid, pack, features, pointer)
      if (under && under.id !== feature?.id) marks.push(outline(sizeOf(under), `map-feature-hover ${mode === 'erase' ? 'erase' : ''}`, 'hover'))
    }
    const box = feature && sizeOf(feature)
    if (box) {
      const corners = boxCorners(box)
      const top: Point = boxPoint(box, (box.x0 + box.x1) / 2, box.y0)
      const knob = knobPoint(grid, box)
      const r = handleSize(grid)
      marks.push(
        <g key="selected" className="map-feature-selected">
          {outline(box, 'map-feature-box', 'box')}
          <line className="map-feature-stem" x1={top[0]} y1={top[1]} x2={knob[0]} y2={knob[1]} />
          {corners.map(([x, y], i) => <rect key={i} className="map-feature-handle" x={x - r} y={y - r} width={r * 2} height={r * 2} />)}
          <circle className="map-feature-knob" cx={knob[0]} cy={knob[1]} r={r * 1.2} />
        </g>,
      )
    }
    overlay = <g className="map-features-tool">{marks}</g>
  }

  const mapProps: Partial<MapViewProps> = active && map && !noGrid(map) ? { onTile, overlay: { children: overlay } } : {}
  return {
    row, mapProps, armed: active,
    escape: () => { if (feature) { setSelected(null); return true } return false },
  }
}
