/**
 * The grid (the DM; maps are grid first, plan 46): none, square or hex; the tile size (previewed live, saved on
 * release); how many tiles across (X) and down (Y); the fog of war on or off (painted for the players with the Fog
 * tool); the tile's physical size; how lines look (contrast by default, a colour or inverse; opacity; width; style,
 * glow), for each of its two grids (plan 87): on top of the map, and over the painted terrain and routes (plan 61:
 * under the painting's scenery); with both shown, the top one only where something covers the terrain. The
 * pictures are placed and sized on the grid, never the other way round. Resizing keeps everything on its tile,
 * counted from the top left; tiles are added or dropped at the last ones.
 */
import { useEffect, useRef, useState } from 'react'
import type { GridLook, GridMode, GridStyle, GridTerrainLook, GridType, LocationMap, MapGrid } from '../../api/types'
import ColorPicker from '../../components/ColorPicker'
import Segmented from '../../components/Segmented'
import { hasPaint } from '../painter/data'
import type { MapCommand } from '../useLocationMap'

/** Which of the grid's two looks (plan 87): on top of the map (the grid's own fields), over the terrain. */
type LookKey = 'top' | 'terrain'

const TERRAIN_DEFAULT: GridTerrainLook = { on: false, color: '#ffffff', opacity: 0.5, mode: 'contrast', line: 0.5, style: 'solid', glow: 0, glow_color: '#6cc9e0', glow_opacity: 0.6 }

/** A look's settings as grid.set takes them (the terrain's inside `terrain`). */
const lookChanges = (look: LookKey, changes: Partial<GridTerrainLook>) => (look === 'top' ? changes : { terrain: changes })

/** A grid with a look's settings changed (previews). */
function withLook(grid: MapGrid, look: LookKey, changes: Partial<GridTerrainLook>): MapGrid {
  return look === 'top' ? { ...grid, ...changes } : { ...grid, terrain: { ...TERRAIN_DEFAULT, ...grid.terrain, ...changes } }
}

