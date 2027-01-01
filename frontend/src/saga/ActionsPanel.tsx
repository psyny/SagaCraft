/**
 * A character's, item's or group's actions (the Saga template's rules): what each does, Run, and what changed.
 * Characters list their party's actions too (those this member may run; the DM: all). The server decides who
 * may run what and works everything out: this only shows it. See docs/implementation/30-actions-and-calculated-variables.md.
 */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { ActionOffer, ActionResult, CreatureRef, ResourceActions } from '../api/types'
import Modal from '../components/Modal'
import { sections } from './actionChain'
import { describeAction, describeRoll, rulesetNames, WHO_LABELS } from './actions'
import { ActionIcon } from './conditions/IconField'
import PickCreatures from './conditions/PickCreatures'
import { useOptionalSaga, useSaga } from './SagaContext'

/** What it runs on: a character or item, a group, or (plan 76) an instance: a card's own values. */
type Target = { resourceId: number } | { groupId: number } | { actorId: number }

/** A character's or item's actions (null while loading, or when it has none to show). */
export function useResourceActions(sagaId: number, resourceId: number | null | undefined) {
  const [data, setData] = useState<ResourceActions | null>(null)
  const load = useCallback(() => {
    if (!resourceId) return setData(null)
    api.resourceActions(sagaId, resourceId).then(setData).catch(() => setData(null))
  }, [sagaId, resourceId])
  useEffect(load, [load])
  const any = Boolean(data && (data.actions.length || data.party?.actions.length))
  return { data, any, reload: load }
}

