/**
 * A location's map with the DM's tools (plans 45, 47). Over the map, the map tools bar (maps/toolbar: Selection, Fog,
 * Links, Tokens, Paths, Regions, Labels, and the editor's own: Images, Terrain, Roads & rivers, Landmarks; then the open
 * tool's row), the same as on a map Set. The side panel holds the whole map's tabs: Details (the location page's form,
 * and the map painting's settings), Grid (with the fog of war on or off), Background, Layers and Tactical (plan 66: the
 * 3D board's settings; the bar's Tactical button previews it, its tools left out meanwhile). Map Sets open it in a
 * modal on the layer they show.
 * Players get the map read-only (MapViewer).
 */
import { EchoSelect } from '../components/EchoControls'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../api'
import type { LocationMap, MapLink, PaintStyleSummary } from '../api/types'
import Modal from '../components/Modal'
import Segmented from '../components/Segmented'
import { fogFromString } from './geometry'
import MapView, { ScaleLegend } from './MapView'
import { GridPanel } from './tools/GridTool'
import { BackgroundPanel, LayerPicker, LayersPanel } from './tools/LayersTool'
import { defaultFogGroups, fogFor } from './tools/FogTool'
import { MapToolButtons, MapToolRow, useMapTools } from './toolbar/MapTools'
import { ArrowIcon, MoveIcon, TacticalIcon } from './toolbar/icons'
import { TacticalPanel } from './tools/TacticalTool'
import { useOptionalSaga } from '../saga/SagaContext'
import { ToolButton } from './toolbar/widgets'
import { useLocationMap, type MapCommand } from './useLocationMap'
import { UndoGlyph } from '../stage/StageControls'

export type MapPanelTab = 'details' | 'grid' | 'background' | 'layers' | 'tactical'

const TAB_LABELS: Record<MapPanelTab, string> = { details: 'Details', grid: 'Grid', background: 'Background', layers: 'Layers', tactical: 'Tactical' }

// three.js is big: the tactical preview loads when first shown (plan 66)
const TacticalView = lazy(() => import('./tactical/TacticalView'))

interface Props {
  sagaId: number
  locationId: number
  /** The side panel's tabs (the location page adds Details). */
  tabs?: MapPanelTab[]
  initial?: MapPanelTab
  /** The Details tab's content (the location's form). */
  details?: ReactNode
  /** Suggested resources to link (sub-locations). */
  favorites?: number[]
  /** The layer to start on (a Map Set's shown one). */
  layer?: string | null
  onOpenLink?: (link: MapLink) => void
}

