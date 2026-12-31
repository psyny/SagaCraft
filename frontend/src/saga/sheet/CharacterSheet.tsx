import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { api } from '../../api'
import type { AbilityWays, DisplayValue, NamedRoll, Resource, Ruleset, Sheet, SheetEntry } from '../../api/types'
import Modal from '../../components/Modal'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import { borderGlow, BoxBorder } from '../../components/borders/Border'
import ValueEditor from '../../stage/sets/actorsScene/ValueEditor'
import { type ValueClick } from './SheetValue'
import { BlockClickContext, EntrySigilContext, EntryUseContext, type EntrySigil, type EntryUse, lookOf, PagedBody, SheetHeader, SheetPrint, type BlockClick } from './SheetPages'
import { RelationshipsButton } from '../lore/RelationshipsPanel'
import { DocumentsButton } from '../documents/DocumentsPanel'
import { ActionsButton, InstanceActions } from '../ActionsPanel'
import { FeaturesButton } from '../build/FeaturesPanel'
import ConditionsGrid from '../conditions/ConditionsGrid'
import { useConditionsChanged } from '../conditions/conditions'
import { useOptionalSaga } from '../SagaContext'
import { archetypesOf } from '../archetypes'
import { sigilSpell } from '../../spellbook/SigilView'
import { frameStyle } from '../../components/frame'
import { useStageRolls } from '../../stage/StageRolls'
import { useStagePaused } from '../../stage/StagePaused'

// The character editor, opened over the sheet (only when someone edits: it's big)
const CharacterForm = lazy(() => import('../CharacterForm'))

/**
 * A sheet on screen, drawn from what the server sent for this viewer with the look its template gives it: the header
 * (the picture, the name, the header's values) stays, and the page body shows one page at a time under it.
 */
