/**
 * The map's tactical map settings (plans 66, 67, the map editor's Tactical tab): its look (Board: shaded blocks;
 * Radar: black blocks with coloured outlines) and how tall heights stand on the 3D board (the terrain's heights,
 * tokens' elevation and walls, ×0.1 to ×4, ×0.2 by default). Previewed live on the editor's 3D view, saved when
 * released (the look at once).
 */
import { useEffect, useRef, useState } from 'react'
import type { LocationMap, TacticalStyle } from '../../api/types'
import Segmented from '../../components/Segmented'
import { DEFAULT_HEIGHT_SCALE } from '../tactical/board'
import type { MapCommand } from '../useLocationMap'

export function TacticalPanel({ map, run, setMap }: { map: LocationMap; run: MapCommand; setMap: (map: LocationMap) => void }) {
  const style = map.tactical?.style ?? 'board'
  const saved = map.tactical?.height_scale ?? DEFAULT_HEIGHT_SCALE
  const [scale, setScale] = useState(saved)
  const start = useRef<number | null>(null)
  useEffect(() => setScale(saved), [saved])
  const commit = () => {
    if (start.current !== null && scale !== start.current) void run('tactical.set', { changes: { height_scale: scale } })
    start.current = null
  }
  return (
    <div className="tool-panel">
      <div className="tool-head"><strong>Tactical map</strong></div>
      <div className="field">
        <span className="field-label">Look</span>
        <Segmented<TacticalStyle> value={style} options={[['board', 'Board'], ['radar', 'Radar']]}
          onChange={(next) => void run('tactical.set', { changes: { style: next } })} />
        <span className="muted small">{style === 'board' ? 'Shaded blocks in what moving costs: white, yellow ×2, orange ×3, red ×4.'
          : 'Black blocks with outlines in those colours; pieces and walls with a contour.'}</span>
      </div>
      <label className="slider">
        <span className="slider-head">Height scale <span className="muted">×{Math.round(scale * 10) / 10}</span></span>
        <input type="range" min={0.1} max={4} step={0.1} value={scale} aria-label="Height scale"
          onChange={(e) => {
            if (start.current === null) start.current = saved
            const next = Math.round(Number(e.target.value) * 10) / 10
            setScale(next)
            setMap({ ...map, tactical: { ...map.tactical, style, height_scale: next } })
          }}
          onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      </label>
      <p className="muted small">How tall the terrain's heights, tokens' elevation and walls stand on the 3D board (×1: true to
        the map's units).</p>
    </div>
  )
}
