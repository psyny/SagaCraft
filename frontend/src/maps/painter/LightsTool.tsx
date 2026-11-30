import { useRef, useState } from 'react'
import type { LightAnimation, LocationMap, PaintLight } from '../../api/types'
import { inGrid, tileCenter } from '../geometry'
import type { MapViewProps } from '../MapView'
import type { MapCommand } from '../useLocationMap'
import { ArrowIcon, BinIcon, EraserIcon, MoveIcon, SunIcon } from '../toolbar/icons'
import { ColorTool, Sep, SliderTool, ToolButton } from '../toolbar/widgets'
import { LIGHT_PRESETS } from './lighting'

const LABELS: Record<LightAnimation, string> = {
  steady: 'Steady', fireplace: 'Fireplace', torch: 'Torch', unstable: 'Unstable fixture', siren: 'Siren',
}
type Options = Pick<PaintLight, 'radius' | 'colors' | 'animation' | 'phase'>
type Mode = 'place' | 'select' | 'move' | 'erase'
const defaults: Options = { radius: 4, colors: ['#ffd99b', '#e78e4a', '#685053'], animation: 'steady', phase: 0 }

export function useLightsTool({ map, run, active }: { map: LocationMap | null; run: MapCommand; active: boolean }) {
  const available = map?.painter?.style === 'painterly_fantasy' && map.painter.kind === 'local'
  const [mode, setMode] = useState<Mode>('place')
  const [draft, setDraft] = useState<Options>(defaults)
  const [pick, setPick] = useState<{ scope: string; id: string } | null>(null)
  const [previewRadius, setPreviewRadius] = useState<number | null>(null)
  const moves = useRef<Promise<LocationMap | null>>(Promise.resolve(null))
  const scope = `${map?.location.id}:${map?.layer}`
  const selected = pick?.scope === scope ? map?.light_markers?.find((light) => light.id === pick.id) : undefined
  const editing = mode === 'select' || mode === 'move'
  const options = editing ? selected : mode === 'place' ? draft : undefined
  const save = (light: Partial<PaintLight>) => run('paint.light.save', { light })

  const change = (fields: Partial<Options>) => {
    if (editing && selected) void save({ id: selected.id, ...fields })
    if (mode === 'place') setDraft((current) => ({ ...current, ...fields }))
  }
  const onLight = (light: PaintLight) => {
    if (mode === 'erase') {
      void run('paint.light.delete', { id: light.id })
      return
    }
    setPick({ scope, id: light.id })
    setMode('select')
  }
  const onTile: NonNullable<MapViewProps['onTile']> = (phase, tile, point, event) => {
    if (!map || phase !== 'down' || event.button !== 0 || !inGrid(map.grid, tile)) return
    const [x, y] = tileCenter(map.grid, ...tile)
    const offset: PaintLight['offset'] = [(point[0] - x) / map.grid.size, (point[1] - y) / map.grid.size]
    if (mode === 'move' && selected) {
      const move = () => save({ id: selected.id, tile, offset })
      moves.current = moves.current.then(move, move)
    } else if (mode === 'place') {
      void save({ ...draft, tile, offset, name: draft.animation === 'steady' ? 'Light' : LABELS[draft.animation] })
    }
  }
  const moving = mode === 'move' && Boolean(selected)
  const armed = active && (mode === 'place' || moving)
  const mapProps: Partial<MapViewProps> = active && available ? {
    onLight,
    onTile: armed ? onTile : undefined,
    selectedLight: editing && selected ? { ...selected, radius: previewRadius ?? selected.radius } : undefined,
  } : {}
  const escape = () => {
    if (moving) { setMode('select'); return true }
    if (editing && selected) { setPick(null); return true }
    return false
  }
  const unit = map?.grid.unit_size || 1
  const row = active && available && (
    <>
      <ToolButton icon={<SunIcon />} label="Place light" text="Place" on={mode === 'place'} onClick={() => setMode('place')} />
      <ToolButton icon={<ArrowIcon />} label="Select light" text="Select" on={mode === 'select'} onClick={() => setMode('select')} />
      <ToolButton icon={<EraserIcon />} label="Erase light" text="Erase" on={mode === 'erase'} onClick={() => setMode('erase')} />
      {editing && selected && <>
        <ToolButton icon={<MoveIcon />} label="Move light" text="Move" on={moving} onClick={() => setMode(moving ? 'select' : 'move')} />
        <ToolButton icon={<SunIcon />} label={selected.on ? 'Turn light off' : 'Turn light on'} text={selected.on ? 'On' : 'Off'}
          on={selected.on} onClick={() => void run('paint.light.set', { id: selected.id, on: !selected.on })} />
        <ToolButton icon={<BinIcon />} label="Delete light" onClick={() => void run('paint.light.delete', { id: selected.id })} />
      </>}
      {options && <>
        <Sep />
        <SliderTool label="Radius" value={Number((options.radius * unit).toFixed(2))} min={unit * .5} max={unit * 20}
          step={unit * .5} unit={` ${map?.grid.unit ?? 'tiles'}`} onDraft={(v) => setPreviewRadius(v === null ? null : v / unit)}
          onSave={(v) => change({ radius: v / unit })} />
        <select className="small" aria-label="Light animation" value={options.animation}
          onChange={(e) => change({ animation: e.target.value as LightAnimation })}>
          {LIGHT_PRESETS.map((preset) => <option key={preset} value={preset}>{LABELS[preset]}</option>)}
        </select>
        {options.animation === 'siren' && <select className="small" aria-label="Siren phase" value={options.phase}
          onChange={(e) => change({ phase: e.target.value === '1' ? 1 : 0 })}>
          <option value={0}>Phase A</option><option value={1}>Phase B</option>
        </select>}
        {(['Spot', 'Falloff', 'Ambient'] as const).map((label, index) => (
          <ColorTool key={label} label={label} value={options.colors[index]} onChange={(color) => {
            const colors: PaintLight['colors'] = [...options.colors]
            colors[index] = color
            change({ colors })
          }} />
        ))}
      </>}
      {moving && <span className="map-tool-hint">Click the light’s new position</span>}
      {mode === 'erase' && <span className="map-tool-hint">Click a light marker to erase it</span>}
    </>
  )
  return { available, mapProps, row, armed, escape }
}
