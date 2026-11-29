/**
 * The map Set's minimap (plan 64), toggled from its zoom toolbar (by Ping): the whole map as this viewer sees it
 * (maps/minimap.ts: made offscreen and cached), a dot per creature's token in its group's colour (its player's when
 * in no group), and the box of what the Set shows now. Click or drag on it to look there. It sits over the toolbar
 * (under it when the toolbar is at the top of the screen).
 */
import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { LocationMap, MapToken } from '../../../api/types'
import { useMinimap } from '../../../maps/minimap'
import { tokenShape } from '../../../maps/MapTokens'

/** The minimap's longest side on screen (px). */
const SIDE = 220

/** Pure: a token's dot colour: its group's, else its own border's (a player's), else a neutral one. */
export function dotColor(t: Pick<MapToken, 'group_color' | 'color'>): string {
  return t.group_color || (t.color && t.color !== '#000000' && t.color !== '#ffffff' ? t.color : '#cfc7b4')
}

export default function Minimap({ map, view, onLook }: {
  map: LocationMap
  /** What the Set shows now, in map px (none: the tactical map, plan 65, has its own camera). */
  view: { x: number; y: number; w: number; h: number } | null
  /** Look at a point of the map (0..1 of its width and height). */
  onLook?: (cx: number, cy: number) => void
}) {
  const url = useMinimap(map, true)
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
  return (
    <div ref={box} className={`map-minimap ${below ? 'below' : ''} ${onLook ? '' : 'still'}`} data-interactive style={{ width, height }}
      onPointerDown={(e) => { e.stopPropagation(); dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); look(e) }}
      onPointerMove={(e) => dragging.current && look(e)} onPointerUp={() => { dragging.current = false }}>
      {url ? <img src={url} alt="" draggable={false} /> : <span className="map-minimap-wait muted small">Drawing the map…</span>}
      <svg viewBox={`0 0 ${w} ${h}`} width={width} height={height} aria-hidden>
        {creatures.map((t) => {
          const s = tokenShape(map.grid, t.tile, t.size)
          return <circle key={t.id} cx={s.cx} cy={s.cy} r={dot * (3.2 + Math.min(4, t.size - 1))} fill={dotColor(t)} className="map-minimap-dot" style={{ strokeWidth: dot * 0.9 }} />
        })}
        {view && <rect x={view.x} y={view.y} width={view.w} height={view.h} className="map-minimap-view" style={{ strokeWidth: dot * 1.4 }} />}
      </svg>
    </div>
  )
}