export function SheetView({ sheet, onValueClick, pageHeight, fit }: {
  sheet: Sheet
  /** Numbers and counters can be clicked (a sheet drawn as a Stage card: the DM changes them). */
  onValueClick?: ValueClick
  /** A page's height in px (absent: the look's): a sheet drawn in a box of a set size. */
  pageHeight?: number
  /** In the sheet's modal: pages no taller than leaves the whole sheet in view. */
  fit?: boolean
}) {
  const look = lookOf(sheet)
  const border = sheet.borders?.informative
  const body = useMemo(() => sheet.informative.filter((i) => i.region === 'body'), [sheet.informative])
  return (
    <div className={`sheet sheet-informative ${sheet.frame && !border ? 'framed' : ''} ${border ? 'bordered' : ''} ${borderGlow(border, 5).className}`}
      style={{ ...frameStyle(sheet.frame), ...borderGlow(border, 5).style }}>
      {border && <BoxBorder border={border} base={5} />}
      <SheetHeader sheet={sheet} look={look} onValueClick={onValueClick} />
      <PagedBody items={body} look={look} onValueClick={onValueClick} pageHeight={pageHeight} fit={fit} />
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

/** The character sheet in a modal: its tools, and its paper pages to print or save as a PDF. */
export default function CharacterSheetModal({ sagaId, resourceId, setId, actorId, refreshKey, onClose, onEdit, editable = false }: ModalProps) {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  useEffect(() => setPrinting(false), [resourceId])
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
  const [pop, setPop] = useState<{ value: DisplayValue; anchor: Anchor; rolls?: NamedRoll[] } | null>(null)
  const [changeError, setChangeError] = useState('')
  const mayChange = (v: DisplayValue) => editable && Boolean(shown?.editable?.includes(v.key)) && numberOf(v) !== undefined
  // Rolling a value (plan 112): on a Stage with a Dice roller, a variable's named rolls; a value that can be changed
  // is changed instead. An instance's values are its card's: the roller reads the character's, so not those.
  const stageRolls = useStageRolls()
  const paused = useStagePaused()
  // Plan 120: theirs to roll (the DM, its players in control); a value that can be changed too gets both, and a
  // block's name rolls any of its values. On a player's character the DM gets each way twice: to roll it, and to ask
  // the player for it (as the tray's roll request does).
  const mayRoll = Boolean(stageRolls && saga && shown?.rolls !== false && !shown?.instance && (saga.isAdmin || !paused))
  const asks = Boolean(saga?.isAdmin && shown?.has_player)
  const rollsOf = (v: DisplayValue) => (mayRoll ? namedRollsOf(saga?.ruleset, v.key, stageRolls!.types) : [])
  // Plan 128: a spell read from the sheet is read with its sigil (what its category says draws one)
  const ruleset = saga?.ruleset
  const entrySigil = useMemo<EntrySigil | undefined>(() => {
    if (!ruleset) return undefined
    const byKey = archetypesOf(ruleset)
    return (entry) => {
      // (an entry is its archetype's: one that is used from the sheet says so, another is known by its id)
      const archetype = byKey.get(entry.use?.key ?? entry.id)
      const category = archetype && (ruleset.archetype_categories ?? []).find((c) => c.key === archetype.category)
      return archetype && category ? sigilSpell(archetype, category.sigil) : null
    }
  }, [ruleset])
  const [rollPop, setRollPop] = useState<{ name: string; picks: { value: DisplayValue; rolls: NamedRoll[] }[]; anchor: Anchor } | null>(null)
  const mark = (v: DisplayValue) => {
    const rollable = rollsOf(v).length > 0
    return { ...v, changeable: mayChange(v) || rollable, rollable }
  }
  const marked = useMemo(() => (shown && (editable || mayRoll) ? { ...shown, informative: shown.informative.map(mark) } : shown),
    [shown, editable, mayRoll, paused, stageRolls]) // eslint-disable-line react-hooks/exhaustive-deps
  const onValueClick: ValueClick | undefined = editable || mayRoll ? (value, element) => {
    const rolls = rollsOf(value)
    if (mayChange(value)) return setPop({ value, anchor: anchorOf(element), rolls })
    if (rolls.length) setRollPop({ name: value.label, picks: [{ value, rolls }], anchor: anchorOf(element) })
  } : undefined
  const onBlockClick: BlockClick | undefined = mayRoll ? (name, items, element) => {
    const picks = items.map((value) => ({ value, rolls: rollsOf(value) })).filter((p) => p.rolls.length)
    if (picks.length) setRollPop({ name, picks, anchor: anchorOf(element) })
  } : undefined
  // Rolled: the sheet closes, the dice are on the Stage behind it
  const rollIt = (value: DisplayValue, roll: NamedRoll, asking = false) => {
    setRollPop(null)
    setPop(null)
    if (resourceId === null || !stageRolls) return
    setChangeError('')
    const ask = () => api.setCommand(sagaId, stageRolls.setId, 'request.create', { resource_ids: [resourceId], variable: value.key, roll: roll.key })
    const sent = asking
      ? stageRolls.run ? stageRolls.run(ask) : ask()
      : api.act(sagaId, stageRolls.setId, 'variable.roll', { resource_id: resourceId, variable: value.key, roll: roll.key })
    void (sent as Promise<unknown>).then(onClose).catch((e: Error) => setChangeError(e.message))
  }
  const rollButtons = (value: DisplayValue, rolls: NamedRoll[], several: boolean, asking = false) => rolls.map((r) => (
    <button key={`${value.key}.${r.key}`} className={`small ${asking ? '' : 'primary'}`} title={asking ? `Ask ${shown?.name ?? 'its player'} for this roll` : undefined}
      onClick={() => rollIt(value, r, asking)}>{several ? `${value.label}: ${r.name}` : r.name}</button>
  ))
  // The ways to roll, and for the DM on a player's character the same ways again, asked of the player
  const rollGroups = (name: string, picks: { value: DisplayValue; rolls: NamedRoll[] }[], bare = false) => (
    <>
      <div className="roll-pick" role="group" aria-label={`Roll ${name}`}>
        <strong>{bare ? 'Roll' : `Roll ${name}`}</strong>
        {picks.map((p) => rollButtons(p.value, p.rolls, picks.length > 1))}
      </div>
      {asks && (
        <div className="roll-pick roll-ask" role="group" aria-label={`Ask for ${name}`}>
          <strong>Ask {shown?.name ?? 'the player'} to roll</strong>
          {picks.map((p) => rollButtons(p.value, p.rolls, picks.length > 1, true))}
        </div>
      )}
    </>
  )
  // Plan 122: using what the sheet lists (casting a spell): whoever rolls for the character; the ways are the server's
  const mayUse = Boolean(saga && shown?.rolls !== false && !shown?.instance && (saga.isAdmin || !paused))
  const [usePop, setUsePop] = useState<{ entry: SheetEntry; anchor: Anchor; ways: AbilityWays | null } | null>(null)
  const onEntryUse: EntryUse | undefined = mayUse && resourceId !== null ? (entry, element) => {
    if (!entry.use) return
    setChangeError('')
    const anchor = anchorOf(element)
    setUsePop({ entry, anchor, ways: null })
    api.abilityWays(sagaId, resourceId, entry.use.key)
      .then((ways) => setUsePop((p) => (p && p.entry.id === entry.id ? { ...p, ways } : p)))
      .catch((e: Error) => { setUsePop(null); setChangeError(e.message) })
  } : undefined
  // Used: on a Stage the sheet closes (the Stage shows it), elsewhere its values are read again
  const useIt = (entry: SheetEntry, action?: string) => {
    setUsePop(null)
    if (resourceId === null || !entry.use) return
    setChangeError('')
    api.useAbility(sagaId, resourceId, entry.use.key, action)
      .then(() => (stageRolls || setId != null || actorId != null ? onClose() : setRan((n) => n + 1)))
      .catch((e: Error) => setChangeError(e.message))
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
  // Plan 89: one compact row of controls (icons: their names in tooltips)
  return (
    <Modal
      open={resourceId !== null}
      title={shown ? (shown.name ?? '???') : ''}
      onClose={onClose}
      className="sheet-modal"
      actions={
        <div className="sheet-tools">
          <span className="spacer" />
          {shown && (
            <button className="small icon-tool" onClick={() => setPrinting(true)} title="Print, or save as a PDF" aria-label="Print"><span aria-hidden>🖶</span></button>
          )}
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
      <BlockClickContext.Provider value={onBlockClick}>
        <EntryUseContext.Provider value={onEntryUse}>
          <EntrySigilContext.Provider value={entrySigil}>
            {marked ? <SheetView sheet={marked} onValueClick={onValueClick} fit /> : !error && <p className="muted">Loading…</p>}
          </EntrySigilContext.Provider>
        </EntryUseContext.Provider>
      </BlockClickContext.Provider>
      {usePop && (
        <Popover anchor={usePop.anchor} onClose={() => setUsePop(null)} className="value-pop roll-pop">
          <div className="roll-pick" role="group" aria-label={`Use ${usePop.entry.name}`}>
            <strong>{usePop.entry.name}</strong>
            {!usePop.ways && <span className="muted small">Loading…</span>}
            {usePop.ways?.actions.map((a) => (
              <button key={a.key} className="small primary" disabled={!a.can} title={a.can ? undefined : "It can't be paid for now"}
                onClick={() => useIt(usePop.entry, a.key)}>{a.name}</button>
            ))}
            {usePop.ways?.free && (
              <button className={`small ${usePop.ways.actions.length ? '' : 'primary'}`} onClick={() => useIt(usePop.entry)}
                title="Nothing is spent">{usePop.ways.actions.length ? 'Without spending anything' : entrySigil?.(usePop.entry) ? 'Cast it' : 'Use it'}</button>
            )}
            {usePop.ways && !usePop.ways.free && !usePop.ways.actions.length && <span className="muted small">Nothing this character has can pay for it.</span>}
          </div>
        </Popover>
      )}
      {printing && shown && (
        <EntrySigilContext.Provider value={entrySigil}>
          <SheetPrint sheet={shown} onClose={() => setPrinting(false)} />
        </EntrySigilContext.Provider>
      )}
      {pop && (
        <Popover anchor={pop.anchor} onClose={() => setPop(null)} className="value-pop">
          <ValueEditor attr={pop.value} onCommit={(next) => commit(pop.value, next)} />
          {pop.rolls && pop.rolls.length > 0 && rollGroups(pop.value.label, [{ value: pop.value, rolls: pop.rolls }], true)}
        </Popover>
      )}
      {rollPop && (
        <Popover anchor={rollPop.anchor} onClose={() => setRollPop(null)} className="value-pop roll-pop">
          {rollGroups(rollPop.name, rollPop.picks)}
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
