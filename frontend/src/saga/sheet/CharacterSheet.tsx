import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../../api'
import type { DisplayValue, NamedRoll, Region, Resource, Ruleset, Sheet, SheetMode } from '../../api/types'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import Segmented from '../../components/Segmented'
import { borderGlow, BoxBorder } from '../../components/borders/Border'
import ValueEditor from '../../stage/sets/actorsScene/ValueEditor'
import SheetValue, { type ValueClick } from './SheetValue'
import { RelationshipsButton } from '../lore/RelationshipsPanel'
import { DocumentsButton } from '../documents/DocumentsPanel'
import { ActionsButton, InstanceActions } from '../ActionsPanel'
import { FeaturesButton } from '../build/FeaturesPanel'
import ConditionsGrid from '../conditions/ConditionsGrid'
import { useConditionsChanged } from '../conditions/conditions'
import { useOptionalSaga } from '../SagaContext'
import { frameStyle } from '../../components/frame'
import { useStageRolls } from '../../stage/StageRolls'
import { useStagePaused } from '../../stage/StagePaused'

const MODE_KEY = 'sagacraft.sheetMode'

// The character editor, opened over the sheet (only when someone edits: it's big)
const CharacterForm = lazy(() => import('../CharacterForm'))

/** The sheet mode chosen on this device (each person picks how they like to read sheets). */
export function useSheetMode(): [SheetMode, (mode: SheetMode) => void] {
  const [mode, setMode] = useState<SheetMode>(() => (localStorage.getItem(MODE_KEY) === 'informative' ? 'informative' : 'immersive'))
  return [mode, (next) => {
    localStorage.setItem(MODE_KEY, next)
    setMode(next)
  }]
}

/** Informative pages: how tall the body is before it moves to another page. */
export const PAGE_H = 300

const byRegion = (items: DisplayValue[], region: Region) => items.filter((i) => i.region === region)

/** One element where a single element fits (a top slot): the name is the title. */
function Slot({ item, name, onValueClick }: { item?: DisplayValue; name: string; onValueClick?: ValueClick }) {
  if (!item) return null
  if (item.key === '@name') return <h2>{name}</h2>
  return <SheetValue value={item} onClick={onValueClick} />
}

/**
 * The informative body, in pages: elements are measured (an invisible copy, as wide as the page) and split where
 * a page would grow taller than PAGE_H. Page controls show at the bottom when there is more than one.
 */