function ActionRow({ action, target, onRan }: { action: ActionOffer; target: Target; onRan: (result: ActionResult | null, error?: string) => void }) {
  const { sagaId, ruleset } = useSaga()
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const { nameOf, actionName, conditionName } = rulesetNames(ruleset)
  const lines = describeAction(action, nameOf, actionName, conditionName)
  const run = async (targets?: CreatureRef[]) => {
    setBusy(true)
    try {
      const result = 'resourceId' in target
        ? await api.runResourceAction(sagaId, target.resourceId, action.key, targets)
        : 'actorId' in target ? await api.runInstanceAction(sagaId, target.actorId, action.key, targets)
          : await api.runGroupAction(sagaId, target.groupId, action.key, targets)
      setPicking(false)
      onRan(result)
    } catch (e) {
      onRan(null, (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className={`action-row ${action.can ? '' : 'off'}`}>
      <div className="action-text">
        <strong><ActionIcon icon={action.icon} color={action.icon_color} />{action.name}{action.activation && <span className="chip small">{action.activation}</span>}</strong>
        {action.description && <span className="muted small">{action.description}</span>}
        {lines.length > 0 && <span className="action-does small">{lines.join(' · ')}</span>}
        {picking && <PickCreatures sagaId={sagaId} action={action.name} busy={busy} onRun={(targets) => void run(targets)} onCancel={() => setPicking(false)} />}
      </div>
      {action.can
        ? !picking && <button className="small primary" disabled={busy} onClick={() => (action.picks ? setPicking(true) : void run())}>{busy ? '…' : action.picks ? 'Run…' : 'Run'}</button>
        : <span className="muted small" title="Who can run it">{WHO_LABELS[action.who]}</span>}
    </li>
  )
}

export function ResultNote({ result, error, onClose }: { result: ActionResult | null; error: string; onClose: () => void }) {
  const saga = useOptionalSaga()
  const [undone, setUndone] = useState<string | null>(null)
  // Its details open on demand (＋): it is a summary first, so it takes little room over the Stage
  const [open, setOpen] = useState(false)
  useEffect(() => { setUndone(null); setOpen(false) }, [result])
  if (error) return <div className="error" onClick={onClose}>{error}</div>
  if (!result) return null
  // Plan 75: the DM's run from a Stage is a step of its undo: Undo here takes it back (even with others after it)
  const step = saga?.isAdmin ? result.step : undefined
  const undo = () => {
    if (!step || !saga) return
    api.undoStage(saga.sagaId, step.stage_id, step.stack, step.id)
      .then((r) => setUndone(r.kept.length ? `Undone (${r.kept.join('; ')})` : 'Undone'))
      .catch((e: Error) => setUndone(e.message))
  }
  const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : null)
  const details = result.secret ? 0 : result.changes.length + (result.conditions?.length ?? 0) + (result.rolls?.length ?? 0)
  const summary = undone ?? (result.secret ? 'Done: only the DM is told the result.'
    : [count(result.changes.length, 'change'), count(result.conditions?.length ?? 0, 'effect'), count(result.rolls?.length ?? 0, 'roll')].filter(Boolean).join(' · ')
      || 'Done (nothing you see changed).')
  return (
    <div className="notice action-result" role="status">
      <div className="action-notice-head">
        <div className="action-notice-text">
          <strong>{result.action}</strong> <span className="muted small">{summary}</span>
        </div>
        <div className="action-notice-buttons">
          {step && <button type="button" aria-label="Undo" title="Undo it" disabled={Boolean(undone)} onClick={undo}>↶</button>}
          {details > 0 && <button type="button" aria-label={open ? 'Less' : 'More'} aria-expanded={open} title={open ? 'Hide the details' : 'What it did'} onClick={() => setOpen(!open)}>{open ? '－' : '＋'}</button>}
          <button type="button" aria-label="Close" title="Close" onClick={onClose}>✕</button>
        </div>
      </div>
      {open && !result.secret && (
        <>
          {(result.changes.length > 0 || (result.conditions?.length ?? 0) > 0) && (
            <ul>
              {result.changes.map((c, i) => <li key={i}>{c.name} · {c.variable} {c.before} → <strong>{c.after}</strong></li>)}
              {result.conditions?.map((text, i) => <li key={`c${i}`}>✦ {text}</li>)}
            </ul>
          )}
          {(result.rolls?.length ?? 0) > 0 && (
            <ul className="action-rolls">
              {result.rolls!.map((r, i) => <li key={i} className="muted small">🎲 {r.thing}: {describeRoll(r)}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The actions of a character or item (`resourceId`, with `data` from useResourceActions) or of a group (`groupId`,
 * the DM's). `onRan` follows a run that changed something (reload what shows the values).
 */
export default function ActionsPanel({ resourceId, groupId, actorId, data, onRan }: {
  resourceId?: number; groupId?: number
  /** Plan 76: an instance (a card's own values): its actions are its character's type's, the DM's to run. */
  actorId?: number
  data?: ResourceActions | null; onRan?: (result: ActionResult) => void
}) {
  const { sagaId } = useSaga()
  const [groupList, setGroupList] = useState<ActionOffer[] | null>(null)
  const [result, setResult] = useState<ActionResult | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (groupId === undefined) return
    api.groupActions(sagaId, groupId).then(setGroupList).catch(() => setGroupList([]))
  }, [sagaId, groupId])
  const ran = (next: ActionResult | null, message = '') => {
    setResult(next)
    setError(message)
    if (next) onRan?.(next)
  }
  const note = <ResultNote result={result} error={error} onClose={() => { setResult(null); setError('') }} />

  if (groupId !== undefined) {
    if (groupList === null) return <p className="muted small">Loading…</p>
    if (!groupList.length) return <p className="muted small">No actions on groups yet (Saga → Template → Actions).</p>
    return (
      <div className="actions-panel">
        {note}
        <ul className="action-list">{groupList.map((a) => <ActionRow key={a.key} action={a} target={{ groupId }} onRan={ran} />)}</ul>
      </div>
    )
  }
  if (!data || (resourceId === undefined && actorId === undefined)) return <p className="muted small">Loading…</p>
  const own: Target = actorId !== undefined ? { actorId } : { resourceId: resourceId! }
  // Many actions (a class's picks each bring theirs): found by name or by how they're used
  const words = query.trim().toLowerCase()
  const listed = data.actions.filter((a) => !words || `${a.name} ${a.activation ?? ''}`.toLowerCase().includes(words))
  return (
    <div className="actions-panel">
      {note}
      {data.actions.length > 8 && (
        <input type="search" placeholder="Search its actions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search its actions" />
      )}
      {/* Plan 146: in sections by what they are like, each in alphabetical order */}
      {sections(listed).map((section) => (
        <section key={section.kind} className="action-group" aria-label={section.title}>
          <h4 className="action-group-title">{section.title} <span className="muted small">{section.actions.length}</span></h4>
          <ul className="action-list">{section.actions.map((a) => <ActionRow key={a.key} action={a} target={own} onRan={ran} />)}</ul>
        </section>
      ))}
      {data.party && data.party.actions.length > 0 && (
        <section className="action-group" aria-label={`Its party: ${data.party.name}`}>
          <h4 className="action-group-title">Its party: {data.party.name}</h4>
          <ul className="action-list">
            {data.party.actions.map((a) => <ActionRow key={a.key} action={a} target={{ groupId: data.party!.id }} onRan={ran} />)}
          </ul>
        </section>
      )}
      {!data.actions.length && !data.party?.actions.length && <p className="muted small">No actions for it.</p>}
    </div>
  )
}

/** "Actions" for a character sheet's header: shown when the character has actions to show; they open in a window. */
export function ActionsButton({ resourceId, name, onRan, compact = false }: { resourceId: number; name: string; onRan?: () => void; compact?: boolean }) {
  const { sagaId } = useSaga()
  const { data, any } = useResourceActions(sagaId, resourceId)
  const [open, setOpen] = useState(false)
  if (!any) return null
  return (
    <>
      <button className={`small ${compact ? 'icon-tool' : ''}`} onClick={() => setOpen(true)} title="Actions: rests and the Saga template's other actions"
        aria-label="Actions"><span aria-hidden>⚡</span>{!compact && ' Actions'}</button>
      <Modal open={open} full className="actions-modal" title={`${name}: actions`} onClose={() => setOpen(false)}>
        {open && <ActionsPanel resourceId={resourceId} data={data} onRan={() => onRan?.()} />}
      </Modal>
    </>
  )
}

/** Plan 76: an instance's actions (a card's own values), loaded for its card. */
export function InstanceActions({ actorId }: { actorId: number }) {
  const { sagaId } = useSaga()
  const [data, setData] = useState<ResourceActions | null>(null)
  useEffect(() => {
    api.instanceActions(sagaId, actorId).then(setData).catch(() => setData({ actions: [], party: null }))
  }, [sagaId, actorId])
  return <ActionsPanel actorId={actorId} data={data} />
}