export default function MapEditor({ sagaId, locationId, tabs = ['details', 'grid', 'background', 'layers', 'tactical'], initial, details, favorites, layer, onOpenLink }: Props) {
  const { map, setMap, run, error, setError, setLayer, layer: shownLayer } = useLocationMap(sagaId, locationId, layer)
  const [section, setSection] = useState<MapPanelTab>(initial ?? tabs[0])
  const tools = useMapTools({ map, run, setMap, enabled: Boolean(map), favorites, onOpenLink })
  // Selection: look around (drag pans), or Move (drag tokens)
  const [moving, setMoving] = useState(false)
  const selectionProps = tools.tool !== 'select' || !moving ? {}
    : { overlay: { tokens: { onMove: (t: { id: string }, tile: [number, number]) => void run('tokens.move', { id: t.id, tile }) } } }
  const mapProps = tools.tool === 'select' ? selectionProps : tools.mapProps
  // The tactical map's preview (plan 66): the 3D board in place of the map, its tools left out; the Tactical tab opens it
  const [preview, setPreview] = useState(false)
  const pick = (tab: MapPanelTab) => { setSection(tab); if (tab === 'tactical') setPreview(true) }
  useEffect(() => { if (preview && tools.tool !== 'select') tools.setTool('select') }, [preview]) // eslint-disable-line react-hooks/exhaustive-deps
  const me = useOptionalSaga()?.saga.me
  const area = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = area.current
    if (!el || !preview) return
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [preview])
  // Plan 75: the map's own undo stack (every edit here, even opened from a Stage): ↶ ↷, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z
  const [undoNote, setUndoNote] = useState<string | null>(null)
  useEffect(() => {
    if (!undoNote) return
    const timer = window.setTimeout(() => setUndoNote(null), 6000)
    return () => window.clearTimeout(timer)
  }, [undoNote])
  const undoStep = async (again: boolean) => {
    if (!map || !(again ? map.undo?.redo : map.undo?.undo)) return
    try {
      const result = again ? await api.redoMap(sagaId, locationId, shownLayer) : await api.undoMap(sagaId, locationId, shownLayer)
      setMap(result.map)
      setUndoNote(`${again ? 'Redone' : 'Undone'}: ${again ? result.redone : result.undone}${result.kept.length ? ` (${result.kept.join('; ')})` : ''}`)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const undoRef = useRef(undoStep)
  undoRef.current = undoStep
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      void undoRef.current(key === 'y' || e.shiftKey)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const undoButtons = map && (
    <span className="map-editor-undo">
      <button type="button" className="small icon-button" aria-label="Undo" disabled={!map.undo?.undo}
        title={map.undo?.undo ? `Undo: ${map.undo.undo.label} (Ctrl+Z)` : 'Nothing to undo'} onClick={() => void undoStep(false)}><UndoGlyph size={15} /></button>
      <button type="button" className="small icon-button" aria-label="Redo" disabled={!map.undo?.redo}
        title={map.undo?.redo ? `Redo: ${map.undo.redo.label} (Ctrl+Shift+Z)` : 'Nothing to redo'} onClick={() => void undoStep(true)}><UndoGlyph redo size={15} /></button>
      {undoNote && <span className="muted small map-editor-undo-note" role="status">{undoNote}</span>}
    </span>
  )
  const previewButton = (
    <ToolButton icon={<TacticalIcon />} label="Tactical preview" text="Tactical" on={preview}
      title={preview ? 'The tactical map (3D) as players will see it: click for the map and its tools' : 'Preview the tactical map (3D)'}
      onClick={() => setPreview(!preview)} />
  )

  return (
    <div className="map-editor">
      <div className="map-editor-main">
        <div className="map-editor-bar" role="toolbar" aria-label="Map tools">
          {undoButtons}
          {!preview && <MapToolButtons tools={tools} />}
          {previewButton}
          {preview && <span className="muted small">Drag to turn, right-drag to move, wheel to zoom. Settings: the Tactical tab.</span>}
        </div>
        {!preview && <div className="map-editor-bar tool-row" role="toolbar" aria-label="The tool's options">
          <MapToolRow tools={tools} selection={(
            <>
              <ToolButton icon={<ArrowIcon />} label="Select" text="Select" title="Look around: drag the map" on={!moving} onClick={() => setMoving(false)} />
              <ToolButton icon={<MoveIcon />} label="Move tokens" text="Move" title="Drag tokens; they snap to tiles" on={moving} onClick={() => setMoving(true)} />
            </>
          )} />
        </div>}
        <div className="map-editor-map" ref={area}>
          {map && preview ? (
            <Suspense fallback={<div className="page-message">Loading the tactical map…</div>}>
              {size.w > 0 && (
                <TacticalView map={map} fog={tools.fog.fog} dm width={size.w} height={size.h} look={map.tactical?.style ?? 'board'}
                  aa={Boolean(me?.tactical_aa)} shadows={Boolean(me?.tactical_shadows)} />
              )}
            </Suspense>
          ) : map ? (
            <MapView map={map} fog={tools.fog.fog} display="flat" seeThrough={0} paintable {...mapProps}
              onEffect={(effect) => void run('paint.effect.set', { tile: effect.tile, on: !effect.on })}
              onLight={tools.tool === 'lights' ? tools.mapProps.onLight : (light) => void run('paint.light.set', { id: light.id, on: !light.on })}
              onDoor={tools.tool === 'select' ? (door) => void run('paint.door.set', { edge: door.edge, open: !door.open }) : undefined}>
              <ScaleLegend map={map} />
            </MapView>
          ) : <div className="page-message">{error || 'Loading the map…'}</div>}
        </div>
      </div>
      <aside className="map-editor-panel">
        <div className="tool-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t} role="tab" aria-selected={t === section} className={`tool-tab ${t === section ? 'on' : ''}`} onClick={() => pick(t)}>
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
        {error && map && <div className="error" onClick={() => setError('')}>{error}</div>}
        <div className="tool-body">
          {section === 'details' && (
            <>
              {details}
              {map && <PainterPanel map={map} run={run} />}
              {map && <DownloadPanel sagaId={sagaId} map={map} />}
            </>
          )}
          {map && section === 'grid' && <GridPanel map={map} run={run} setMap={setMap} />}
          {map && section === 'background' && <BackgroundPanel map={map} run={run} />}
          {map && section === 'tactical' && <TacticalPanel map={map} run={run} setMap={setMap} />}
          {map && section === 'layers' && (
            <>
              <LayersPanel map={map} run={run} onPick={setLayer} editable />
              <p className="muted small">The picked layer's pictures and painting: the Images, Terrain, Roads & rivers and Landmarks tools over the map.</p>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}

/** The Details tab's painting settings (plans 47-49): the painter's style, the kind of map. */
function PainterPanel({ map, run }: { map: LocationMap; run: MapCommand }) {
  const settings = map.painter ?? { style: 'storybook', kind: 'world', animated: false }
  const set = (changes: Record<string, unknown>) => void run('painter.set', { changes })
  // The styles (a folder each on the server: plan 48)
  const [styles, setStyles] = useState<PaintStyleSummary[]>([])
  useEffect(() => { api.paintStyles().then((r) => setStyles(r.styles)).catch(() => undefined) }, [])
  const choices = styles.filter((style) => style.map_kind === settings.kind)
  const legacy = settings.style === 'storybook_legacy'
  return (
    <div className="tool-panel painter-panel">
      <div className="tool-head"><strong>Map painting</strong></div>
      <label>Map type
        <EchoSelect value={settings.kind} onChange={(picked) => set({ kind: picked })}>
          <option value="world">World map</option>
          <option value="local">Local map</option>
        </EchoSelect>
      </label>
      <label>Style
        <EchoSelect value={settings.style} disabled={legacy || choices.length <= 1} onChange={(picked) => set({ style: picked })}>
          {!choices.some((style) => style.key === settings.style) &&
            <option value={settings.style}>{legacy ? 'Storybook (legacy)' : settings.style === 'painterly_fantasy' ? 'Painterly Fantasy' : settings.style}</option>}
          {choices.map((st) => (
            <option key={st.key} value={st.key} title={st.description}>{st.name}{st.wip ? ' (WIP)' : ''}</option>
          ))}
        </EchoSelect>
      </label>
      {legacy && <p className="muted small">This map still uses brushes from the legacy catalog.</p>}
      <p className="muted small">Paint with the Terrain, Routes, Boundaries, Scenery, Effects and Features tools; pictures lie over the
        painting. Animation is each user's choice on their device (User page).</p>
    </div>
  )
}

/** The Details tab's download (plans 52, 54): one button, a window with its options (resolution, PNG or PDF, the
 *  players' fog or none, the grid or none), always as the players see it and without the weather. */
function DownloadPanel({ sagaId, map }: { sagaId: number; map: LocationMap }) {
  const [open, setOpen] = useState(false)
  const [side, setSide] = useState('2048')
  const [format, setFormat] = useState<'png' | 'pdf'>('png')
  const [fog, setFog] = useState<'fog' | 'clear'>('fog')
  const [grid, setGrid] = useState<'grid' | 'none'>(map.grid.type === 'none' ? 'none' : 'grid')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [w, h] = map.size
  const sizeOf = (s: number) => {
    const k = s / Math.max(w, h)
    return `${Math.round(w * k)} × ${Math.round(h * k)} px`
  }
  const download = async () => {
    setBusy(true)
    setError('')
    try {
      const { downloadMap } = await import('./download')
      await downloadMap(sagaId, map.location.id, map.layer, map.location.name ?? 'map',
        { side: Number(side), format, fog: fog === 'fog', grid: grid === 'grid' })
      setOpen(false)
    } catch (e) {
      setError((e as Error).message || 'The map could not be drawn')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="tool-panel">
      <div className="tool-head"><strong>Download the map</strong></div>
      <button onClick={() => { setError(''); setOpen(true) }}>Download…</button>
      <Modal open={open} title="Download the map" onClose={() => !busy && setOpen(false)}>
        <div className="download-options">
          <p className="muted small">As the players see it (what's shared with them), without the weather.</p>
          <div className="field">
            <span className="field-label">Resolution</span>
            <Segmented<string> value={side} onChange={setSide}
              options={[['1024', 'Small'], ['2048', 'Medium'], ['4096', 'Large']]} />
            <span className="muted small">{sizeOf(Number(side))}</span>
          </div>
          <div className="field">
            <span className="field-label">Format</span>
            <Segmented<'png' | 'pdf'> value={format} options={[['png', 'PNG'], ['pdf', 'PDF (A4)']]} onChange={setFormat} />
          </div>
          <div className="field">
            <span className="field-label">Fog of war</span>
            <Segmented<'fog' | 'clear'> value={fog} options={[['fog', "The players' fog"], ['clear', 'No fog']]} onChange={setFog} />
          </div>
          <div className="field">
            <span className="field-label">Grid</span>
            <Segmented<'grid' | 'none'> value={grid} options={[['grid', 'Grid'], ['none', 'No grid']]} onChange={setGrid} />
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="row end">
            <button onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
            <button className="primary" onClick={() => void download()} disabled={busy}>{busy ? 'Preparing…' : 'Download'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

/**
 * A location's map as this member may see it, read-only: their fog (immersive by default), the paths
 * shared with them, and the resources on tiles they know (a click opens them).
 */
export function MapViewer({ sagaId, locationId, onLinkClick, display = 'soft' }: {
  sagaId: number
  locationId: number
  onLinkClick?: (link: MapLink) => void
  display?: 'flat' | 'soft'
}) {
  const { map, error, setLayer } = useLocationMap(sagaId, locationId)
  if (!map) return <div className="page-message">{error || 'Loading the map…'}</div>
  // Players get their own fog; the DM sees the players' (the map shows through)
  const fog = map.fog.states ? fogFromString(map.fog.states) : fogFor(map, defaultFogGroups(map))
  return (
    <MapView map={map} fog={fog} display={display} seeThrough={map.images ? 0.45 : 0} onLinkClick={onLinkClick}>
      <ScaleLegend map={map} />
      {map.layers.length > 1 && <div className="map-layer-corner" onPointerDown={(e) => e.stopPropagation()}><LayerPicker map={map} onPick={setLayer} /></div>}
    </MapView>
  )
}
