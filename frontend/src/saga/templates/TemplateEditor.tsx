import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import type {
  AttributeDef, BlockKind, CardMode, MarkSide, MarkStyle, DisplayModeKey, DisplayStyle, DisplayTemplate, Region, Resource, SheetLookSettings, SheetMode, SheetPreview, StandeeMode, TokenStyle, TemplateElement, ViewKey, BorderStyle, BorderWidth, VisualSettings,
} from '../../api/types'
import ColorPicker from '../../components/ColorPicker'
import IconField from '../conditions/IconField'
import Segmented from '../../components/Segmented'
import CreatureCard from '../../stage/sets/actorsScene/CreatureCard'
import { cardSize, STANDEE_DEFAULT_RATIO } from '../../stage/sets/actorsScene/layout'
import { StandeeFigure, StandeeInfo, useStandeeRatios } from '../../stage/sets/actorsScene/Standee'
import type { Card } from '../../stage/sets/actorsScene/types'
import { SheetView } from '../sheet/CharacterSheet'
import { PrintPages } from '../sheet/SheetPages'
import { useSaga } from '../SagaContext'
import SvgPicture from '../../components/SvgPicture'
import { tokenPictureRadius, TokenRing } from '../../components/Token'
import { BORDER_STYLES, BORDER_WIDTHS, SIMPLE_BORDERS } from '../../components/borders/Border'
import { TokenLinks, TokenValues } from '../../maps/MapTokens'
import {
  BAR_SHAPES, BLOCK, BLOCK_END, BLOCK_KINDS, BREAK, CARD_MODES, COLORS, CONDITIONS, freeKey, ICON_COUNT, ICON_GAP, ICONS, insideBlocks, isArchetypes, isCardMode, LOGIC_HINTS, LOGICS, MODE_LABELS,
  modeAttributes, newElement, NUMBER_COLORS, plainKey, regionHint, REGION_LABELS, REGION_LIMITS, REGIONS, SHEET_LOOK, SHEET_MODE, SPECIALS, specialOf, STANDEE_MODE,
  STYLE_LABELS, stylesFor, systemElements, TITLE, VALUE_SHOWN, viewRegions,
} from './modes'

type Lists = Record<Region, TemplateElement[]>

/** A slider that saves once it stops moving (not on every step). */
export function SliderSetting({ label, value, min, max, unit = '', onChange }: {
  label: string; value: number; min: number; max: number; unit?: string; onChange: (value: number) => void
}) {
  const [shown, setShown] = useState(value)
  useEffect(() => setShown(value), [value])
  useEffect(() => {
    if (shown === value) return
    const timer = window.setTimeout(() => onChange(shown), 300)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])
  return (
    <div className="attr-setting-row">
      <span className="field-label">{label}</span>
      <span className="inline-slider">
        <input type="range" min={min} max={max} value={shown} aria-label={label} onChange={(e) => setShown(Number(e.target.value))} />
        <span className="slider-value">{shown}{unit}</span>
      </span>
    </div>
  )
}

