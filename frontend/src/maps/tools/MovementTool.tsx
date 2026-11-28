/**
 * Movement (the DM, plan 59; plan 62: three kinds), on the map tools bar. Shared by the location page and map Sets.
 * - **Costs**: what tiles cost to move into: Normal (1: clears), Double, Blocked, or Other (plan 60: a slider, 1× to
 *   10× by halves), painted with the brush ([ and ] change its size) or a rectangle;
 * - **Elevation**: tiles' ground height, in the map's units (0 clears; a blocked tile's elevation is its height: a flyer
 *   above it passes, 0 unbounded);
 * - **Walls**: blocked edges between tiles, drawn across a line or along the grid's lines (Erase takes them away);
 *   **From the painting** copies the painted boundaries' edges (terrain looks never decide movement by themselves).
 * Planned moves follow them (maps/movement.ts).
 */
import { useRef, useState } from 'react'
import type { LocationMap, MoveCost } from '../../api/types'
import type { MapViewProps } from '../MapView'
import type { MapCommand } from '../useLocationMap'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import { edgeEnds, edgeNear, edgesAlong, type Edge, type Point } from '../geometry'
import { edgeSlot } from '../painter/data'
import { Sep, ToolButton } from '../toolbar/widgets'
import { BrushTools, useTileBrush } from './useTileBrush'

type Paint = MoveCost | 1
type Kind = 'costs' | 'elevation' | 'walls'
const COSTS: [Paint, string, string][] = [
  [1, 'Normal', 'The usual cost (1)'],
  [2, 'Double', 'Moving into these tiles counts 2 (difficult terrain)'],
  ['x', 'Blocked', 'Nothing moves into these tiles (chasms, solid rock): routes go around'],
]

/** "Other": any cost from 1× to 10× by halves, on a slider that drops down (plan 60). */
function OtherCost({ cost, onPick, disabled }: { cost: Paint; onPick: (cost: number) => void; disabled: boolean }) {
  const [menu, setMenu] = useState<Anchor | null>(null)
  const other = typeof cost === 'number' && cost !== 1 && cost !== 2
  const [value, setValue] = useState(other ? cost : 1.5)
  return (
    <>
      <button type="button" className={`map-tool with-text move-cost-pick cost-other ${other ? 'on' : ''}`} aria-pressed={other} aria-haspopup="dialog"
        disabled={disabled} title="Another cost: 1× to 10×, by halves" onClick={(e) => { if (!menu) onPick(value); setMenu(menu ? null : anchorOf(e.currentTarget)) }}>
        <span className="move-cost-swatch" />{other ? `${cost}×` : 'Other'} ▾
      </button>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)}>
          <div className="move-cost-slider">
            <span className="field-label">Moving in counts <strong>{value}×</strong></span>
            <input type="range" min={1} max={10} step={0.5} value={value} aria-label="Movement cost" autoFocus
              onChange={(e) => { const v = Number(e.target.value); setValue(v); onPick(v) }} />
            <span className="muted small">1× is the usual; a route counts each tile's cost.</span>
          </div>
        </Popover>
      )}
    </>
  )
}

