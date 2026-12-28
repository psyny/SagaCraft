/**
 * What's drawn over the map, in map px (SVG): regions, paths, resources on tiles (round icons), labels, the highlight
 * zone, previews. Lines and shapes have a dark contour so they read on any map.
 */
import { memo, useMemo, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { bestInk } from '../color/theory'
import { tokenPictureRadius, TokenRing } from '../components/Token'
import SvgPicture from '../components/SvgPicture'
import type { LocationMap, MapGrid, MapLabel, MapLink, MapPath, MapRegion, MapToken } from '../api/types'
import { MapPings, MapTokens, TokenValues, type DrawnPing } from './MapTokens'
import type { PlanTerrain } from './movement'
import MapLabels from './MapLabels'
import { edgeEnds, labelPoint, outlineD, pathCut, pathD, pathSamples, tileCenter, tileKey, tilePolygon, tilesOutline, type Along, type Point, type Tile } from './geometry'
import { ownerStyle } from '../components/ownerColor'

const KIND_RING: Record<string, string> = { character: '#d6a84e', location: '#6cc9e0', item: '#b48cf2' }
/** The dark edge around lines and shapes. */
const CONTOUR = 'rgba(0,0,0,0.5)'
const CONTOUR_W = 2.5
/** The highlight zone's border, like a normal path. */
export const HIGHLIGHT_WIDTH = 5

const polygonPoints = (map: LocationMap, [c, r]: Tile) => tilePolygon(map.grid, c, r).map((p) => p.join(',')).join(' ')

function dash(body: string, w: number): string | undefined {
  if (body === 'dashed') return `${w * 3} ${w * 2}`
  if (body === 'dotted') return `0.1 ${w * 2.4}`
  return undefined
}

const deg = (rad: number) => (rad * 180) / Math.PI
const placed = ({ at, angle }: Along) => `translate(${at[0]} ${at[1]}) rotate(${deg(angle)})`

/** A head or tail: drawn pointing along +x at the line's end, with a contour. */
function End({ kind, at, width, color }: { kind: string; at: Along; width: number; color: string }) {
  const edge = bestInk(color)
  if (kind === 'circle') {
    const r = Math.max(width * 1.4, 4.5)
    return <circle cx={at.at[0]} cy={at.at[1]} r={r} fill={color} stroke={edge} strokeWidth={CONTOUR_W} paintOrder="stroke" />
  }
  // arrow: its tip just past the line's end (covering the round cap)
  const l = Math.max(width * 3.2, 10)
  const tip = width * 0.5
  return (
    <path transform={placed(at)} d={`M ${tip} 0 L ${tip - l} ${-l * 0.55} L ${tip - l} ${l * 0.55} Z`} fill={color}
      stroke={edge} strokeWidth={CONTOUR_W} strokeLinejoin="round" paintOrder="stroke" />
  )
}

/**
 * One path. Solid, dashed and dotted: a line. Arrows and arrowheads: no line, a string of chevrons or filled
 * arrowheads along the way. Heads and tails sit at the ends (a tail arrow points out of the start).
 */
export const PathLine = memo(function PathLine({ grid, path, faded = false }: { grid: MapGrid; path: MapPath; faded?: boolean }) {
  const w = path.width
  const string = path.body === 'arrows' || path.body === 'arrowheads'
  const size = Math.max(w * 2.6, 9)
  const { d, samples } = useMemo(() => {
    const cut = pathCut(path)
    const samples = pathSamples(grid, path, size * 1.7, path.head !== 'none' ? size * 1.2 : size * 0.4, cut)
    // Partly shown: the line up to the cut (finely sampled); none at all when nothing is shown yet
    const d = cut === null ? pathD(grid, path)
      : samples.length > 0 ? `M ${samples.points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')}` : ''
    return { d, samples }
  }, [grid, path, size])
  const tail = samples.start && { ...samples.start, angle: samples.start.angle + Math.PI }
  // Its contour: solid black or white, whichever stands out from its colour
  const edge = bestInk(path.color)
  return (
    <g className={`map-path ${faded ? 'faded' : ''}`}>
      {!string && (
        <>
          <path d={d} fill="none" stroke={edge} strokeWidth={w + CONTOUR_W} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash(path.body, w)} />
          <path d={d} fill="none" stroke={path.color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash(path.body, w)} />
        </>
      )}
      {string && samples.along.map((at, i) => (
        path.body === 'arrowheads' ? (
          <path key={i} transform={placed(at)} d={`M ${size * 0.55} 0 L ${-size * 0.45} ${-size * 0.5} L ${-size * 0.45} ${size * 0.5} Z`}
            fill={path.color} stroke={edge} strokeWidth={CONTOUR_W} strokeLinejoin="round" paintOrder="stroke" />
        ) : (
          <g key={i} transform={placed(at)}>
            <path d={`M ${-size * 0.3} ${-size * 0.48} L ${size * 0.25} 0 L ${-size * 0.3} ${size * 0.48}`} fill="none" stroke={edge}
              strokeWidth={Math.max(w * 0.8, 2) + CONTOUR_W} strokeLinecap="round" strokeLinejoin="round" />
            <path d={`M ${-size * 0.3} ${-size * 0.48} L ${size * 0.25} 0 L ${-size * 0.3} ${size * 0.48}`} fill="none" stroke={path.color}
              strokeWidth={Math.max(w * 0.8, 2)} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )
      ))}
      {string && samples.length === 0 && d && pathCut(path) === null && (
        <path d={d} fill="none" stroke={path.color} strokeWidth={w * 1.6} strokeLinecap="round" />
      )}
      {path.tail !== 'none' && tail && <End kind={path.tail} at={tail} width={w} color={path.color} />}
      {path.head !== 'none' && samples.end && <End kind={path.head} at={samples.end} width={w} color={path.color} />}
    </g>
  )
})

