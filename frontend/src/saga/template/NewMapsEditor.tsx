/**
 * The Saga template's new maps' defaults (plan 94): Locations → New maps. The grid's two looks, as the map editor's grid
 * tool has them (on top of the map, over the terrain: shown, colour, opacity, line width, style, glow), and the tactical
 * map's look and height scale. A new location's map starts with them; maps that exist keep theirs. Choices save at
 * once, sliders when released (`maps.set`).
 */
import { useEffect, useRef, useState } from 'react'
import type { GridMode, GridStyle, GridTerrainLook, NewMapLooks, TacticalStyle } from '../../api/types'
import ColorPicker from '../../components/ColorPicker'
import Segmented from '../../components/Segmented'

type LookKey = 'top' | 'terrain'
type Changes = { grid?: Record<string, unknown>; tactical?: Record<string, unknown> }

/** A slider shown as it moves, saved once released. */
function Slider({ label, value, min, max, step, unit = '', format, onSave }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string
  format?: (v: number) => string; onSave: (v: number) => void
}) {
  const [shown, setShown] = useState(value)
  const moved = useRef(false)
  useEffect(() => setShown(value), [value])
  const commit = () => {
    if (moved.current && shown !== value) onSave(shown)
    moved.current = false
  }
  return (
    <label className="slider">
      <span className="slider-head">{label} <span className="muted">{format ? format(shown) : `${shown}${unit}`}</span></span>
      <input type="range" min={min} max={max} step={step} value={shown} aria-label={label}
        onChange={(e) => { moved.current = true; setShown(Number((Math.round(Number(e.target.value) / step) * step).toFixed(3))) }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </label>
  )
}

export default function NewMapsEditor({ looks, onSave }: { looks?: NewMapLooks; onSave: (changes: Changes) => void }) {
  const [tab, setTab] = useState<LookKey>('top')
  if (!looks) return <p className="muted">Loading…</p>
  const grid = looks.grid
  const look: GridTerrainLook = tab === 'top' ? { ...grid, on: grid.top !== false } : grid.terrain
  const setLook = (changes: Partial<GridTerrainLook>) => {
    if (tab === 'top') {
      const { on, ...rest } = changes
      onSave({ grid: { ...rest, ...(on === undefined ? {} : { top: on }) } })
    } else onSave({ grid: { terrain: changes } })
  }
  const tactical = looks.tactical
  return (
    <div className="tpl-new-maps">
      <p className="muted">What a new location's map starts with. Maps that exist keep their own; each map's editor changes
        its own (Grid, Tactical).</p>
      <section className="tpl-col">
        <h3>Grid lines</h3>
        <Segmented<LookKey> value={tab} options={[['top', 'On top of the map'], ['terrain', 'Over the terrain']]} onChange={setTab} />
        <label className="check">
          <input type="checkbox" checked={look.on} onChange={(e) => setLook({ on: e.target.checked })} /> Show
        </label>
        <span className="muted small">{tab === 'top' ? 'Over everything: the painting’s scenery, walls and features, and the pictures.'
          : 'On the painted ground and routes, under scenery, walls and features.'}</span>
        <div className="field">
          <span className="field-label">Colour</span>
          <Segmented<GridMode> value={look.mode} options={[['color', 'A color'], ['contrast', 'Contrast'], ['inverse', 'Inverse']]}
            onChange={(mode) => setLook({ mode })} />
          {look.mode === 'color' && <ColorPicker label="Grid color" value={look.color} onChange={(color) => setLook({ color })} />}
        </div>
        <Slider key={`${tab}-opacity`} label="Opacity" value={look.opacity} min={0} max={1} step={0.05}
          format={(v) => v.toFixed(2)} onSave={(opacity) => setLook({ opacity })} />
        <Slider key={`${tab}-line`} label="Line width" value={look.line} min={0} max={2} step={0.1} unit=" px"
          onSave={(line) => setLook({ line })} />
        <div className="field">
          <span className="field-label">Style</span>
          <Segmented<GridStyle> value={look.style ?? 'solid'} options={[['solid', 'Solid'], ['dot', 'Dots'], ['crosshair', 'Crosshairs']]}
            onChange={(style) => setLook({ style })} />
        </div>
        <Slider key={`${tab}-glow`} label="Glow" value={look.glow ?? 0} min={0} max={24} step={1} unit=" px" onSave={(glow) => setLook({ glow })} />
        {(look.glow ?? 0) > 0 && (
          <>
            <ColorPicker label="Glow color" value={look.glow_color ?? '#6cc9e0'} onChange={(glow_color) => setLook({ glow_color })} />
            <Slider key={`${tab}-glow-opacity`} label="Glow opacity" value={look.glow_opacity ?? 0.6} min={0} max={1} step={0.05}
              format={(v) => v.toFixed(2)} onSave={(glow_opacity) => setLook({ glow_opacity })} />
          </>
        )}
      </section>
      <section className="tpl-col">
        <h3>Tactical map</h3>
        <div className="field">
          <span className="field-label">Look</span>
          <Segmented<TacticalStyle> value={tactical.style} options={[['board', 'Board'], ['radar', 'Radar']]}
            onChange={(style) => onSave({ tactical: { style } })} />
        </div>
        <Slider label="Height scale" value={tactical.height_scale ?? 0.2} min={0.1} max={4} step={0.1}
          format={(v) => `×${Math.round(v * 10) / 10}`} onSave={(height_scale) => onSave({ tactical: { height_scale } })} />
      </section>
    </div>
  )
}