export function useMovementTool({ map, run, active }: { map: LocationMap | null; run: MapCommand; active: boolean }) {
  const [kind, setKind] = useState<Kind>('costs')
  const [cost, setCost] = useState<Paint>('x')
  const step = map?.movement?.vertical.step ?? 5
  const [height, setHeight] = useState(10)
  const [erase, setErase] = useState(false)
  const off = !map || map.grid.type === 'none'
  const painter = useTileBrush({
    map, active, enabled: !off && kind !== 'walls',
    onStroke: (tiles) => (kind === 'elevation' ? run('elevation.paint', { tiles, value: height }) : run('moves.paint', { tiles, cost })),
  })
  // Walls: a stroke picks the edges it runs along or crosses (like the painter's boundaries)
  const [hoverEdge, setHoverEdge] = useState<Edge | null>(null)
  const stroke = useRef<{ edges: Map<string, Edge>; last: Point } | null>(null)
  const [drawn, setDrawn] = useState<Edge[]>([])
  const onEdge: MapViewProps['onTile'] = (phase, _tile, point, event) => {
    if (!map || off) return
    const grid = map.grid
    const near = edgeNear(grid, point)
    const at = near && edgeSlot(grid, near) ? near : null
    if (phase === 'move' && !event.buttons) { setHoverEdge(at); return }
    if (phase === 'down') stroke.current = { edges: new Map(), last: point }
    const s = stroke.current
    if (!s) return
    if (phase !== 'up') {
      for (const e of edgesAlong(grid, s.last, point)) {
        const slot = edgeSlot(grid, e)
        if (slot) s.edges.set(`${slot[0]}:${slot[1]}`, e)
      }
      s.last = point
      setDrawn([...s.edges.values()])
      return
    }
    stroke.current = null
    const edges = [...s.edges.values()]
    setDrawn([])
    if (edges.length) void run('walls.paint', { edges, on: !erase })
  }
  const ends = (edges: Edge[]) => (map ? edges.flatMap((e) => { const x = edgeEnds(map.grid, e[0], e[1], e[2]); return x ? [x] : [] }) : [])

  const row = map && (
    <>
      <ToolButton icon={<span className="move-kind-icon">◫</span>} label="Costs" text="Costs" on={kind === 'costs'} disabled={off}
        title="What tiles cost to move into: normal, double, blocked, or another cost" onClick={() => setKind('costs')} />
      <ToolButton icon={<span className="move-kind-icon">⛰</span>} label="Elevation" text="Elevation" on={kind === 'elevation'} disabled={off}
        title="Tiles' ground height: walking goes up or down a little at a time; climbing and flying more" onClick={() => setKind('elevation')} />
      <ToolButton icon={<span className="move-kind-icon">▮</span>} label="Walls" text="Walls" on={kind === 'walls'} disabled={off}
        title="Walls between tiles: nothing moves across them" onClick={() => setKind('walls')} />
      <Sep />
      {kind === 'costs' && (
        <>
          {COSTS.map(([value, label, hint]) => (
            <button key={String(value)} type="button" className={`map-tool with-text move-cost-pick cost-${value} ${cost === value ? 'on' : ''}`} aria-pressed={cost === value}
              title={off ? 'Pick a grid first' : hint} disabled={off} onClick={() => setCost(value)}>
              <span className="move-cost-swatch" />{label}
            </button>
          ))}
          <OtherCost cost={cost} disabled={off} onPick={setCost} />
          <BrushTools painter={painter} disabled={off} />
        </>
      )}
      {kind === 'elevation' && (
        <>
          <label className="inline move-elevation">Height
            <input type="number" step={step} value={height} aria-label="Elevation to paint" onChange={(e) => setHeight(Number(e.target.value) || 0)} />
            <span className="muted small">{map.grid.unit || 'units'}</span>
          </label>
          <button type="button" className="small" title="Paint 0: back to the ground" onClick={() => setHeight(0)}>0</button>
          <BrushTools painter={painter} disabled={off} />
          <Sep />
          <span className="map-tool-hint">A blocked tile's elevation is its height: flyers above it pass (0: unbounded).</span>
        </>
      )}
      {kind === 'walls' && (
        <>
          <ToolButton icon={<span className="move-kind-icon">✎</span>} label="Draw" text="Draw" on={!erase} onClick={() => setErase(false)}
            title="Drag across the line between two tiles, or along the grid's lines for a long wall" />
          <ToolButton icon={<span className="move-kind-icon">⌫</span>} label="Erase" text="Erase" on={erase} onClick={() => setErase(true)}
            title="Drag over walls to take them away" />
          <button type="button" className="small" title="Every painted boundary (walls, fences, hedges, cliffs) becomes a wall"
            onClick={() => void run('walls.from_paint')}>From the painting</button>
          {(map.walls?.length ?? 0) > 0 && <span className="muted small">{map.walls!.length} {map.walls!.length === 1 ? 'wall' : 'walls'}</span>}
        </>
      )}
      <Sep />
      <span className="map-tool-hint">Planned moves follow these, by the Saga template's movement rules.</span>
    </>
  )
  const overlay = { costs: true, walls: true, elevations: true }
  const mapProps: Partial<MapViewProps> = !active || off ? {}
    : kind === 'walls'
      ? { onTile: onEdge, overlay: { ...overlay, preview: { tiles: [], edges: ends(drawn.length ? drawn : hoverEdge ? [hoverEdge] : []), tone: erase ? 'unknown' : 'select' } } }
      : { onTile: painter.onTile, overlay: { ...overlay, preview: { tiles: painter.hover, tone: kind === 'elevation' ? 'known' : cost === 'x' ? 'unknown' : cost === 1 ? 'visible' : 'known' } } }
  return { row, mapProps, armed: !off }
}
