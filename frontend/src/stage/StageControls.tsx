/**
 * The Stage's own controls (plan 33): no Set needed. Stages (the DM's: make any Stage live in one pick; the Set bar's
 * first item, plan 45), EFX (the
 * DM's: the Stage's environment in one click, each EFX layer on or off) and Actions (the DM and players: pick what
 * kind of thing, which one, the action, Run). The DM gets them in the Set bar; players get the Action control on their
 * live Stage. Build's Stage panel turns them on or off. Plan 75: the DM's Undo and Redo (UndoControl).
 */
import { EchoSelect } from '../components/EchoControls'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { ActionActors, ActionResult, CreatureRef, StageSummary, StageView } from '../api/types'
import EyeIcon from '../components/EyeIcon'
import { ON_LABELS, type ActionOn } from '../saga/actions'
import { ResultNote } from '../saga/ActionsPanel'
import PickCreatures from '../saga/conditions/PickCreatures'
import RandomEnvironmentButton from '../saga/efx/RandomEnvironment'
import { EFX_LAYER_TYPES, LAYER_LABELS } from './sets/efx/types'
import type { StageEditor } from './types'
import { ActionsIcon, StagesIcon } from './SetIcons'

/** The DM's Stages control, first on the Set bar (plan 45): which Stage is live; picking one makes it live (on the
 *  Stages page it opens too). With nothing live (the Stage tab is dark) it's the bar's only control. */
