/**
 * A location's map on screen: the renderer, the overlay, and the pointer. Two ways to sit on a page:
 * - pannable (the location page, the resource view): its own pan (drag; right/middle drag or Space+drag while a
 *   tool is on) and zoom (wheel, buttons),
 * - fitted (map Sets): the whole map fits the box; the Stage zooms.
 * Tools get tile events (down, move, up) with the tile and the point in map px.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import MapWeather, { useMapWeather } from './weather/MapWeather'
import { weatherSurface } from './weather/surface'
import { hasPaint } from './painter/data'
import { usePaintPack } from './painter/pack'
import type { LocationMap, MapLink, PaintLight } from '../api/types'
import { edgeEnds, tileAt, tileCenter, type Point, type Tile } from './geometry'
import MapOverlay from './MapOverlay'
import MapRenderer, { type MapSource } from './MapRenderer'
import { occupiedCharacterTiles } from './painter/cutaways'
import { lightPoint } from './painter/lighting'
import { EffectsIcon, SunIcon } from './toolbar/icons'
import type { FogDisplay, FogLook } from './shader'

export type TilePhase = 'down' | 'move' | 'up'

export interface MapViewProps {
  map: LocationMap
  /** The map may be painted here (the editor): the painter gets ready before the first stroke. */
  paintable?: boolean
  /** What to draw: per tile 0/1/2, or null (no fog). */
  fog: Uint8Array | null
  display?: FogDisplay
  fogLook?: FogLook
  seeThrough?: number
  showGrid?: boolean
  /** Grid lines only on known and visible tiles (map Sets). */
  gridOnlySeen?: boolean
  /** Fit the box with no pan of its own (Sets); `zoom` is the Stage's zoom (for the canvas resolution). */
  fitted?: boolean
  zoom?: number
  /** Fitted maps: how far they're zoomed in from fitted (a map Set's own zoom): the grid's lines grow with it. */
  lineZoom?: number
  /** A tool wants tile events (painting, picking tiles). */
  onTile?: (phase: TilePhase, tile: Tile, point: Point, event: PointerEvent) => void
  /** Pictures tool: raw pointer events in map px (drag pictures). */
  onPoint?: (phase: TilePhase, point: Point, event: PointerEvent) => void
  onLinkClick?: (link: MapLink) => void
  onDoor?: (door: NonNullable<LocationMap['doors']>[number]) => void
  onEffect?: (effect: NonNullable<LocationMap['effect_markers']>[number]) => void
  onLight?: (light: PaintLight) => void
  selectedLight?: PaintLight
  overlay?: Omit<Parameters<typeof MapOverlay>[0], 'map' | 'onLinkClick'>
  /** Shown over the map (HTML), e.g. a scale legend. */
  children?: ReactNode
}

interface View {
  x: number
  y: number
  s: number
}

/** The map's source for the renderer: the DM's pictures, or the players' composed picture. */
export const sourceOf = (map: LocationMap): MapSource =>
  map.images ? { images: map.images } : map.image ? { url: map.image.url } : null

export function fitScale(box: { w: number; h: number }, size: [number, number]): number {
  return Math.min(box.w / size[0], box.h / size[1])
}

