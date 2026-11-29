/**
 * The map's tactical map settings (plan 66, the map editor's Tactical tab): how tall heights stand on the 3D board
 * (the terrain's and tokens' elevation, ×0.25 to ×4) and how deep difficult terrain sinks (0 to 30% of a tile, not
 * scaled by the height). Previewed live on the editor's 3D view, saved when released. The look (Army board or Radar) is
 * the Saga template's, per kind of map.
 */
import { useEffect, useRef, useState } from 'react'
import type { LocationMap } from '../../api/types'
import { DEFAULT_DEPTH, DEFAULT_HEIGHT_SCALE } from '../tactical/board'
import type { MapCommand } from '../useLocationMap'

type Field = 'height_scale' | 'depth'

function TacticalSlider({ map, setMap, run, field, label, min, max, step, show }: {
  map: LocationMap
  setMap: (map: LocationMap) => void
  run: MapCommand
  field: Field
  label: string
  min: number
  max: number
  step: number
  show: (value: number) => string
}) {
  const saved = map.tactical?.[field] ?? (field === 'depth' ? DEFAULT_DEPTH : DEFAULT_HEIGHT_SCALE)
  const [value, setValue] = useState(saved)
  const start = useRef<number | null>(null)
  useEffect(() => setValue(saved), [saved])
  const commit = () => {
    if (start.current !== null && value !== start.current) void run('tactical.set', { changes: { [field]: value } })
    start.current = null
  }
  return (
    <label className="slider">
      <span className="slider-head">{label} <span className="muted">{show(value)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => {
          if (start.current === null) start.current = saved
          const next = Number(e.target.value)
          setValue(next)
          setMap({ ...map, tactical: { style: map.tactical?.style ?? 'board', ...map.tactical, [field]: next } })
        }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </label>
  )
}

export function TacticalPanel({ map, run, setMap }: { map: LocationMap; run: MapCommand; setMap: (map: LocationMap) => void }) {
  return (
    <div className="tool-panel">
      <div className="tool-head"><strong>Tactical map</strong></div>
      <TacticalSlider map={map} setMap={setMap} run={run} field="height_scale" label="Height scale" min={0.25} max={4} step={0.25}
        show={(v) => `×${v}`} />
      <p className="muted small">How tall the terrain's heights and tokens' elevation stand on the 3D board (×1: true to the map's units).</p>
      <TacticalSlider map={map} setMap={setMap} run={run} field="depth" label="Difficult terrain's depth" min={0} max={0.3} step={0.01}
        show={(v) => `${Math.round(v * 100)}% of a tile`} />
      <p className="muted small">Tiles costing more to move into (and active temporary effects) sink inside a rim. 0: flat.</p>
      <p className="muted small">The look (Army board or Radar) is the Saga template's: Template › Locations.</p>
    </div>
  )
}