/** A slider previewed on the map while dragged, saved when released. */
function GridSlider({ map, setMap, run, field, label, min, max, step = 1, unit = '', look }: {
  map: LocationMap
  setMap: (map: LocationMap) => void
  run: MapCommand
  field: keyof MapGrid
  label: string
  min: number
  max: number
  step?: number
  unit?: string
  /** A look's setting (plan 87); none: the grid's own. */
  look?: LookKey
}) {
  const source = look === 'terrain' ? { ...TERRAIN_DEFAULT, ...map.grid.terrain } as Record<string, unknown> : map.grid as unknown as Record<string, unknown>
  const saved = Number(source[field] ?? 0)
  const [value, setValue] = useState(saved)
  const start = useRef<number | null>(null)
  useEffect(() => setValue(saved), [saved])
  const commit = () => {
    if (start.current !== null && value !== start.current) {
      void run('grid.set', { changes: look ? lookChanges(look, { [field]: value }) : { [field]: value } })
    }
    start.current = null
  }
  return (
    <label className="slider">
      <span className="slider-head">{label} <span className="muted">{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => {
          if (start.current === null) start.current = saved
          const next = Number(e.target.value)
          setValue(next)
          setMap({ ...map, grid: look ? withLook(map.grid, look, { [field]: next }) : { ...map.grid, [field]: next } })
        }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </label>
  )
}

export function GridPanel({ map, run, setMap }: { map: LocationMap; run: MapCommand; setMap: (map: LocationMap) => void }) {
  const grid = map.grid
  const set = (changes: Partial<MapGrid>) => void run('grid.set', { changes })
  // The grid's two looks (plan 87), one tab at a time: the one shown first (the top one when both or neither are)
  const topShown = grid.top !== false
  const terrainShown = Boolean(grid.terrain?.on)
  const [tab, setTab] = useState<LookKey>(!topShown && terrainShown ? 'terrain' : 'top')
  const look: GridLook = tab === 'top' ? grid : { ...TERRAIN_DEFAULT, ...grid.terrain }
  const shown = tab === 'top' ? topShown : terrainShown
  const setLook = (changes: Partial<GridTerrainLook>) => void run('grid.set', { changes: lookChanges(tab, changes) })
  const painted = hasPaint(map.paint)
  const hint = tab === 'top'
    ? !shown ? 'Hidden. Shown, it’s over everything: the painting’s scenery, walls and features, and the pictures.'
      : terrainShown && painted ? 'Over everything, but only where something covers the terrain (trees, walls, features, pictures): where the terrain shows, its own grid does.'
        : 'Over the whole map: the painting’s scenery, walls and features, and the pictures.'
    : !painted ? 'On the painted terrain: this map has no painting yet, so this grid shows on top when the top one is hidden.'
      : !shown ? 'Hidden. Shown, it’s on the painted ground and routes, under scenery, walls and features; with the top one shown too, that one shows only over them (a full grid here, a subtle one on top).'
        : 'On the painted ground and routes, under scenery, walls, effects and features. Highlights and tools stay on top.'
  const number = (field: 'cols' | 'rows', label: string) => (
    <label className="inline">{label}
      <input type="number" min={1} max={400} defaultValue={grid[field]} key={`${field}-${grid[field]}`}
        onBlur={(e) => Number(e.target.value) !== grid[field] && set({ [field]: Number(e.target.value) })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </label>
  )
  return (
    <div className="tool-panel">
      <div className="field">
        <span className="field-label">Grid</span>
        <Segmented<GridType> value={grid.type} options={[['square', 'Square'], ['hex', 'Hex'], ['none', 'None']]} onChange={(type) => set({ type })} />
      </div>
      {grid.type !== 'none' && (
        <>
          <GridSlider map={map} setMap={setMap} run={run} field="size" label="Tile size" min={8} max={400} unit=" px" />
          <div className="field">
            <span className="field-label">Tiles <span className="muted">{grid.cols} × {grid.rows}</span></span>
            <div className="grid-2">{number('cols', 'Tiles X')}{number('rows', 'Tiles Y')}</div>
          </div>
          <label className="check">
            <input type="checkbox" checked={map.fog.enabled} onChange={(e) => void run('fog.set', { enabled: e.target.checked })} />
            Fog of war <span className="muted small">(paint it for the players with the Fog tool over the map)</span>
          </label>
          <div className="field">
            <span className="field-label">One tile is</span>
            <div className="grid-2">
              <input type="number" min={0} step="any" defaultValue={grid.unit_size} key={`u-${grid.unit_size}`} aria-label="Physical size"
                onBlur={(e) => Number(e.target.value) !== grid.unit_size && set({ unit_size: Number(e.target.value) })} />
              <input defaultValue={grid.unit} key={`n-${grid.unit}`} aria-label="Unit" placeholder="ft, m, miles, days"
                onBlur={(e) => e.target.value !== grid.unit && set({ unit: e.target.value })} />
            </div>
          </div>
          <div className="field grid-looks">
            <span className="field-label">Lines</span>
            <Segmented<LookKey> value={tab} options={[['top', 'On top of the map'], ['terrain', 'Over the terrain']]} onChange={setTab} />
            <label className="check">
              <input type="checkbox" checked={shown} onChange={(e) => (tab === 'top' ? set({ top: e.target.checked }) : setLook({ on: e.target.checked }))} />
              Show
            </label>
            <span className="muted small">{hint}</span>
          </div>
          {shown && (
            <>
              <div className="field">
                <span className="field-label">Colour</span>
                <Segmented<GridMode> value={look.mode} options={[['color', 'A color'], ['contrast', 'Contrast'], ['inverse', 'Inverse']]} onChange={(mode) => setLook({ mode })} />
                {look.mode === 'color' && <ColorPicker label="Grid color" value={look.color} onChange={(color) => setLook({ color })} />}
                <span className="muted small">
                  {look.mode === 'contrast' ? 'Black or white at each pixel, against the map under it.' : look.mode === 'inverse' ? 'The inverse of the map’s colour at each pixel.' : ''}
                </span>
              </div>
              <GridSlider key={`${tab}-opacity`} map={map} setMap={setMap} run={run} look={tab} field="opacity" label="Opacity" min={0} max={1} step={0.05} />
              <GridSlider key={`${tab}-line`} map={map} setMap={setMap} run={run} look={tab} field="line" label="Line width" min={0} max={2} step={0.1} unit=" px" />
              <div className="field">
                <span className="field-label">Style</span>
                <Segmented<GridStyle> value={look.style ?? 'solid'} options={[['solid', 'Solid'], ['dot', 'Dots'], ['crosshair', 'Crosshairs']]} onChange={(style) => setLook({ style })} />
                <span className="muted small">
                  {look.style === 'dot' ? 'Only a dot where lines meet.' : look.style === 'crosshair' ? 'Only the ends of each side: "+" on squares, "Y" on hexes.' : ''}
                </span>
              </div>
              <div className="field">
                <span className="field-label">Glow</span>
                <GridSlider key={`${tab}-glow`} map={map} setMap={setMap} run={run} look={tab} field="glow" label="Glow" min={0} max={24} step={1} unit=" px" />
                {(look.glow ?? 0) > 0 && (
                  <>
                    <ColorPicker label="Glow color" value={look.glow_color ?? '#6cc9e0'} onChange={(glow_color) => setLook({ glow_color })} />
                    <GridSlider key={`${tab}-glow-opacity`} map={map} setMap={setMap} run={run} look={tab} field="glow_opacity" label="Glow opacity" min={0} max={1} step={0.05} />
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