export default function MapView(props: MapViewProps) {
  const { map, fog, display = 'flat', fogLook, seeThrough, showGrid = true, gridOnlySeen = false, fitted = false, zoom = 1, onDoor, onEffect, onLight, selectedLight,
    lineZoom, onTile, onPoint, onLinkClick, overlay, children, paintable = false } = props
  const [w, h] = map.size
  const local = map.painter?.kind === 'local'
  const [dragTile, setDragTile] = useState<{ id: string; tile: Tile; location: number; layer: string } | null>(null)
  const tokenTools = overlay?.tokens
  const occupied = useMemo(() => local ? occupiedCharacterTiles(map.grid, map.tokens ?? [],
    dragTile?.location === map.location.id && dragTile.layer === map.layer ? dragTile : undefined, tokenTools?.remote, tokenTools?.glide) : undefined,
  [local, map.grid, map.tokens, map.location.id, map.layer, dragTile, tokenTools?.remote, tokenTools?.glide])
  // The weather (plans 49, 87): it lands on what the painting puts on the map; a local map is seen from above; its
  // layer at the map's height is drawn by the painter among the map's things (on a map without painting, here under
  // the layer above it)
  const weather = map.ambience?.weather ?? null
  const painted = hasPaint(map.paint) && map.grid.type !== 'none'
  const weatherPack = usePaintPack(map.painter?.style ?? 'storybook', Boolean(weather) && painted, map.painter?.kind)
  const surface = useMemo(() => (weather && painted && weatherPack ? weatherSurface(map.paint ?? null, map.grid, weatherPack, local) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Boolean(weather), painted, map.paint, map.grid.type, map.grid.size, map.grid.x, map.grid.y, map.grid.cols, map.grid.rows, weatherPack, local])
  const sims = useMapWeather(weather, { perspective: local ? 'top' : 'oblique', surface })
  const handleTokenPreview: NonNullable<NonNullable<typeof tokenTools>['onPreviewTile']> = (token, tile) => {
    if (token.kind === 'character') setDragTile(tile ? { id: token.id, tile, location: map.location.id, layer: map.layer } : null)
    tokenTools?.onPreviewTile?.(token, tile)
  }
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View | null>(null)
  const drag = useRef<{ kind: 'pan' | 'tool'; x: number; y: number; view: View } | null>(null)
  const space = useRef(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(el)
    return () => observer?.disconnect()
  }, [])

  const fit = useCallback((): View => {
    const s = size.w && size.h ? fitScale(size, map.size) : 1
    return { s, x: (size.w - w * s) / 2, y: (size.h - h * s) / 2 }
  }, [size, map.size, w, h])

  // Fit on first layout, when the map's size changes, and always when fitted
  const sizeKey = `${w}x${h}`
  const fittedKey = useRef('')
  useEffect(() => {
    if (!size.w) return
    if (fitted || fittedKey.current !== sizeKey) {
      fittedKey.current = sizeKey
      setView(fit())
    }
  }, [fitted, fit, sizeKey, size.w])

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = true }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  // Wheel zoom around the pointer (pannable maps only)
  useEffect(() => {
    const el = box.current
    if (!el || fitted) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      setView((v) => {
        if (!v) return v
        const s = Math.max(0.05, Math.min(8, v.s * Math.exp(-e.deltaY * 0.0015)))
        return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [fitted])

  const toMap = (e: PointerEvent): Point => {
    const rect = world.current!.getBoundingClientRect()
    return [((e.clientX - rect.left) / rect.width) * w, ((e.clientY - rect.top) / rect.height) * h]
  }
  const tool = Boolean(onTile || onPoint)
  const emit = (phase: TilePhase, e: PointerEvent) => {
    const point = toMap(e)
    onPoint?.(phase, point, e)
    onTile?.(phase, tileAt(map.grid, point[0], point[1]), point, e)
  }

  const onPointerDown = (e: PointerEvent) => {
    const panning = !fitted && (!tool || e.button !== 0 || space.current)
    if (!panning && !tool) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    drag.current = { kind: panning ? 'pan' : 'tool', x: e.clientX, y: e.clientY, view: view ?? fit() }
    if (!panning) emit('down', e)
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) {
      if (tool && !e.buttons) emit('move', e) // hover: brush preview
      return
    }
    if (d.kind === 'pan') setView({ ...d.view, x: d.view.x + e.clientX - d.x, y: d.view.y + e.clientY - d.y })
    else emit('move', e)
  }
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d?.kind === 'tool') emit('up', e)
  }

  const v = view ?? fit()
  // (the weather at the map's height, for the painter: its sizes are the overlay's, box px)
  const among = useMemo(() => (painted && sims.near ? { sim: sims.near, height: sims.height, boxScale: v.s } : null), [painted, sims.near, sims.height, v.s])
  const markerAt = (left: number, top: number) => {
    const screenX = left * v.s + v.x, screenY = top * v.s + v.y
    if (size.w && size.h && (screenX < -16 || screenX > size.w + 16 || screenY < -16 || screenY > size.h + 16)) return null
    const scale = v.s * zoom
    const markerScale = Math.min(1, Math.max(0.4, map.grid.size * scale / 38))
    return { left, top, transform: `translate(-50%, -50%) scale(${markerScale / scale})` }
  }
  const lightCenter = selectedLight && lightPoint(map.grid, selectedLight)
  const zoomBy = (factor: number) => setView((cur) => {
    const c = cur ?? fit()
    const s = Math.max(0.05, Math.min(8, c.s * factor))
    return { s, x: size.w / 2 - ((size.w / 2 - c.x) * s) / c.s, y: size.h / 2 - ((size.h / 2 - c.y) * s) / c.s }
  })

  return (
    <div
      ref={box}
      className={`map-view ${fitted ? 'fitted' : 'pannable'} ${tool ? 'with-tool' : ''}`}
      data-interactive={tool || !fitted ? true : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { drag.current = null }}
      onContextMenu={(e) => tool && e.preventDefault()}
    >
      <div ref={world} className="map-world" style={{ width: w, height: h, transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})` }}>
        <MapRenderer width={w} height={h} quality={v.s * zoom} source={sourceOf(map)} grid={map.grid} showGrid={showGrid}
          fog={fog} display={display} fogLook={fogLook} seeThrough={seeThrough} gridOnlySeen={gridOnlySeen} background={map.background}
          paint={map.paint} painter={map.painter} occupied={occupied} paintable={paintable} hour={map.ambience?.hour} wind={windOf(map)} weather={among}
          lineZoom={fitted ? lineZoom ?? 1 : v.s / Math.max(0.0001, fit().s)} />
        {onDoor && map.doors?.map((door) => {
          const edge = edgeEnds(map.grid, ...door.edge)
          if (!edge) return null
          const [a, b] = edge
          const label = door.open ? 'Close door' : 'Open door'
          const min = 22 / (v.s * zoom)
          return <button key={door.edge.join(',')} type="button" className="map-door" aria-label={label} title={label}
            style={{ left: (a[0] + b[0]) / 2, top: (a[1] + b[1]) / 2, width: Math.max(min, map.grid.size * .31), height: Math.max(min, map.grid.size * .31) }}
            data-interactive onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); onDoor(door) }} />
        })}
        {onEffect && map.effect_markers?.map((effect) => {
          const [x, y] = tileCenter(map.grid, ...effect.tile)
          const style = markerAt(x + map.grid.size * 0.26, y - map.grid.size * 0.24)
          if (!style) return null
          const icon = effect.light ? <SunIcon size={15} /> : <EffectsIcon size={15} />
          const key = effect.tile.join(',')
          return effect.toggleable
            ? <button key={key} type="button" className={`map-effect-marker ${effect.on ? '' : 'off'}`} style={style}
                title={`Turn ${effect.on ? 'off' : 'on'} ${effect.name}`} aria-label={effect.name} aria-pressed={effect.on} data-interactive
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => { event.stopPropagation(); onEffect(effect) }}>{icon}</button>
            : <span key={key} className="map-effect-marker passive" style={style} aria-label={effect.name} role="img">{icon}</span>
        })}
        {selectedLight && lightCenter && (
          <div className="map-light-radius" aria-hidden style={{ left: lightCenter[0], top: lightCenter[1],
            width: selectedLight.radius * map.grid.size * 2, height: selectedLight.radius * map.grid.size * 2 }} />
        )}
        {onLight && map.light_markers?.map((light) => {
          const style = markerAt(...lightPoint(map.grid, light))
          if (!style) return null
          const name = light.name || 'Light'
          const selected = selectedLight?.id === light.id
          return <button key={light.id} type="button" className={`map-effect-marker map-light-marker ${light.on ? '' : 'off'} ${selected ? 'selected' : ''}`}
            style={{ ...style, ...(light.on ? { color: light.colors[0] } : {}) }} title={name} aria-label={name} aria-pressed={light.on}
            data-interactive onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); onLight(light) }}><SunIcon size={15} /></button>
        })}
        <MapOverlay map={map} onLinkClick={onLinkClick} {...overlay}
          tokens={local && tokenTools?.onMove ? { ...tokenTools, onPreviewTile: handleTokenPreview } : tokenTools} />
      </div>
      {weather && size.w > 0 && (
        <MapWeather fore={sims.fore} under={painted ? null : sims.near} screen={sims.screen} view={{ x: v.x, y: v.y, s: v.s, w: size.w, h: size.h }} zoom={zoom} />
      )}
      {children}
      {!fitted && (
        <div className="map-zoom" data-interactive onPointerDown={(e) => e.stopPropagation()}>
          <button className="small" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)}>−</button>
          <button className="small" onClick={() => setView(fit())}>Fit</button>
          <button className="small" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>＋</button>
        </div>
      )}
    </div>
  )
}

/** "1 tile = 5 ft" in a corner (when the grid has a physical size). */
export function ScaleLegend({ map }: { map: LocationMap }) {
  if (map.grid.type === 'none' || !map.grid.unit_size) return null
  return <div className="map-scale">1 tile = {map.grid.unit_size} {map.grid.unit}</div>
}

/** The wind over a map (plan 49): its weather's (an EFX weather effect's wind, -100..100; plan 87: either layer's), else
 *  a light breeze. */
const BREEZE: [number, number] = [0.45, 0.12]
const winds = new Map<string, [number, number]>()
export function windOf(map: LocationMap): [number, number] {
  const effects = [...(map.ambience?.weather?.fore.effects ?? []), ...(map.ambience?.weather?.near?.effects ?? [])]
  const w = effects.find((e) => e.kind === 'weather' && typeof e.params.wind === 'number')
  if (!w) return BREEZE
  const v = Number(w.params.wind) / 100
  const key = String(v)
  if (!winds.has(key)) winds.set(key, [v * 1.3 || 0.05, 0.15])
  return winds.get(key)!
}