/** One element of a region: its name, move up/down, its styles (opened with ⚙), remove. */
function ElementRow({ element, attr, label, regions, region, index, count, mode, inBlock, onChange, onMove, onRegion, onRemove }: {
  mode?: DisplayModeKey
  element: TemplateElement
  attr?: AttributeDef
  label: string
  regions: Region[]
  region: Region
  index: number
  count: number
  onChange: (changes: Partial<TemplateElement>) => void
  onMove: (by: number) => void
  onRegion: (to: Region) => void
  onRemove: () => void
  /** Between a block's start and its end (the sheet's page body). */
  inBlock?: boolean
}) {
  const [open, setOpen] = useState(false)
  const styles = stylesFor(attr, element.key, mode)
  const isCounter = attr?.type === 'counter'
  const conditions = element.key === CONDITIONS // its chips have their own colours, and no name over them
  const special = specialOf(element.key)
  const moves = (
    <>
      <button type="button" className="small ghost" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)}>▲</button>
      <button type="button" className="small ghost" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => onMove(1)}>▼</button>
    </>
  )
  // The sheet's special elements: a page break is only a line; a title is its text
  if (special === BREAK) {
    return (
      <div className="element-row special break">
        <div className="element-head">
          <span className="element-name"><strong>Page break</strong><span className="muted small">what follows starts a new page</span></span>
          {moves}
          <button type="button" className="small ghost danger" aria-label="Remove the page break" onClick={onRemove}>✕</button>
        </div>
      </div>
    )
  }
  if (special === BLOCK_END) {
    return (
      <div className="element-row special block-end">
        <div className="element-head">
          <span className="element-name"><strong>Block end</strong><span className="muted small">what follows is outside the block</span></span>
          {moves}
          <button type="button" className="small ghost danger" aria-label="Remove the block end" onClick={onRemove}>✕</button>
        </div>
      </div>
    )
  }
  if (special === BLOCK) {
    const kind = element.block ?? 'stat'
    return (
      <div className="element-row special block">
        <div className="element-head">
          <TitleText name="Block" label="Block name" placeholder="Its name (Strength, Skills…)" value={element.text ?? ''} onChange={(text) => onChange({ text })} />
          <select className="block-kind" aria-label="Block kind" value={kind} title={BLOCK_KINDS.find(([k]) => k === kind)?.[2]}
            onChange={(e) => onChange({ block: e.target.value as BlockKind })}>
            {BLOCK_KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          </select>
          {moves}
          <button type="button" className="small ghost danger" aria-label="Remove the block start" onClick={onRemove}>✕</button>
        </div>
      </div>
    )
  }
  if (special === TITLE) {
    return (
      <div className="element-row special title">
        <div className="element-head">
          <TitleText value={element.text ?? ''} onChange={(text) => onChange({ text })} />
          {moves}
          <button type="button" className="small ghost danger" aria-label={`Remove ${label}`} onClick={onRemove}>✕</button>
        </div>
      </div>
    )
  }
  const markColor = element.mark_color ?? 'theme'
  const ownMark = markColor.startsWith('#')
  const markTint = ownMark ? markColor : null
  return (
    <div className={`element-row ${open ? 'open' : ''} ${inBlock ? 'in-block' : ''}`}>
      <div className="element-head">
        <button type="button" className="element-name" onClick={() => setOpen(!open)} aria-expanded={open}>
          <strong>{label}</strong>
          <span className="muted small">{STYLE_LABELS[element.style]}{element.label ? ` · “${element.label}”` : ''}{element.show_label ? '' : ' · no name'}{element.mark ? ' · icon' : ''}</span>
        </button>
        {moves}
        <button type="button" className="small ghost" aria-label={`${label} settings`} onClick={() => setOpen(!open)}>⚙</button>
        <button type="button" className="small ghost danger" aria-label={`Remove ${label}`} onClick={onRemove}>✕</button>
      </div>
      {open && (
        <div className="element-options">
          {styles.length > 1 && (
            <div className="attr-setting-row">
              <span className="field-label">Value style</span>
              <Segmented<DisplayStyle> value={element.style} options={styles.map((s) => [s, STYLE_LABELS[s]])} onChange={(style) => onChange({ style })} />
            </div>
          )}
          {isArchetypes(element.key) && mode === SHEET_MODE && (
            <p className="muted small element-hint">{element.style === 'list'
              ? 'Each one the character has, with how it is used and what it does. How lists are drawn is in Visual. A character with none shows nothing.'
              : 'Their names, in a line.'}</p>
          )}
          <div className="field-label">View style</div>
          {isCounter && element.style === 'bar' && (
            <>
              <div className="attr-setting-row">
                <span className="field-label">Bar</span>
                <Segmented value={element.bar} options={BAR_SHAPES} onChange={(bar) => onChange({ bar })} />
              </div>
              <label className="check"><input type="checkbox" checked={element.gradient} onChange={(e) => onChange({ gradient: e.target.checked })} /> Gradient</label>
            </>
          )}
          {isCounter && (element.style === 'bar' || element.style === 'number') && (
            <div className="attr-setting-row">
              <span className="field-label">Value</span>
              <Segmented value={element.value_shown} options={VALUE_SHOWN} onChange={(value_shown) => onChange({ value_shown })} />
            </div>
          )}
          {isCounter && element.style === 'discrete' && (
            <>
              <div className="attr-setting-row">
                <span className="field-label">Icons</span>
                <select value={element.icon} aria-label={`${label} icons`} onChange={(e) => onChange({ icon: e.target.value as TemplateElement['icon'] })}>
                  {ICONS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                </select>
              </div>
              <SliderSetting label="Number of icons" value={element.icons} min={ICON_COUNT.min} max={ICON_COUNT.max} onChange={(icons) => onChange({ icons })} />
              <SliderSetting label="Icon spacing" value={element.icon_gap} min={ICON_GAP.min} max={ICON_GAP.max} unit=" px" onChange={(icon_gap) => onChange({ icon_gap })} />
              <div className="attr-setting-row">
                <span className="field-label">Logic</span>
                <select value={element.logic} aria-label={`${label} icon logic`} onChange={(e) => onChange({ logic: e.target.value as TemplateElement['logic'] })}>
                  {LOGICS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                </select>
              </div>
              <p className="muted small element-hint">{LOGIC_HINTS[element.logic]}</p>
              <label className="check"><input type="checkbox" checked={element.hide_full} onChange={(e) => onChange({ hide_full: e.target.checked })} /> Hide when full</label>
            </>
          )}
          {!conditions && (
            <div className="attr-setting-row">
              <span className="field-label">Color</span>
              <Segmented value={element.color} options={COLORS} onChange={(color) => onChange({ color })} />
            </div>
          )}
          {(element.style === 'bar' || element.style === 'number') && (
            <div className="attr-setting-row">
              <span className="field-label">Number color</span>
              <Segmented value={element.number_color} options={NUMBER_COLORS} onChange={(number_color) => onChange({ number_color })} />
            </div>
          )}
          {!conditions && (element.style === 'bar' || element.style === 'number' || element.style === 'discrete') && (
            <div className="element-icon" role="group" aria-label={`${label} icon`}>
              <div className="field-label">Icon</div>
              <p className="muted small element-hint">A picture beside the value, as tall as it: it says what the value is where its name takes too much room.</p>
              <div className="attr-setting-row">
                <span className="field-label">Shape</span>
                <IconField value={element.mark} color={markTint} label={`${label}: icon`} onPick={(key) => onChange({ mark: key ?? '' })} />
              </div>
              {element.mark && (
                <>
                  <div className="attr-setting-row">
                    <span className="field-label">Icon color</span>
                    <Segmented<string> value={ownMark ? 'own' : markColor} options={[...COLORS, ['own', 'Its own']]}
                      onChange={(c) => onChange({ mark_color: c === 'own' ? '#d9a441' : c })} />
                  </div>
                  {ownMark && <ColorPicker value={markColor} label={`${label}: icon color`} onChange={(c) => onChange({ mark_color: c })} />}
                  <div className="attr-setting-row">
                    <span className="field-label">Icon style</span>
                    <Segmented<MarkStyle> value={element.mark_style ?? 'flat'} options={[['flat', 'Flat'], ['gradient', 'Gradient']]} onChange={(mark_style) => onChange({ mark_style })} />
                  </div>
                  <div className="attr-setting-row">
                    <span className="field-label">Icon side</span>
                    <Segmented<MarkSide> value={element.mark_side ?? 'left'} options={[['left', 'Left'], ['right', 'Right']]} onChange={(mark_side) => onChange({ mark_side })} />
                  </div>
                </>
              )}
            </div>
          )}
          {!conditions && (
            <label className="check"><input type="checkbox" checked={element.show_label} onChange={(e) => onChange({ show_label: e.target.checked })} /> Show the name ({label})</label>
          )}
          {!conditions && mode === SHEET_MODE && (
              <label className="element-own-name" title="This value's name on the sheet, in place of its own (in Strength's block: Score, Save)">
                <TitleText name="Its name here" label={`${label}: its name on the sheet`} placeholder={label} max={40} value={element.label ?? ''} onChange={(text) => onChange({ label: text })} />
              </label>
          )}
          <div className="attr-setting-row">
            <span className="field-label">Region</span>
            <select value={region} aria-label={`${label} region`} onChange={(e) => onRegion(e.target.value as Region)}>
              {regions.map((r) => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  )
}

/** A title's text, saved when it's left (or on Enter). */
function TitleText({ value, onChange, name = 'Title', label = 'Title text', placeholder = 'Its text (Spells, Skills…)', max = 80 }: {
  value: string; onChange: (text: string) => void; name?: string; label?: string; placeholder?: string; max?: number
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <span className="element-name title-text">
      <strong>{name}</strong>
      <input value={text} maxLength={max} placeholder={placeholder} aria-label={label} onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== value && onChange(text.trim())} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </span>
  )
}

/** A region's list, and "+ Add" with what isn't in this view yet. */
export function RegionList({ region, lists, regions, labelOf, attrOf, available, save, mode }: {
  /** The mode the region is of, when it uses the region its own way (its hint). */
  mode?: DisplayModeKey
  region: Region
  lists: Lists
  regions: Region[]
  labelOf: (key: string) => string
  attrOf: (key: string) => AttributeDef | undefined
  available: string[]
  save: (changed: Partial<Lists>) => void
}) {
  const list = lists[region]
  const limit = REGION_LIMITS[region]
  const full = limit !== undefined && list.length >= limit
  const put = (next: TemplateElement[]) => save({ [region]: next })
  // The sheet's page body: its special elements, and archetypes again (their names on one page, their list on another)
  const body = mode === SHEET_MODE && region === 'body'
  const used = new Set(Object.values(lists).flat().map((e) => e.key))
  const inside = body ? insideBlocks(list) : []
  const again = body ? [...used].filter((key) => isArchetypes(key) && key === plainKey(key)) : []
  return (
    <section className="region-box" aria-label={REGION_LABELS[region]}>
      <header className="region-head">
        <strong>{REGION_LABELS[region]}</strong>
        <span className="muted small">{limit !== undefined ? `${list.length}/${limit}` : list.length || ''}</span>
      </header>
      {regionHint(mode ?? 'face', region) && <p className="muted small region-hint">{regionHint(mode ?? 'face', region)}</p>}
      {list.map((element, i) => (
        <ElementRow
          key={element.key}
          element={element}
          attr={attrOf(element.key)}
          label={labelOf(element.key)}
          regions={regions}
          region={region}
          mode={mode}
          inBlock={inside[i]}
          index={i}
          count={list.length}
          onChange={(changes) => put(list.map((e, j) => (j === i ? { ...e, ...changes } : e)))}
          onMove={(by) => {
            const next = [...list]
            const [item] = next.splice(i, 1)
            next.splice(i + by, 0, item)
            put(next)
          }}
          onRegion={(to) => {
            const room = REGION_LIMITS[to]
            if (to === region || (room !== undefined && lists[to].length >= room)) return
            save({ [region]: list.filter((_, j) => j !== i), [to]: [...lists[to], element] })
          }}
          onRemove={() => put(list.filter((_, j) => j !== i))}
        />
      ))}
      {!full && (available.length > 0 || body) && (
        <select
          className="add-element"
          value=""
          aria-label={`Add to ${REGION_LABELS[region]}`}
          onChange={(e) => {
            if (!e.target.value) return
            const key = freeKey(e.target.value, used)
            const added = newElement(key, attrOf(key))
            // A block comes with its end: values added between the two are in it
            if (specialOf(key) === BLOCK) return put([...list, added, newElement(freeKey(BLOCK_END, used))])
            put([...list, key !== e.target.value && isArchetypes(key) ? { ...added, style: 'list' } : added])
          }}
        >
          <option value="">＋ Add…</option>
          {body && <optgroup label="Layout">{SPECIALS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>}
          {body ? <optgroup label="Values">{available.map((key) => <option key={key} value={key}>{labelOf(key)}</option>)}</optgroup>
            : available.map((key) => <option key={key} value={key}>{labelOf(key)}</option>)}
          {again.length > 0 && <optgroup label="Again, as a list">{again.map((key) => <option key={key} value={key}>{labelOf(key)}</option>)}</optgroup>}
        </select>
      )}
    </section>
  )
}

/**
 * One template: its color and, for each display mode (cards: face, full, none; the standee; the sheet; the token)
 * and each view (players, DM), the mode's regions as lists the DM fills, orders and styles. What isn't added
 * doesn't show. A live preview shows a character of your choice, exactly as that view receives it from the server.
 */
export default function TemplateEditor() {
  const { sagaId, ruleset, isAdmin } = useSaga()
  const { templateId } = useParams()
  const navigate = useNavigate()
  const [template, setTemplate] = useState<DisplayTemplate | null>(null)
  const [mode, setMode] = useState<DisplayModeKey>('face')
  const [view, setView] = useState<ViewKey>('player')
  const [characters, setCharacters] = useState<Resource[]>([])
  const [sampleId, setSampleId] = useState<number | null>(null)
  const [preview, setPreview] = useState<SheetPreview | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<'visual' | 'variables'>('variables')
  // The sheet's preview: as on screen, or its paper pages
  const [paper, setPaper] = useState(false)
  const id = Number(templateId)

  useEffect(() => {
    if (!isAdmin) return
    api.displayTemplates(sagaId).then((data) => {
      const found = data.templates.find((t) => t.id === id) ?? null
      setTemplate(found)
      setName(found?.name ?? '')
      if (!found) setError('Template not found')
    }).catch((e: Error) => setError(e.message))
  }, [isAdmin, sagaId, id])
  // Preview samples: resources of the template's kind (characters or items)
  const kind = template?.kind ?? 'character'
  useEffect(() => {
    if (!isAdmin || !template) return
    api.resources(sagaId, kind).then((list) => {
      setCharacters(list)
      setSampleId((current) => (current !== null && list.some((r) => r.id === current) ? current : list[0]?.id ?? null))
    }).catch(() => undefined)
    if (kind === 'item') setMode('informative') // items have one display: their sheet
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, sagaId, kind, Boolean(template)])

  const loadPreview = useCallback(() => {
    if (sampleId === null) return
    api.templatePreview(sagaId, id, sampleId).then(setPreview).catch(() => setPreview(null))
  }, [sagaId, id, sampleId])
  useEffect(loadPreview, [loadPreview, template])

  if (!isAdmin) return <div className="page-message">Only the Saga's admins manage display templates.</div>
  if (!template) return <div className="page-message">{error || 'Loading…'}</div>

  const save = async (body: Parameters<typeof api.updateTemplate>[2]) => {
    setError('')
    try {
      setTemplate(await api.updateTemplate(sagaId, id, body))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const attributes = modeAttributes(ruleset, mode, kind)
  const isItem = kind === 'item'
  const attrOf = (key: string) => attributes.find((a) => a.key === key)
  const system = systemElements(ruleset, kind)
  const labelOf = (key: string) => {
    if (specialOf(key)) return SPECIALS.find(([k]) => k === specialOf(key))![1]
    const plain = plainKey(key)
    return system.find(([k]) => k === plain)?.[1] ?? attrOf(key)?.name ?? key
  }
  const lists = viewRegions(template.config, mode, view)
  const used = new Set(Object.values(lists).flat().map((e) => e.key))
  const available = [...system.map(([k]) => k), ...attributes.map((a) => a.key)].filter((k) => !used.has(k))
  const sample = characters.find((c) => c.id === sampleId)
  const saveLists = (changed: Partial<Lists>) => void save({ modes: { [mode]: { [view]: changed } } })
  // Copy the other view's lists, for the mode being edited only (every region: what it doesn't have is emptied)
  const other: ViewKey = view === 'player' ? 'dm' : 'player'
  const otherName = other === 'dm' ? 'DM view' : 'player view'
  const copyOther = () => {
    if (!window.confirm(`Replace this ${view === 'dm' ? 'DM' : 'player'} view's ${MODE_LABELS[mode]} lists with the ${otherName}'s?`)) return
    saveLists(viewRegions(template.config, mode, other))
  }

  return (
    <div className="page template-editor">
      <header className="page-header">
        <div>
          <Link to={`/s/${sagaId}/saga/template?${isItem ? 'tab=item&' : ''}sub=displays`} className="muted small">← Display templates</Link>
          <input
            className="title-input"
            value={name}
            aria-label="Template name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== template.name && void save({ name })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <div className="button-row">
          <ColorPicker label="Template color" value={template.config.color} onChange={(color) => void save({ color })} />
          <button onClick={async () => {
            const copy = await api.createTemplate(sagaId, `${template.name} (copy)`, template.id)
            navigate(`/s/${sagaId}/saga/displays/${copy.id}`)
          }}>Duplicate</button>
        </div>
      </header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}

      <div className="mode-tabs">
        {!isItem && <div className="mode-group">
          <span className="field-label">Card</span>
          <Segmented<CardMode> value={(isCardMode(mode) ? mode : '') as CardMode} options={CARD_MODES.map((m) => [m, MODE_LABELS[m]])} onChange={setMode} />
        </div>}
        {!isItem && <div className="mode-group">
          <span className="field-label">Standee</span>
          <Segmented<StandeeMode> value={(mode === STANDEE_MODE ? STANDEE_MODE : '') as StandeeMode} options={[[STANDEE_MODE, MODE_LABELS[STANDEE_MODE]]]} onChange={setMode} />
        </div>}
        {!isItem && <div className="mode-group">
          <span className="field-label">Sheet</span>
          <Segmented<SheetMode> value={(mode === SHEET_MODE ? mode : '') as SheetMode} options={[[SHEET_MODE, MODE_LABELS[SHEET_MODE]]]} onChange={setMode} />
        </div>}
        {!isItem && <div className="mode-group">
          <span className="field-label">Map</span>
          <Segmented<'token'> value={(mode === 'token' ? 'token' : '') as 'token'} options={[['token', 'Token']]} onChange={setMode} />
        </div>}
        {isItem && <div className="mode-group"><span className="field-label">Item sheet</span><span className="muted small">The item's page and view</span></div>}
        <div className="mode-group">
          <span className="field-label">Editing</span>
          <Segmented<ViewKey> value={view} options={[['player', 'Player view'], ['dm', 'DM view']]} onChange={setView} />
        </div>
      </div>

      <div className="template-body">
        <section className="template-settings">
          {/* Plan 59: the mode's look (Visual) and what it shows (Variables) */}
          <div className="template-tabs">
            <Segmented<'visual' | 'variables'> value={panel} options={[['visual', 'Visual'], ['variables', 'Variables']]} onChange={setPanel} />
            <span className="spacer" />
            {panel === 'variables' && (
              <button className="small" onClick={copyOther} title={`This mode's lists (${MODE_LABELS[mode]}) from the ${otherName}`}>⎘ Copy {otherName}</button>
            )}
          </div>
          {panel === 'visual' && mode === STANDEE_MODE ? (
            <p className="muted small">A standee is the character's own cutout, with no border: its picture, its height and the side it looks to are set
              on the character (Pictures → Standee). How big standees are is the scene's (its Standee layout).</p>
          ) : panel === 'visual' ? (
            <>
              {mode === SHEET_MODE && (
                <SheetLookPanel look={template.config.visual?.[mode]} lists={!isItem} onChange={(changes) => void save({ visual: { [mode]: changes } })} />
              )}
              <VisualPanel visual={template.config.visual?.[mode]} tokenStyle={mode === 'token' ? template.config.token_style : undefined}
                mode={mode} onChange={(changes) => void save({ visual: { [mode]: changes } })} />
            </>
          ) : (
            <>
              <p className="muted small">Add what this view shows, region by region; what isn't added isn't shown. ⚙ sets an element's styles.</p>
              {REGIONS[mode].map((region) => (
                <RegionList key={`${mode}-${view}-${region}`} mode={mode} region={region} lists={lists} regions={REGIONS[mode]}
                  labelOf={labelOf} attrOf={attrOf} available={available} save={saveLists} />
              ))}
            </>
          )}
        </section>

        <section className="template-preview">
          <div className="preview-head">
            <span className="field-label">Preview · {view === 'player' ? 'what players see' : 'what you see'}</span>
            {mode === SHEET_MODE && <Segmented<'screen' | 'paper'> value={paper ? 'paper' : 'screen'} options={[['screen', 'On screen'], ['paper', 'On paper']]} onChange={(v) => setPaper(v === 'paper')} />}
            <select value={sampleId ?? ''} onChange={(e) => setSampleId(Number(e.target.value))} aria-label={isItem ? 'Preview item' : 'Preview character'}>
              {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {!sample && <p className="muted">Create {isItem ? 'an item' : 'a character'} to see a preview.</p>}
          {preview && sample && mode === 'token' ? (
            preview.token ? <TokenPreview token={preview.token[view]} /> : null
          ) : preview && sample && mode === STANDEE_MODE ? (
            <StandeePreview card={preview.cards[view].standee as Card} admin={view === 'dm'} />
          ) : preview && sample && (isCardMode(mode) ? (
            <CardPreview card={preview.cards[view][mode as CardMode] as Card} admin={view === 'dm'} />
          ) : (
            paper ? <div className="paper-preview"><PrintPages sheet={preview.sheet[view]} scale={0.6} /></div>
              : <div className="sheet-preview"><SheetView sheet={preview.sheet[view]} /></div>
          ))}
        </section>
      </div>
    </div>
  )
}

const OLD_TOKEN_STYLE: Record<TokenStyle, BorderStyle> = { gradient: 'gradient', simple: 'flat', chip: 'chip' }

/** A display mode's look (plan 59): its border's style, colour and width (the same in both views). */
export function VisualPanel({ visual, tokenStyle, mode, onChange }: {
  visual?: Partial<VisualSettings>; tokenStyle?: TokenStyle; mode: DisplayModeKey; onChange: (changes: Partial<VisualSettings>) => void
}) {
  const style = visual?.style ?? (tokenStyle ? OLD_TOKEN_STYLE[tokenStyle] : 'gradient')
  const color = visual?.color ?? 'owner'
  return (
    <div className="visual-panel">
      <p className="muted small">{mode === SHEET_MODE ? "The sheet's border" : `How the ${MODE_LABELS[mode].toLowerCase()} ${mode === 'token' ? '' : 'card'} looks`}, for players and for you.</p>
      <div className="attr-setting-row"><span className="field-label">Border style</span>
        <select value={style} aria-label="Border style" onChange={(e) => onChange({ style: e.target.value as BorderStyle })}>
          <optgroup label="Simple">{BORDER_STYLES.filter(([k]) => SIMPLE_BORDERS.includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</optgroup>
          <optgroup label="Framed">{BORDER_STYLES.filter(([k]) => !SIMPLE_BORDERS.includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</optgroup>
        </select>
      </div>
      <div className="attr-setting-row"><span className="field-label">Border colour</span>
        <Segmented<VisualSettings['color']> value={color} options={[['owner', 'Owner'], ['group', 'Group'], ['custom', 'Custom']]} onChange={(c) => onChange({ color: c })} />
      </div>
      {color === 'custom' && <ColorPicker label="Border colour" value={visual?.custom ?? '#b48cf2'} onChange={(custom) => onChange({ custom })} />}
      <p className="muted small">{color === 'owner' ? "Its token colour: its player's (several: white; none: black)." : color === 'group' ? "Its group's colour (none: its owner's)." : ''}</p>
      <div className="attr-setting-row"><span className="field-label">Border width</span>
        <Segmented<BorderWidth> value={visual?.width ?? 'm'} options={BORDER_WIDTHS} onChange={(width) => onChange({ width })} />
      </div>
    </div>
  )
}

const pick = (options: [string, string][]) => options
const LOOK_NUMBERS: (keyof SheetLookSettings)[] = ['columns', 'header_columns']
const LOOK_GROUPS: { title: string; hint?: string; lists?: boolean; rows: { key: keyof SheetLookSettings; label: string; options?: [string, string][] }[] }[] = [
  { title: 'Header', hint: 'It stays on screen while the pages change; on paper it opens the first page.', rows: [
    { key: 'header_picture', label: 'Picture', options: pick([['face', 'Face'], ['tall', 'Tall'], ['none', 'None']]) },
    { key: 'header_columns', label: 'Values per row', options: pick([['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']]) },
  ] },
  { title: 'Pages', rows: [
    { key: 'columns', label: 'Columns', options: pick([['1', '1'], ['2', '2'], ['3', '3']]) },
    { key: 'density', label: 'Spacing', options: pick([['compact', 'Compact'], ['normal', 'Normal'], ['roomy', 'Roomy']]) },
    { key: 'values', label: 'Values', options: pick([['stacked', 'Under the name'], ['inline', 'Beside it'], ['boxes', 'Boxes']]) },
    { key: 'page_size', label: 'Page height on screen', options: pick([['s', 'Short'], ['m', 'Medium'], ['l', 'Tall']]) },
  ] },
  { title: 'Titles', rows: [
    { key: 'title_size', label: 'Size', options: pick([['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]) },
    { key: 'title_color', label: 'Colour', options: COLORS },
    { key: 'title_line', label: 'A line under each title' },
  ] },
  { title: 'Lists', lists: true, hint: 'What the character has (its spells, gifts, talents…), where an element shows them as a list.', rows: [
    { key: 'list_layout', label: 'Drawn as', options: pick([['cards', 'Cards'], ['rows', 'Rows'], ['table', 'Table']]) },
    { key: 'list_detail', label: 'On screen', options: pick([['full', 'All its text'], ['summary', 'A summary'], ['names', 'Names']]) },
    { key: 'print_detail', label: 'On paper', options: pick([['full', 'All its text'], ['summary', 'A summary'], ['names', 'Names']]) },
  ] },
  { title: 'Paper', hint: 'Print / Save as PDF, from the sheet.', rows: [
    { key: 'paper', label: 'Size', options: pick([['a4', 'A4'], ['letter', 'Letter']]) },
    { key: 'margin', label: 'Margins', options: pick([['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']]) },
    { key: 'ink_saver', label: 'Ink saver: dark on white' },
  ] },
]

/** The sheet's look: its header, pages, titles, lists and paper (the same in both views, on screen and on paper). */
export function SheetLookPanel({ look, lists, onChange }: { look?: Partial<SheetLookSettings>; lists: boolean; onChange: (changes: Partial<SheetLookSettings>) => void }) {
  const value = { ...SHEET_LOOK, ...(look ?? {}) } as SheetLookSettings
  return (
    <div className="visual-panel sheet-look">
      <p className="muted small">How the sheet is drawn. What it shows, in which order and on which page, is in Variables.</p>
      {LOOK_GROUPS.filter((group) => lists || !group.lists).map((group) => (
        <section key={group.title} className="look-group" aria-label={group.title}>
          <div className="field-label">{group.title}</div>
          {group.hint && <p className="muted small">{group.hint}</p>}
          {group.rows.map((row) => row.options ? (
            <div key={row.key} className="attr-setting-row"><span className="field-label">{row.label}</span>
              <Segmented<string> value={String(value[row.key])} options={row.options}
                onChange={(v) => onChange({ [row.key]: LOOK_NUMBERS.includes(row.key) ? Number(v) : v } as Partial<SheetLookSettings>)} />
            </div>
          ) : (
            <label key={row.key} className="check">
              <input type="checkbox" checked={Boolean(value[row.key])} onChange={(e) => onChange({ [row.key]: e.target.checked } as Partial<SheetLookSettings>)} /> {row.label}
            </label>
          ))}
        </section>
      ))}
      <div className="field-label">Border</div>
    </div>
  )
}

/** A token as on a map, big, with its hover trays open. */
function TokenPreview({ token }: { token: NonNullable<SheetPreview['token']>['player'] }) {
  const r = 56
  const shape = { cx: 160, cy: 130, half: r, ring: 0, box: [160 - r, 130 - r, r * 2, r * 2] as [number, number, number, number] }
  return (
    <svg className="token-preview" viewBox="0 0 320 260" width="100%" style={{ maxWidth: 480 }}>
      <TokenLinks shape={shape} values={token.values} tile={64} />
      <circle cx={shape.cx} cy={shape.cy} r={r} fill="#1b1722" />
      {token.icon?.url
        ? <SvgPicture url={token.icon.url} face={token.icon.face} fill={token.icon.fill} cx={shape.cx} cy={shape.cy} r={tokenPictureRadius(r, token.border)} clipId="token-preview-pic" />
        : <text x={shape.cx} y={shape.cy} dy="0.35em" textAnchor="middle" fontSize={r} fill="#ece6da" fontFamily="serif">{(token.name || '?').slice(0, 1)}</text>}
      <TokenRing cx={shape.cx} cy={shape.cy} r={r} style={token.style} color={token.color} id="token-preview-ring" border={token.border} />
      <TokenValues shape={shape} values={token.values} hovered tile={64} />
    </svg>
  )
}

/** A standee as on a Stage: its cutout, the status bar over its feet and its values on it. */
function StandeePreview({ card: sample, admin }: { card: Card; admin: boolean }) {
  const [card] = useStandeeRatios([sample])
  const height = 300, bar = 96
  const width = Math.round(height * (card.standee?.ratio || STANDEE_DEFAULT_RATIO))
  return (
    <div className="standee-preview">
      <div className="standee-slot" style={{ width, height }}><StandeeFigure card={card} width={width} height={height} /></div>
      <div className="standee-bar" style={{ height: bar }} aria-hidden />
      <div className="standee-info" style={{ width: Math.max(width, 160), height: bar }}><StandeeInfo card={card} admin={admin} /></div>
    </div>
  )
}

/** A card as on a Stage, with its hover trays open. */
function CardPreview({ card, admin }: { card: Card; admin: boolean }) {
  const size = cardSize(card)
  return (
    <div className="card-preview">
      <div className="card-slot preview-slot open" style={{ width: size.w, height: size.h }}>
        <CreatureCard card={card} highlighted={false} dimmed={false} selected={false} pulse={null} admin={admin} />
      </div>
    </div>
  )
}
