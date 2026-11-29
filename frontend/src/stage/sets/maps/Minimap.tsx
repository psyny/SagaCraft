/**
 * The map Set's minimap (plan 64), toggled from its zoom toolbar (by Ping): the whole map as this viewer sees it
 * (maps/minimap.ts: made offscreen and cached), a dot per creature's token in its group's colour (its player's when
 * in no group), and the box of what the Set shows now. Click or drag on it to look there. It sits over the toolbar
 * (under it when the toolbar is at the top of the screen).
 *
 * On the tactical map (plan 68) it's the board from above in the tactical map's colours (what moving in costs, the
 * fog, the highlight; Radar: black tiles outlined in them), drawn here from the map, and the ground the 3D camera sees;
 * a click or drag moves the camera there (its angle and zoom kept: the caller's `onLook`).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { LocationMap, MapToken, TacticalStyle } from '../../../api/types'
import { useMinimap } from '../../../maps/minimap'
import { tokenShape } from '../../../maps/MapTokens'
import { buildBoard } from '../../../maps/tactical/board'

/** The minimap's longest side on screen (px). */
const SIDE = 220

/** Pure: a token's dot colour: its group's, else its own border's (a player's), else a neutral one. */
export function dotColor(t: Pick<MapToken, 'group_color' | 'color'>): string {
  return t.group_color || (t.color && t.color !== '#000000' && t.color !== '#ffffff' ? t.color : '#cfc7b4')
}

/** The tactical map's minimap (plan 68): how the board is drawn, and the 3D camera's view (map px). */
export interface TacticalMinimap {
  fog: Uint8Array | null
  dm: boolean
  look: TacticalStyle
  /** The ground the camera sees (four corners) and its centre. */
  camera: { quad: [number, number][]; center: [number, number] } | null
}

/** The board from above, in its colours, on a canvas `scale` px per map px. */
function TacticalPicture({ map, tactical, width, height }: { map: LocationMap; tactical: TacticalMinimap; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const board = useMemo(() => buildBoard(map, tactical.fog, tactical.dm),
    [map.grid, map.moves, map.elevation, map.walls, map.regions, map.highlight, map.tactical, map.movement, tactical.fog, tactical.dm]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(width * ratio)
    c.height = Math.round(height * ratio)
    const k = (c.width / map.size[0]) * (map.grid.size || 1) // world (a tile is 1) to canvas px
    ctx.fillStyle = tactical.look === 'radar' ? '#040506' : '#17141c'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.lineJoin = 'round'
    for (const tile of board.tiles) {
      ctx.beginPath()
      tile.corners.forEach(([x, z], i) => {
        const px = (tile.x + (x - tile.x) * 0.94) * k, py = (tile.z + (z - tile.z) * 0.94) * k
        if (i) ctx.lineTo(px, py)
        else ctx.moveTo(px, py)
      })
      ctx.closePath()
      if (tactical.look === 'radar') {
        ctx.fillStyle = '#050505'
        ctx.fill()
        ctx.strokeStyle = tile.color
        ctx.lineWidth = Math.max(1, k * 0.08)
        ctx.stroke()
      } else {
        ctx.fillStyle = tile.color
        ctx.fill()
      }
    }
    // Walls: dark strokes on their edges
    ctx.strokeStyle = tactical.look === 'radar' ? '#b4aca3' : '#3a332d'
    ctx.lineWidth = Math.max(1.5, k * 0.14)
    for (const w of board.walls) {
      ctx.beginPath()
      ctx.moveTo(w.a[0] * k, w.a[1] * k)
      ctx.lineTo(w.b[0] * k, w.b[1] * k)
      ctx.stroke()
    }
  }, [board, tactical.look, width, height, map.size, map.grid.size])
  return <canvas ref={canvas} className="map-minimap-board" />
}

export default function Minimap({ map, view, onLook, tactical }: {
  map: LocationMap
  /** What the Set shows now, in map px (none on the tactical map: `tactical.camera` instead). */
  view: { x: number; y: number; w: number; h: number } | null
  /** Look at a point of the map (0..1 of its width and height). */
  onLook?: (cx: number, cy: number) => void
  /** The tactical map's (plan 68): the board from above and the camera's view, instead of the picture and the box. */
  tactical?: TacticalMinimap | null
}) {
  const url = useMinimap(map, !tactical)
  const [w, h] = map.size
  const k = SIDE / Math.max(w, h)
  const width = Math.round(w * k), height = Math.round(h * k)
  const box = useRef<HTMLDivElement>(null)
  // Over the toolbar, or under it near the screen's top
  const [below, setBelow] = useState(false)
  useLayoutEffect(() => {
    const bar = box.current?.closest('.set-toolbar')?.getBoundingClientRect()
    if (bar) setBelow(bar.top < height + 24)
  })
  const dragging = useRef(false)
  const look = (e: ReactPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    onLook?.(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)))
  }
  const creatures = (map.tokens ?? []).filter((t) => t.kind !== 'item')
  const dot = Math.max(w, h) / SIDE
  const camera = tactical?.camera
  return (
    <div ref={box} className={`map-minimap ${below ? 'below' : ''} ${onLook ? '' : 'still'} ${tactical ? 'tactical' : ''}`} data-interactive style={{ width, height }}
      onPointerDown={(e) => { e.stopPropagation(); dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); look(e) }}
      onPointerMove={(e) => dragging.current && look(e)} onPointerUp={() => { dragging.current = false }}>
      {tactical ? <TacticalPicture map={map} tactical={tactical} width={width} height={height} />
        : url ? <img src={url} alt="" draggable={false} /> : <span className="map-minimap-wait muted small">Drawing the map…</span>}
      <svg viewBox={`0 0 ${w} ${h}`} width={width} height={height} aria-hidden>
        {creatures.map((t) => {
          const s = tokenShape(map.grid, t.tile, t.size)
          return <circle key={t.id} cx={s.cx} cy={s.cy} r={dot * (3.2 + Math.min(4, t.size - 1))} fill={dotColor(t)} className="map-minimap-dot" style={{ strokeWidth: dot * 0.9 }} />
        })}
        {view && <rect x={view.x} y={view.y} width={view.w} height={view.h} className="map-minimap-view" style={{ strokeWidth: dot * 1.4 }} />}
        {camera && (
          <>
            <polygon points={camera.quad.map(([x, y]) => `${x},${y}`).join(' ')} className="map-minimap-view" style={{ strokeWidth: dot * 1.4 }} />
            <circle cx={camera.center[0]} cy={camera.center[1]} r={dot * 2.6} className="map-minimap-center" />
          </>
        )}
      </svg>
    </div>
  )
}