export function StageSwitcher({ sagaId, editor }: { sagaId: number; editor?: StageEditor }) {
  const [stages, setStages] = useState<StageSummary[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.stages(sagaId).then(setStages).catch(() => setStages([])), [sagaId])
  useEffect(() => { void load() }, [load, editor?.stage.id, editor?.stage.is_live])
  const live = stages?.find((s) => s.is_live) ?? null
  const pick = async (stageId: number | null) => {
    setBusy(true)
    const go = () => api.setLive(sagaId, stageId)
    if (editor) await editor.run(go)
    else await go().catch(() => undefined)
    await load()
    setBusy(false)
    if (editor && stageId !== null && stageId !== editor.stage.id) editor.openStage?.(stageId)
  }
  return (
    <div className="stage-control stage-switcher">
      <StagesIcon size={18} />
      <span className={`stage-live-dot ${live ? 'on' : ''}`} title={live ? `${live.name} is live` : 'Nothing is live'} />
      <EchoSelect className="small" aria-label="The live Stage" title="The live Stage: pick one to make it live" value={live?.id ?? ''}
        disabled={busy || stages === null} onChange={(picked) => void pick(picked ? Number(picked) : null)}>
        <option value="">Nothing live</option>
        {(stages || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </EchoSelect>
      {editor && !editor.stage.is_live && <button className="small" disabled={busy} onClick={() => void pick(editor.stage.id)}>● Make this one live</button>}
    </div>
  )
}

/** The DM's EFX control: the Stage's environment, and the EFX layer Sets on or off (their eye). */
export function EfxControl({ stage, editor }: { stage: StageView; editor: StageEditor }) {
  if (!stage.efx) return null
  const layers = stage.sets.filter((s) => (EFX_LAYER_TYPES as readonly string[]).includes(s.type)).sort((a, b) => a.layer - b.layer)
  return (
    <div className="stage-control efx-control">
      <EchoSelect className="small efx-pick" aria-label="Environment" title="The Stage's environment" value={stage.efx.current ?? ''}
        onChange={(picked) => void editor.run(() => api.setStageEnvironment(editor.sagaId, stage.id, picked ? Number(picked) : null))}>
        <option value="">No environment</option>
        {stage.efx.environments.map((env) => <option key={env.id} value={env.id}>{env.name}</option>)}
      </EchoSelect>
      {/* Plan 92: a random one from the DM's choices, shown at once */}
      <RandomEnvironmentButton sagaId={editor.sagaId}
        generate={({ choices, tags }) => editor.run(async () => (await api.randomEnvironment(editor.sagaId, { choices, tags, stage_id: stage.id })).stage)} />
      {layers.map((s) => (
        <button key={s.id} className={`small toolbar-eye ${s.off ? 'off' : ''}`} aria-pressed={!s.off}
          title={s.off ? `${s.name}: put away (show it again)` : `${s.name}: hide it for now`}
          onClick={() => void editor.run(() => api.updateSet(editor.sagaId, s.id, { off: !s.off }))}>
          <EyeIcon open={!s.off} /> {LAYER_LABELS[s.type]}
        </button>
      ))}
      <Link className="small efx-link" to={`/s/${editor.sagaId}/efx`}>Environments →</Link>
    </div>
  )
}

const KINDS: ActionOn[] = ['character', 'item', 'group']

/** "All", first among the groups (plan 144). */
export const ALL_GROUPS = 0

/** Pure: the groups "All" covers (plan 145): the ones with a character on the Stage (all, when the list doesn't say). */
export function groupsHere(groups: ActionActors['group']): ActionActors['group'] {
  return groups.filter((g) => g.on_stage !== false)
}

/** Pure: the "All" entry: every action some group on the Stage has, in the order first met. */
export function allGroups(groups: ActionActors['group']): ActionActors['group'][number] {
  const actions: ActionActors['group'][number]['actions'] = []
  for (const group of groupsHere(groups)) for (const action of group.actions) if (!actions.some((a) => a.key === action.key)) actions.push(action)
  return { id: ALL_GROUPS, name: 'All', actions }
}

/** The Action control: what kind of thing, which one, the action, Run; the result just under it. The list is the
 *  member's (the DM: everything; a player: their characters, their items and groups). */
export function ActionControl({ sagaId, stageId }: { sagaId: number; stageId?: number }) {
  const [actors, setActors] = useState<ActionActors | null>(null)
  const [kind, setKind] = useState<ActionOn | null>(null)
  const [actorId, setActorId] = useState<number | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ActionResult | null>(null)
  const [error, setError] = useState('')
  const [picking, setPicking] = useState(false) // plan 76: its Conditions lines go on creatures it asks for
  // Plan 148: a group's action only on its characters with a card on this Stage (on at first)
  const [staged, setStaged] = useState(true)
  const load = useCallback(() => api.actionActors(sagaId, stageId).then(setActors).catch((e: Error) => setError(e.message)), [sagaId, stageId])
  useEffect(() => { void load() }, [load])
  if (!actors) return <span className="muted small">Loading actions…</span>
  const kinds = KINDS.filter((k) => actors[k].length > 0)
  if (!kinds.length) return <span className="muted small">No actions to run (Saga → Template → Actions).</span>
  const shownKind = kind && kinds.includes(kind) ? kind : kinds[0]
  // Groups start with "All" (plans 144, 145): every action some group on this Stage has, run on each of them that has it
  const all = allGroups(actors.group)
  const list = shownKind === 'group' ? [...(all.actions.length ? [all] : []), ...actors.group] : actors[shownKind]
  const actor = list.find((a) => a.id === actorId) ?? list[0]
  const action = actor.actions.find((a) => a.key === key) ?? actor.actions[0]
  const only = shownKind === 'group' && staged ? stageId : undefined
  const run = async (targets?: CreatureRef[]) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      if (shownKind === 'group' && actor.id === ALL_GROUPS) {  // one run: every group's characters show together
        const ids = groupsHere(actors.group).filter((g) => g.actions.some((a) => a.key === action.key)).map((g) => g.id)
        setResult(await api.runGroupsAction(sagaId, ids, action.key, targets, only))
      } else {
        setResult(shownKind === 'group' ? await api.runGroupAction(sagaId, actor.id, action.key, targets, only) : await api.runResourceAction(sagaId, actor.id, action.key, targets))
      }
      setPicking(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stage-control action-control">
      {kinds.length > 1 && (
        <select className="small" aria-label="Run an action on" value={shownKind}
          onChange={(e) => { setKind(e.target.value as ActionOn); setActorId(null); setKey('') }}>
          {kinds.map((k) => <option key={k} value={k}>{ON_LABELS[k]}</option>)}
        </select>
      )}
      <select className="small" aria-label="Which one" value={actor.id} onChange={(e) => { setActorId(Number(e.target.value)); setKey('') }}>
        {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <select className="small" aria-label="Action" value={action.key} title={action.description || undefined} onChange={(e) => setKey(e.target.value)}>
        {actor.actions.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
      </select>
      {shownKind === 'group' && stageId != null && (
        <label className="check small action-staged" title="On: only the group's characters with a card on this Stage (hidden ones too). Off: everyone in the group">
          <input type="checkbox" checked={staged} onChange={(e) => setStaged(e.target.checked)} /> Staged only
        </label>
      )}
      <button className="small primary" disabled={busy || picking} onClick={() => (action.picks ? setPicking(true) : void run())}>
        <ActionsIcon size={15} /> {action.picks ? 'Run…' : 'Run'}
      </button>
      {picking && (
        <div className="action-control-result">
          <PickCreatures sagaId={sagaId} action={action.name} busy={busy} onRun={(targets) => void run(targets)} onCancel={() => setPicking(false)} />
        </div>
      )}
      {(result || error) && (
        <div className="action-control-result">
          <ResultNote result={result} error={error} onClose={() => { setResult(null); setError('') }} />
        </div>
      )}
    </div>
  )
}

/** Plan 75: the DM's Undo and Redo, in the Set bar: Play's stack in Play, Build's in Build. The buttons name what
 *  they'd do; Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z (or Ctrl+Y) redoes (not while typing, nor while the map editor is
 *  open: it has its own). A notice says what was undone (and what was kept), with Redo. Commands: stage.undo,
 *  stage.redo. */
export function UndoControl({ stage, editor, stack }: { stage: StageView; editor: StageEditor; stack: 'play' | 'build' }) {
  const state = stage.undo?.[stack]
  const [notice, setNotice] = useState<{ key: number; text: string; kept: string[]; redo: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timer)
  }, [notice])
  const go = useCallback(async (again: boolean) => {
    if (busy || !(again ? state?.redo : state?.undo)) return
    setBusy(true)
    try {
      const result = again ? await api.redoStage(editor.sagaId, stage.id, stack) : await api.undoStage(editor.sagaId, stage.id, stack)
      editor.apply(result.stage)
      setNotice({ key: Date.now(), text: again ? `Redone: ${result.redone}` : `Undone: ${result.undone}`, kept: result.kept, redo: !again })
    } catch (e) {
      setNotice({ key: Date.now(), text: (e as Error).message, kept: [], redo: false })
    } finally {
      setBusy(false)
    }
  }, [busy, state?.undo, state?.redo, editor, stage.id, stack])
  // The shortcuts
  const latest = useRef(go)
  latest.current = go
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      const target = e.target as HTMLElement | null
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]'))) return
      if (document.querySelector('.map-editor')) return // the map editor's own undo
      e.preventDefault()
      void latest.current(key === 'y' || e.shiftKey)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <>
      <button className="set-bar-button control" aria-label="Undo" disabled={!state?.undo || busy}
        title={state?.undo ? `Undo: ${state.undo.label} (Ctrl+Z)` : `Nothing to undo in ${stack === 'build' ? 'Build' : 'Play'}`}
        onClick={() => void go(false)}><UndoGlyph /></button>
      <button className="set-bar-button control" aria-label="Redo" disabled={!state?.redo || busy}
        title={state?.redo ? `Redo: ${state.redo.label} (Ctrl+Shift+Z)` : 'Nothing to redo'}
        onClick={() => void go(true)}><UndoGlyph redo /></button>
      {notice && createPortal(
        <div key={notice.key} className="action-notices undo-notices" aria-live="polite">
          <div className="action-notice undo-notice" role="status" onClick={() => setNotice(null)}>
            <div>{notice.text}</div>
            {notice.kept.length > 0 && <ul>{notice.kept.map((k, i) => <li key={i} className="muted small">{k}</li>)}</ul>}
            {notice.redo && state?.redo && (
              <button type="button" className="small" onClick={(e) => { e.stopPropagation(); void go(true) }}>↷ Redo</button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

/** ↶ (or ↷): an arrow turning back. */
export function UndoGlyph({ redo = false, size = 18 }: { redo?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden style={redo ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M7.5 5.2 3.4 9l4.1 3.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.8 9h7.4a5 5 0 0 1 0 10H8.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