/** A region: its tiles filled, its border (along the tile edges, or splined), or both; and its name. */
export const RegionShape = memo(function RegionShape({ grid, region, faded = false }: { grid: MapGrid; region: MapRegion; faded?: boolean }) {
  const d = useMemo(() => outlineD(tilesOutline(grid, region.tiles), region.render), [grid, region.tiles, region.render])
  const label = useMemo(() => (region.label ? labelPoint(grid, region.tiles) : null), [grid, region.tiles, region.label])
  if (!d) return null
  const border = region.show !== 'fill'
  const fill = region.show !== 'border'
  const w = region.width
  const font = Math.max(grid.size * 0.42, 12)
  return (
    <g className={`map-region ${faded ? 'faded' : ''}`}>
      {fill && <path d={d} fill={region.fill} fillOpacity={region.opacity} fillRule="evenodd" stroke="none" />}
      {border && (
        <>
          <path d={d} fill="none" stroke={CONTOUR} strokeWidth={w + CONTOUR_W} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash(region.line, w)} />
          <path d={d} fill="none" stroke={region.color} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash(region.line, w)} />
        </>
      )}
      {label && (
        <text x={label[0]} y={label[1]} dy="0.35em" textAnchor="middle" fontSize={font} fontFamily="serif" fill="#f4eee2"
          stroke="rgba(0,0,0,0.75)" strokeWidth={font * 0.18} paintOrder="stroke" className="map-region-label">{region.name}</text>
      )}
    </g>
  )
})

/** Highlighted tiles: everything else is darkened; the tiles keep their look, with a splined border. */
export const HighlightZone = memo(function HighlightZone({ grid, tiles, size }: { grid: MapGrid; tiles: Tile[]; size: [number, number] }) {
  const d = useMemo(() => outlineD(tilesOutline(grid, tiles), 'spline'), [grid, tiles])
  if (!d) return null
  const [w, h] = size
  const pad = Math.max(w, h)
  return (
    <g className="map-highlight-zone">
      <path d={`M ${-pad} ${-pad} H ${w + pad} V ${h + pad} H ${-pad} Z ${d}`} fillRule="evenodd" className="map-highlight-dim" />
      <path d={d} fill="none" stroke={CONTOUR} strokeWidth={HIGHLIGHT_WIDTH + CONTOUR_W} strokeLinejoin="round" />
      <path d={d} fill="none" strokeWidth={HIGHLIGHT_WIDTH} strokeLinejoin="round" className="map-highlight-border" />
    </g>
  )
})