export function PagedBody({ items, onValueClick }: { items: DisplayValue[]; onValueClick?: ValueClick }) {
  const measure = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<number[][]>([items.map((_, i) => i)])
  const [page, setPage] = useState(0)

  useLayoutEffect(() => {
    const element = measure.current
    if (!element) return
    const compute = () => {
      const result: number[][] = []
      let current: number[] = []
      let start = 0
      ;([...element.children] as HTMLElement[]).forEach((child, i) => {
        const bottom = child.offsetTop + child.offsetHeight
        if (current.length && bottom - start > PAGE_H) {
          result.push(current)
          current = []
        }
        if (!current.length) start = child.offsetTop
        current.push(i)
      })
      if (current.length) result.push(current)
      setPages((old) => (JSON.stringify(old) === JSON.stringify(result) ? old : result.length ? result : [[]]))
    }
    compute()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(compute) : null
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [items])

  if (!items.length) return null
  const shown = Math.min(page, pages.length - 1)
  const paged = pages.length > 1
  return (
    <div className="sheet-pages">
      <div className="sheet-rest measure" ref={measure} aria-hidden>
        {items.map((v) => <SheetValue key={v.key} value={v} />)}
      </div>
      <div className="sheet-rest" style={paged ? { height: PAGE_H } : undefined}>
        {(pages[shown] ?? []).map((i) => items[i] && <SheetValue key={items[i].key} value={items[i]} onClick={onValueClick} />)}
      </div>
      {paged && (
        <div className="page-controls">
          <button className="small ghost" aria-label="Previous page" disabled={shown === 0} onClick={() => setPage(shown - 1)}>‹ Prev</button>
          <span className="page-dots" aria-label={`Page ${shown + 1} of ${pages.length}`}>
            {pages.map((_, i) => <button key={i} className={`page-dot ${i === shown ? 'on' : ''}`} aria-label={`Page ${i + 1}`} onClick={() => setPage(i)} />)}
            <span className="page-count">{shown + 1} / {pages.length}</span>
          </span>
          <button className="small ghost" aria-label="Next page" disabled={shown === pages.length - 1} onClick={() => setPage(shown + 1)}>Next ›</button>
        </div>
      )}
    </div>
  )
}

/**
 * A sheet, drawn from what the server sent for this viewer, region by region:
 * - immersive (the card's ratio): the picture as the whole background; top left, centre (the name) and right; the
 *   bottom centre above a two-column bottom panel; hover sides that slide in while the pointer is on it (a tap on
 *   touch screens),
 * - informative: the face top left with the name and the header next to it; the body below, in pages.
 * `open`: hover regions always shown (the template editor's preview).
 */
export function SheetView({ sheet, mode, open = false, onValueClick }: {
  sheet: Sheet; mode: SheetMode; open?: boolean
  /** Numbers and counters can be clicked (a sheet drawn as a Stage card: the DM changes them). */
  onValueClick?: ValueClick
}) {
  const name = sheet.name ?? '???'
  const [tapped, setTapped] = useState(false)
  if (mode === 'immersive') {
    const items = sheet.immersive
    const [left, center, right] = (['top_left', 'top_center', 'top_right'] as const).map((r) => byRegion(items, r)[0])
    const panel = byRegion(items, 'bottom_panel')
    const below = byRegion(items, 'bottom_center')
    return (
      <div className={`sheet sheet-immersive ${sheet.frame && !sheet.borders?.immersive ? 'framed' : ''} ${sheet.borders?.immersive ? 'bordered' : ''} ${borderGlow(sheet.borders?.immersive, 5).className} ${open || tapped ? 'open' : ''}`}
        style={{ ...frameStyle(sheet.frame), ...borderGlow(sheet.borders?.immersive, 5).style }} onClick={() => setTapped(!tapped)}>
        {sheet.borders?.immersive && <BoxBorder border={sheet.borders.immersive} base={5} />}
        <div className="sheet-bg">
          {sheet.picture ? <Picture url={sheet.picture.url} mode="full" className="sheet-bg-pic" /> : <div className="picture picture-empty sheet-initial">{name.slice(0, 1)}</div>}
        </div>
        {(left || center || right) && (
          <div className="sheet-title band">
            <div className="slot slot-left"><Slot item={left} name={name} onValueClick={onValueClick} /></div>
            <div className="slot slot-center"><Slot item={center} name={name} onValueClick={onValueClick} /></div>
            <div className="slot slot-right"><Slot item={right} name={name} onValueClick={onValueClick} /></div>
          </div>
        )}
        {(['left', 'right'] as const).map((side) => {
          const list = byRegion(items, `hover_${side}`)
          return list.length > 0 && (
            <div key={side} className={`sheet-hover hover-${side}`}>
              {list.map((v) => <SheetValue key={v.key} value={v} onClick={onValueClick} />)}
            </div>
          )
        })}
        {(below.length > 0 || panel.length > 0) && (
          <div className="sheet-lower">
            {below.length > 0 && <div className="sheet-bottom-center">{below.map((v) => <SheetValue key={v.key} value={v} onClick={onValueClick} />)}</div>}
            {panel.length > 0 && (
              <div className="sheet-values">
                {panel.map((v) => <SheetValue key={v.key} value={v} onClick={onValueClick} />)}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }
  const header = byRegion(sheet.informative, 'header')
  return (
    <div className={`sheet sheet-informative ${sheet.frame && !sheet.borders?.informative ? 'framed' : ''} ${sheet.borders?.informative ? 'bordered' : ''} ${borderGlow(sheet.borders?.informative, 5).className}`}
      style={{ ...frameStyle(sheet.frame), ...borderGlow(sheet.borders?.informative, 5).style }}>
      {sheet.borders?.informative && <BoxBorder border={sheet.borders.informative} base={5} />}
      <div className="sheet-top">
        <Picture url={sheet.picture?.url} mode="face" face={sheet.picture?.face} fill={sheet.picture?.fill} className="sheet-face" />
        <div className="sheet-side">
          <div>
            <h2 className="sheet-name">{name}</h2>
            <span className="muted small">{sheet.category_name ?? sheet.type_name}</span>
          </div>
          <div className="sheet-highlights">
            {header.map((v) => <SheetValue key={v.key} value={v} big onClick={onValueClick} />)}
          </div>
        </div>
      </div>
      <PagedBody items={byRegion(sheet.informative, 'body')} onValueClick={onValueClick} />
    </div>
  )
}

interface ModalProps {
  sagaId: number
  /** The character to show; null closes the sheet. */
  resourceId: number | null
  /** Opened from a Set: its template choice applies. */
  setId?: number | null
  /** A Stage card: an instance's sheet shows its own values. */
  actorId?: number | null
  /** Changes when the character may have changed (e.g. the Stage updated): the sheet reloads. */
  refreshKey?: string | number
  onClose: () => void
  /** "Edit" in the header, for those who may edit the character (absent: the sheet opens the character editor over
   * itself, for those who may). */
  onEdit?: (resourceId: number) => void
  /** Open in this mode (the character view opens informative); the person can still switch. */
  initialMode?: SheetMode
  /** Opened from the Stage (plan 58): the numbers and counters this viewer may change are clicked to change them,
   * as on cards (false: not now, e.g. the game is paused). */
  editable?: boolean
}

/** Pure (plan 112): a character variable's named rolls that a dice roller with these roll types can make. */
export function namedRollsOf(ruleset: Ruleset | undefined, key: string, types: string[]): NamedRoll[] {
  for (const type of Object.values(ruleset?.kinds.character?.types ?? {})) {
    const found = type.attributes.find((a) => a.key === key)
    if (found) return (found.rolls ?? []).filter((r) => types.includes(r.roll))
  }
  return []
}

/** A sheet value's number as the quick editor changes it (a counter's current value). */
const numberOf = (v: DisplayValue) => (v.type === 'counter' ? v.current : typeof v.value === 'number' ? v.value : undefined)

/** The character sheet in a modal, with the immersive / informative switch. */
export default function CharacterSheetModal({ sagaId, resourceId, setId, actorId, refreshKey, onClose, onEdit, initialMode, editable = false }: ModalProps) {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [error, setError] = useState('')
  const [savedMode, saveMode] = useSheetMode()
  const [picked, setPicked] = useState<SheetMode | null>(null)
  const mode = picked ?? initialMode ?? savedMode
  const setMode = (next: SheetMode) => {
    setPicked(next)
    saveMode(next)
  }
  useEffect(() => setPicked(null), [resourceId])
  const saga = useOptionalSaga()
  // An action ran from the sheet: its values changed
  const [ran, setRan] = useState(0)
  // Plan 76: the DM's Conditions grid; an instance's actions (its own values)
  const [conditionsAt, setConditionsAt] = useState<Anchor | null>(null)
  const [instanceActions, setInstanceActions] = useState(false)
  useConditionsChanged(() => setRan((n) => n + 1))
  // Edit, next to the close: the page's own editor (onEdit), or the character editor over the sheet, for those who
  // may edit it (the DM; a player: their own character's editable values)
  const [mayEdit, setMayEdit] = useState(false)
  const [editing, setEditing] = useState<Resource | null>(null)
  const [editError, setEditError] = useState('')
  useEffect(() => {
    setEditing(null)
    if (onEdit || !saga || resourceId === null) return setMayEdit(false)
    if (saga.isAdmin) return setMayEdit(true)
    let live = true
    api.resource(sagaId, resourceId)
      .then((r) => { if (live) setMayEdit(r.editable.length > 0 || r.presentation !== undefined) })
      .catch(() => { if (live) setMayEdit(false) })
    return () => { live = false }
  }, [sagaId, resourceId, Boolean(onEdit), Boolean(saga), saga?.isAdmin]) // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (id: number) => {
    if (onEdit) return onEdit(id)
    setEditError('')
    // Fresh: the values may have changed since the sheet opened
    api.resource(sagaId, id).then(setEditing).catch((e: Error) => setEditError(e.message))
  }

  useEffect(() => {
    if (resourceId === null) return setSheet(null)
    setError('')
    api.sheet(sagaId, resourceId, setId, actorId).then(setSheet).catch((e: Error) => setError(e.message))
  }, [sagaId, resourceId, setId, actorId, refreshKey, ran])

  const shown = sheet && sheet.resource_id === resourceId ? sheet : null
  // Changing a value from the sheet (plan 58): the ones the server says this viewer may change, with their number known
  const [pop, setPop] = useState<{ value: DisplayValue; anchor: Anchor } | null>(null)
  const [changeError, setChangeError] = useState('')
  const mayChange = (v: DisplayValue) => editable && Boolean(shown?.editable?.includes(v.key)) && numberOf(v) !== undefined
  // Rolling a value (plan 112): on a Stage with a Dice roller, a variable's named rolls; a value that can be changed
  // is changed instead. An instance's values are its card's: the roller reads the character's, so not those.
  const stageRolls = useStageRolls()
  const paused = useStagePaused()
  const mayRoll = Boolean(stageRolls && saga && !shown?.instance && (saga.isAdmin || !paused))
  const rollsOf = (v: DisplayValue) => (mayRoll && !mayChange(v) ? namedRollsOf(saga?.ruleset, v.key, stageRolls!.types) : [])
  const [rollPop, setRollPop] = useState<{ value: DisplayValue; rolls: NamedRoll[]; anchor: Anchor } | null>(null)
  const mark = (v: DisplayValue) => {
    const rollable = rollsOf(v).length > 0
    return { ...v, changeable: mayChange(v) || rollable, rollable }
  }
  const marked = shown && (editable || mayRoll) ? { ...shown, immersive: shown.immersive.map(mark), informative: shown.informative.map(mark) } : shown
  const onValueClick: ValueClick | undefined = editable || mayRoll ? (value, element) => {
    if (mayChange(value)) return setPop({ value, anchor: anchorOf(element) })
    const rolls = rollsOf(value)
    if (rolls.length) setRollPop({ value, rolls, anchor: anchorOf(element) })
  } : undefined
  // Rolled: the sheet closes, the dice are on the Stage behind it
  const rollIt = (value: DisplayValue, roll: NamedRoll) => {
    setRollPop(null)
    if (resourceId === null || !stageRolls) return
    setChangeError('')
    api.act(sagaId, stageRolls.setId, 'variable.roll', { resource_id: resourceId, variable: value.key, roll: roll.key })
      .then(onClose).catch((e: Error) => setChangeError(e.message))
  }
  const commit = (value: DisplayValue, next: number) => {
    setPop(null)
    if (resourceId === null) return
    if (value.type === 'counter' && value.max !== undefined) next = Math.max(value.min ?? 0, Math.min(value.max, next)) // its min and max
    if (next === numberOf(value)) return
    setChangeError('')
    // The DM on a card: through the card (an instance keeps its own values); anyone else: the character (the server
    // checks what they may change)
    const card = saga?.isAdmin && actorId
    const change = value.type === 'counter'
      ? card ? api.actorCounter(sagaId, actorId!, value.key, { current: next }) : api.changeCounter(sagaId, resourceId, value.key, { current: next })
      : card ? api.actorValues(sagaId, actorId!, { [value.key]: next }) : api.updateResource(sagaId, resourceId, { attributes: { [value.key]: next } })
    void (change as Promise<unknown>).then(() => setRan((n) => n + 1)).catch((e: Error) => setChangeError(e.message))
  }
  // Plan 89: one compact row of controls (the mode, then icons: their names in tooltips); the sheet showing the name
  // itself (immersive, its template's top), the header doesn't repeat it
  const named = mode === 'immersive' && Boolean(shown?.immersive.some((v) => v.key === '@name'))
  return (
    <Modal
      open={resourceId !== null}
      title={shown ? (shown.name ?? '???') : ''}
      onClose={onClose}
      className={`sheet-modal mode-${mode} ${named ? 'named' : ''}`}
      actions={
        <div className="sheet-tools">
          <Segmented<SheetMode> value={mode} options={[['immersive', 'Immersive'], ['informative', 'Informative']]} onChange={setMode} />
          <span className="spacer" />
          {shown && resourceId !== null && <RelationshipsButton compact subject={{ id: resourceId, name: shown.name ?? '???', kind: 'character' }} />}
          {saga && shown && resourceId !== null && <DocumentsButton compact subject={{ id: resourceId, name: shown.name ?? '???', kind: 'character' }} />}
          {saga && shown && resourceId !== null && (saga.isAdmin || mayEdit) && <FeaturesButton resourceId={resourceId} name={shown.name ?? '???'} />}
          {/* An instance keeps its own values: actions are the character's */}
          {saga && shown && resourceId !== null && !shown.instance && (
            <ActionsButton compact key={resourceId} resourceId={resourceId} name={shown.name ?? '???'} onRan={() => setRan((n) => n + 1)} />
          )}
          {saga?.isAdmin && shown?.instance && actorId && (
            <button className="small icon-tool" onClick={() => setInstanceActions(true)} title="Actions: on its own values" aria-label="Actions"><span aria-hidden>⚡</span></button>
          )}
          {saga?.isAdmin && shown && resourceId !== null && (
            <button className="small icon-tool" onClick={(e) => setConditionsAt(anchorOf(e.currentTarget))} title="Conditions: put one on it" aria-label="Conditions"><span aria-hidden>✦</span></button>
          )}
          {(onEdit || mayEdit) && resourceId !== null && (
            <button className="small sheet-edit" onClick={() => edit(resourceId)} title="Edit the character, in its editor" aria-label="Edit"><span aria-hidden>✎</span> Edit</button>
          )}
        </div>
      }
    >
      {error && <div className="error">{error}</div>}
      {editError && <div className="error" onClick={() => setEditError('')}>{editError}</div>}
      {changeError && <div className="error" onClick={() => setChangeError('')}>{changeError}</div>}
      {marked ? <SheetView sheet={marked} mode={mode} onValueClick={onValueClick} /> : !error && <p className="muted">Loading…</p>}
      {pop && (
        <Popover anchor={pop.anchor} onClose={() => setPop(null)} className="value-pop">
          <ValueEditor attr={pop.value} onCommit={(next) => commit(pop.value, next)} />
        </Popover>
      )}
      {rollPop && (
        <Popover anchor={rollPop.anchor} onClose={() => setRollPop(null)} className="value-pop roll-pop">
          <div className="roll-pick" role="group" aria-label={`Roll ${rollPop.value.label}`}>
            <strong>Roll {rollPop.value.label}</strong>
            {rollPop.rolls.map((r) => <button key={r.key} className="small primary" onClick={() => rollIt(rollPop.value, r)}>{r.name}</button>)}
          </div>
        </Popover>
      )}
      {conditionsAt && shown && resourceId !== null && (
        <Popover anchor={conditionsAt} onClose={() => setConditionsAt(null)} className="cond-pop">
          <ConditionsGrid targets={[shown.instance && actorId ? ['instance', actorId] : ['character', resourceId]]} name={shown.real_name ?? shown.name ?? '?'}
            onDone={() => setConditionsAt(null)} />
        </Popover>
      )}
      {instanceActions && actorId && (
        <Modal open title={`${shown?.real_name ?? shown?.name ?? ''}: actions`} onClose={() => { setInstanceActions(false); setRan((n) => n + 1) }}>
          <InstanceActions actorId={actorId} />
        </Modal>
      )}
      {editing && (
        <Modal open full title={editing.name ?? '???'} onClose={() => setEditing(null)}>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <CharacterForm tabbed key={editing.id} kind="character" resource={editing}
              onDone={(saved) => { setEditing(null); if (saved) setRan((n) => n + 1); else onClose() /* deleted */ }} />
          </Suspense>
        </Modal>
      )}
      {shown?.real_name && shown.player_name !== shown.real_name && (
        <p className="muted small sheet-note">Players see this character as {shown.player_name ?? '???'}.</p>
      )}
    </Modal>
  )
}