/** The resources on one tile: round icons with a ring; several share the tile (smaller) so all show. */
function TileLinks({ map, tile, links, onClick }: { map: LocationMap; tile: Tile; links: MapLink[]; onClick?: (link: MapLink) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const [cx, cy] = tileCenter(map.grid, tile[0], tile[1])
  const per = Math.ceil(Math.sqrt(links.length))
  const rows = Math.ceil(links.length / per)
  const cell = (map.grid.size * (links.length > 1 ? 0.9 : 0.72)) / per
  const radius = cell * (links.length > 1 ? 0.47 : 0.44)
  return (
    <g className="map-links">
      {links.map((link, i) => {
        const col = i % per
        const row = Math.floor(i / per)
        const inRow = row === rows - 1 ? links.length - row * per : per
        const x = cx + (col - (inRow - 1) / 2) * cell
        const y = cy + (row - (rows - 1) / 2) * cell
        const clip = `clip-${map.location.id}-${tileKey(tile)}-${i}`
        return (
          <g key={`${link.resource_id}`} className={`map-link kind-${link.kind} ${onClick ? 'clickable' : ''} ${link.hidden ? 'dm-only' : ''}`}
            onPointerEnter={() => setHover(link.resource_id)} onPointerLeave={() => setHover((h) => (h === link.resource_id ? null : h))}
            onPointerDown={(e) => onClick && e.stopPropagation()}
            onClick={(e) => { if (onClick) { e.stopPropagation(); onClick(link) } }}>
            <title>{link.name ?? '???'}</title>
            <circle cx={x} cy={y} r={radius} fill="#1b1722" />
            {link.icon ? (
              // The icon, else the picture's face crop
              <SvgPicture url={link.icon.url} face={link.icon.face} fill={link.icon.fill} cx={x} cy={y} r={link.token ? tokenPictureRadius(radius, link.token.border) : radius} clipId={clip} />
            ) : (
              <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={radius} fill="#ece6da" fontFamily="serif">
                {(link.name || '?').slice(0, 1)}
              </text>
            )}
            {link.token ? (
              // A character: its token as its display template draws it (border, values on and around it)
              <>
                <TokenRing cx={x} cy={y} r={radius} style={link.token.style} color={link.token.color} id={`${clip}-ring`} border={link.token.border} />
                {link.token.values.length > 0 && (
                  <TokenValues shape={{ cx: x, cy: y, half: radius, ring: 0, box: [x - radius, y - radius, radius * 2, radius * 2] }}
                    values={link.token.values} hovered={hover === link.resource_id} tile={map.grid.size} />
                )}
              </>
            ) : (
              <>
                <circle cx={x} cy={y} r={radius} fill="none" stroke="rgba(0,0,0,0.6)" strokeWidth={radius * 0.28} />
                <circle cx={x} cy={y} r={radius} fill="none" stroke={KIND_RING[link.kind] ?? '#ece6da'} strokeWidth={radius * 0.14} />
              </>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** A move being planned (plan 59): the route from its token's tile, in its owner's colour, and what it costs. Plan
 *  62: more lines on its label (height covered, what's left), steps past its allowance (`over`: the first one's
 *  index), a warning, and on one's own route the label's undo and clear buttons. */
export interface DrawnRoute {
  key: string; from: Tile; path: Tile[]; color: string; label: string; mine?: boolean
  lines?: string[]; over?: number; warn?: boolean; onUndo?: () => void; onClear?: () => void
  /** Plan 63: make the move (shown last on one's own route's card; none: it can't be made yet). */
  onMove?: () => void
}

/** A cost's tint (plan 63): 2× yellow, 3× orange, 4× and more red (between 1 and 2, a paler yellow). */
export function costTint(cost: number): string {
  if (cost >= 4) return 'hsla(4, 82%, 52%, 0.42)'
  if (cost >= 3) return 'hsla(28, 90%, 52%, 0.38)'
  if (cost >= 2) return 'hsla(48, 92%, 54%, 0.32)'
  return 'hsla(54, 85%, 62%, 0.2)'
}

/** What tiles cost to move into (plan 59): blocked ones crossed out (planning, plan 63: the terrain marks show them
 *  instead), harder ones tinted by their cost (plan 63: yellow, orange, red) with it written small. */
function MoveCosts({ map, plan = false }: { map: LocationMap; plan?: boolean }) {
  const font = Math.max(8, map.grid.size * 0.18)
  return (
    <g className="map-move-costs" aria-hidden>
      {Object.entries(map.moves ?? {}).filter(([, cost]) => !(plan && cost === 'x')).map(([key, cost]) => {
        const [c, r] = key.split(',').map(Number)
        const [cx, cy] = tileCenter(map.grid, c, r)
        const s = map.grid.size * 0.22
        return (
          <g key={key} className={`move-cost ${cost === 'x' ? 'cost-x' : 'cost-n'}`}>
            <polygon points={polygonPoints(map, [c, r])} style={cost === 'x' ? undefined : { fill: costTint(cost) }} />
            {cost === 'x'
              ? <path d={`M${cx - s} ${cy - s}L${cx + s} ${cy + s}M${cx + s} ${cy - s}L${cx - s} ${cy + s}`} style={{ strokeWidth: Math.max(2, map.grid.size * 0.06) }} />
              : <text x={cx} y={cy} dy="0.35em" textAnchor="middle" style={{ fontSize: font }}>{cost}×</text>}
          </g>
        )
      })}
    </g>
  )
}

/** Planned moves (plan 59): a line through the tiles' centres, a dot per step (plan 62: past the allowance, marked). */
function RouteLines({ map, routes }: { map: LocationMap; routes: DrawnRoute[] }) {
  const g = map.grid
  return (
    <g className="map-routes" aria-hidden>
      {routes.filter((r) => r.path.length > 0).map((r) => {
        const points = [r.from, ...r.path].map(([c, row]) => tileCenter(g, c, row))
        return (
          <g key={r.key} className={`map-route ${r.mine ? 'mine' : ''}`} style={ownerStyle(r.color)}>
            <polyline points={points.map((p) => p.join(',')).join(' ')} className="map-route-edge" style={{ strokeWidth: Math.max(5, g.size * 0.11) }} />
            <polyline points={points.map((p) => p.join(',')).join(' ')} className="map-route-line" style={{ strokeWidth: Math.max(3, g.size * 0.07) }} />
            {points.slice(1).map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={Math.max(3, g.size * (i === points.length - 2 ? 0.16 : 0.08))}
                className={`map-route-step ${r.over !== undefined && i >= r.over ? 'over' : ''}`} />
            ))}
          </g>
        )
      })}
    </g>
  )
}

/** A planned move's label at its end (plan 62: drawn over everything; information first): what it costs, more lines,
 *  and on one's own route undo (the last point) and clear (all points: the token stays picked). */
function RouteLabels({ map, routes }: { map: LocationMap; routes: DrawnRoute[] }) {
  const g = map.grid
  return (
    <g className="map-route-labels">
      {routes.filter((r) => r.path.length > 0).map((r) => {
        const end = tileCenter(g, ...r.path[r.path.length - 1])
        const font = Math.max(12, g.size * 0.26)
        const small = font * 0.82
        const lines = r.lines ?? []
        const buttons = r.mine && (r.onUndo || r.onClear)
        const button = font * 1.5
        const actions: [string, string, (() => void) | undefined, string][] = [
          ['↶', 'Undo the last point', r.onUndo, ''], ['✕', 'Clear the route (the token stays picked)', r.onClear, ''],
          ['✓', r.onMove ? 'Make the move' : "It can't move there yet", r.onMove, 'go'],
        ]
        const textW = Math.max(r.label.length * font * 0.56, ...lines.map((l) => l.length * small * 0.56))
        const width = textW + font + (buttons ? button * actions.length + font * 0.5 : 0)
        const height = font * 1.5 + lines.length * small * 1.25 + font * 0.3
        const x0 = -width / 2, y0 = -height - g.size * 0.2
        const textX = buttons ? x0 + font * 0.5 + textW / 2 : 0
        const press = (fn?: () => void) => (e: ReactPointerEvent) => { e.stopPropagation(); e.preventDefault(); fn?.() }
        return (
          <g key={r.key} transform={`translate(${end[0]} ${end[1] - g.size * 0.3})`} className={`map-token-distance route-card ${r.mine ? 'mine' : ''} ${r.warn ? 'warn' : ''}`} style={ownerStyle(r.color)}>
            <rect x={x0} y={y0} width={width} height={height} rx={font * 0.45} />
            <text x={textX} y={y0 + font * 0.95} dy="0.1em" textAnchor="middle" className="route-card-main" style={{ fontSize: font }}>{r.label}</text>
            {lines.map((line, i) => (
              <text key={i} x={textX} y={y0 + font * 1.5 + (i + 0.75) * small * 1.25} textAnchor="middle" className={`route-card-line ${line.startsWith('⚠') ? 'warn' : ''}`} style={{ fontSize: small }}>{line}</text>
            ))}
            {buttons && (
              <g className="route-card-buttons">
                {actions.map(([icon, title, fn, kind], i) => {
                  const cx = x0 + width - font * 0.35 - button * (actions.length - 0.5 - i) - (actions.length - 1 - i) * font * 0.15
                  const cy = y0 + height / 2
                  return (
                    <g key={icon} className={`route-card-button ${kind} ${fn ? '' : 'off'}`} role="button" aria-label={title}
                      onPointerDown={press(fn)} onClick={(e) => e.stopPropagation()}>
                      <title>{title}</title>
                      <circle cx={cx} cy={cy} r={button * 0.45} />
                      <text x={cx} y={cy} dy="0.35em" textAnchor="middle" style={{ fontSize: font * 0.95 }}>{icon}</text>
                    </g>
                  )
                })}
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** Walls (plan 62): blocked edges between tiles, drawn thick. */
function Walls({ map }: { map: LocationMap }) {
  const g = map.grid
  return (
    <g className="map-walls" aria-hidden>
      {(map.walls ?? []).map((w) => {
        const [c, r, d] = w.split(',').map(Number)
        const ends = edgeEnds(g, c, r, d)
        return ends && <line key={w} x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} style={{ strokeWidth: Math.max(4, g.size * 0.08) }} />
      })}
    </g>
  )
}

/** The planner's terrain (plan 63): blocked tiles grey and walled in, steps too high as dotted walls, walkable
 *  changes of height as ramps (dark on the lower tile to light on the higher). */
function PlanTerrainMarks({ map, terrain }: { map: LocationMap; terrain: PlanTerrain }) {
  const g = map.grid
  const width = Math.max(4, g.size * 0.08)
  const id = `ramp-${map.location.id}`
  return (
    <g className="map-plan-terrain" aria-hidden>
      {terrain.blocked.map((t) => <polygon key={tileKey(t)} className="plan-blocked" points={polygonPoints(map, t)} />)}
      <defs>
        {terrain.ramps.map((r, i) => (
          <linearGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1={r.from[0]} y1={r.from[1]} x2={r.to[0]} y2={r.to[1]}>
            <stop offset="0" stopColor="#3b3b42" /><stop offset="1" stopColor="#d4d4da" />
          </linearGradient>
        ))}
      </defs>
      {terrain.ramps.map((r, i) => (
        <polygon key={i} className="plan-ramp" fill={`url(#${id}-${i})`}
          points={[r.low[0], r.low[1], r.high[1], r.high[0]].map((p) => p.join(',')).join(' ')} />
      ))}
      {terrain.walls.map(([a, b], i) => <line key={`w${i}`} className="plan-wall" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} style={{ strokeWidth: width }} />)}
      {terrain.steep.map(([a, b], i) => <line key={`s${i}`} className="plan-steep" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}
        style={{ strokeWidth: width, strokeDasharray: `${width * 0.4} ${width * 1.3}` }} />)}
    </g>
  )
}

/** Tiles' ground heights (plan 62), as small labels. */
function Elevations({ map }: { map: LocationMap }) {
  const g = map.grid
  const font = Math.max(9, g.size * 0.2)
  return (
    <g className="map-elevations" aria-hidden>
      {Object.entries(map.elevation ?? {}).map(([k, v]) => {
        const [c, r] = k.split(',').map(Number)
        const [cx, cy] = tileCenter(g, c, r)
        return <text key={k} x={cx} y={cy + g.size * 0.3} textAnchor="middle" style={{ fontSize: font }}>{v > 0 ? '▲' : '▼'}{Math.abs(v)}</text>
      })}
    </g>
  )
}

interface Props {
  map: LocationMap
  /** Show what tiles cost to move into (the Movement tool, planning a move; plan 59). */
  costs?: boolean
  /** Moves being planned (plan 59). */
  routes?: DrawnRoute[]
  /** Plan 62: walls and tiles' heights (the Movement tool, planning), the tiles a planned token can still reach. */
  walls?: boolean
  elevations?: boolean
  reach?: Tile[]
  /** Plan 63, planning: the terrain's marks (blocked tiles, steep steps, ramps); costs then don't cross blocked ones out. */
  terrain?: PlanTerrain
  onLinkClick?: (link: MapLink) => void
  /** Tiles drawn as a preview (brush, rectangle, path being drawn); edges between tiles (boundaries). */
  preview?: { tiles: Tile[]; edges?: [Point, Point][]; tone: 'visible' | 'known' | 'unknown' | 'select' }
  selectedTile?: Tile | null
  /** Paths: one being edited stands out; the others fade. */
  activePathId?: string | null
  /** A path's shown part while its slider is dragged (before it's saved). */
  pathDraft?: { id: string; shown: number } | null
  /** Regions: one being edited stands out (with its tiles as painted so far); the others fade. */
  activeRegionId?: string | null
  regionDraft?: { id: string; tiles: Tile[] } | null
  /** Labels: the editor shows every text and picks a label on click. */
  labels?: { showAll?: boolean; selectedId?: string | null; onSelect?: (label: MapLabel) => void }
  /** Tokens: the DM drags them (dropped on a tile); players those they may move (`canMove`, plan 58). */
  tokens?: { onMove?: (token: MapToken, tile: Tile) => void; onPick?: (token: MapToken, at: { x: number; y: number }) => void; picked?: string | null
    /** Plan 89: a token's menu (a right click, a two-finger tap). */
    onMenu?: (token: MapToken, at: { x: number; y: number }) => void
    canMove?: (token: MapToken) => boolean
    /** Tokens going along a planned move's route (plan 59): their centres now. */
    glide?: Record<string, Point>
    /** The DM dragging a token: the tile it would land on (null: no move). */
    onDragTile?: (token: MapToken, tile: Tile | null) => void
    onPreviewTile?: (token: MapToken, tile: Tile | null) => void
    /** Tokens someone else is dragging: where each would land (plan 39). */
    remote?: Record<string, { tile: Tile; live: boolean }> }
  /** Pings shown now (a few seconds each). */
  pings?: DrawnPing[]
  children?: ReactNode
}

export default function MapOverlay({ map, onLinkClick, preview, selectedTile, activePathId, pathDraft, activeRegionId, regionDraft, labels, tokens, pings, costs, routes, walls, elevations, reach, terrain, children }: Props) {
  const [w, h] = map.size
  const byTile = new Map<string, MapLink[]>()
  for (const link of map.links) {
    const key = tileKey(link.tile)
    byTile.set(key, [...(byTile.get(key) || []), link])
  }
  return (
    <svg className="map-overlay" viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="none">
      {(map.regions || []).map((r) => (
        <RegionShape key={r.id} grid={map.grid} region={regionDraft?.id === r.id ? { ...r, tiles: regionDraft.tiles } : r}
          faded={Boolean(activeRegionId) && r.id !== activeRegionId} />
      ))}
      {map.paths.map((p) => (
        <PathLine key={p.id} grid={map.grid} path={pathDraft?.id === p.id ? { ...p, shown: pathDraft.shown } : p}
          faded={Boolean(activePathId) && p.id !== activePathId} />
      ))}
      {[...byTile.entries()].map(([key, links]) => (
        <TileLinks key={key} map={map} tile={links[0].tile} links={links} onClick={onLinkClick} />
      ))}
      {/* Map features, then what's drawn for a moment over them; information (routes' labels) last, over everything */}
      {(map.labels?.length ?? 0) > 0 && <MapLabels grid={map.grid} labels={map.labels!} {...labels} />}
      {reach && reach.length > 0 && <g className="map-reach" aria-hidden>{reach.map((t) => <polygon key={tileKey(t)} points={polygonPoints(map, t)} />)}</g>}
      {terrain && <PlanTerrainMarks map={map} terrain={terrain} />}
      {costs && <MoveCosts map={map} plan={Boolean(terrain)} />}
      {elevations && <Elevations map={map} />}
      {walls && <Walls map={map} />}
      {routes && routes.length > 0 && <RouteLines map={map} routes={routes} />}
      {(map.tokens?.length ?? 0) > 0 && <MapTokens grid={map.grid} tokens={map.tokens!} mapId={map.location.id} onMove={tokens?.onMove} onPick={tokens?.onPick} onMenu={tokens?.onMenu} picked={tokens?.picked}
        canMove={tokens?.canMove} glide={tokens?.glide} onDragTile={tokens?.onDragTile} onPreviewTile={tokens?.onPreviewTile} remote={tokens?.remote} />}
      {map.highlight && map.highlight.length > 0 && <HighlightZone grid={map.grid} tiles={map.highlight} size={map.size} />}
      {preview?.tiles.map((t) => <polygon key={`pv-${tileKey(t)}`} className={`map-preview tone-${preview.tone}`} points={polygonPoints(map, t)} />)}
      {preview?.edges?.map(([a, b], i) => (
        <line key={`pe-${i}`} className={`map-preview-edge tone-${preview.tone}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      ))}
      {selectedTile && <polygon className="map-selected" points={polygonPoints(map, selectedTile)} />}
      {pings && pings.length > 0 && <MapPings grid={map.grid} pings={pings} />}
      {routes && routes.length > 0 && <RouteLabels map={map} routes={routes} />}
      {children}
    </svg>
  )
}
