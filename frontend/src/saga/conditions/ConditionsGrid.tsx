/**
 * The DM's Conditions grid (plan 76): the template's conditions as icons, the recent ones first, a search, and the
 * ad-hoc field (what's typed, put on as it is). One click puts one on; ⋯ sets the time, level, parameters, source
 * and hidden first. Opened from a card's menu, a token's menu, a sheet.
 */
import { useEffect, useMemo, useState } from 'react'
import { api } from '../../api'
import type { ConditionDef, CreatureRef, PickableCreature } from '../../api/types'
import { useOptionalSaga } from '../SagaContext'
import { ChipIcon } from './ConditionChips'
import { conditionsChanged, recentConditions, rememberCondition, sortedConditions } from './conditions'

interface Options { rounds: string; level: number; params: Record<string, number | string>; source: string; hidden: boolean }
const NO_OPTIONS: Options = { rounds: '', level: 1, params: {}, source: '', hidden: false }

export default function ConditionsGrid({ targets, name, source = null, onDone }: {
  targets: CreatureRef[]
  /** Who gets it (the title). */
  name: string
  /** Its source unless ⋯ says otherwise: the creature whose turn it is (none outside turns). */
  source?: CreatureRef | null
  onDone: (applied?: string) => void
}) {
  const saga = useOptionalSaga()
  const defs = useMemo(() => saga?.ruleset.conditions ?? [], [saga?.ruleset])
  const [search, setSearch] = useState('')
  const [more, setMore] = useState(false)
  const [picked, setPicked] = useState<ConditionDef | null>(null)
  const start: Options = { ...NO_OPTIONS, source: source ? JSON.stringify(source) : '' }
  const [options, setOptions] = useState<Options>(start)
  const [creatures, setCreatures] = useState<PickableCreature[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const recent = useMemo(() => (saga ? recentConditions(saga.sagaId) : []), [saga])
  const shown = sortedConditions(defs, recent, search)
  const typed = search.trim()
  const exact = defs.some((d) => d.name.toLowerCase() === typed.toLowerCase())

  useEffect(() => {
    if (more && saga) api.conditionCreatures(saga.sagaId).then(setCreatures, () => setCreatures([]))
  }, [more, saga])

  if (!saga) return null
  const apply = (def: ConditionDef | null) => {
    if (more && def && picked?.key !== def.key) {
      // With ⋯ open, a first click picks it (its own parameters and levels show); the button puts it on
      setPicked(def)
      setOptions({ ...start, params: Object.fromEntries(def.params.map((p) => [p.key, p.default])) })
      return
    }
    setBusy(true)
    setError('')
    const rounds = options.rounds.trim() ? Number(options.rounds) : null
    const sourceRef = options.source ? (JSON.parse(options.source) as CreatureRef) : null
    api.applyCondition(saga.sagaId, {
      targets, key: def?.key ?? null, name: def ? undefined : typed, source: sourceRef,
      ...(more ? { rounds, level: options.level, params: options.params, hidden: options.hidden } : {}),
    }).then((result) => {
      if (def) rememberCondition(saga.sagaId, def.key)
      conditionsChanged()
      onDone(`${result.condition} on ${result.applied.join(', ')}`)
    }, (e: Error) => setError(e.message)).finally(() => setBusy(false))
  }

  return (
    <div className="cond-grid-pop" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="cond-grid-head">
        <span className="menu-title">Conditions · {name}</span>
        <button type="button" className={`small ${more ? 'on' : ''}`} onClick={() => { setMore(!more); setPicked(null) }} title="Time, level, parameters, source, hidden">⋯</button>
      </div>
      <input autoFocus className="cond-search" placeholder="Search, or type a new one…" value={search} onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          if (shown.length === 1) apply(shown[0])
          else if (typed && !exact) apply(null)
        }} />
      <div className="cond-grid">
        {shown.map((d) => (
          <button key={d.key} type="button" disabled={busy} className={`cond-tile ${picked?.key === d.key ? 'on' : ''}`} title={d.description || d.name} onClick={() => apply(d)}>
            <ChipIcon chip={d} size="m" />
            <span className="cond-tile-name">{d.name}</span>
          </button>
        ))}
        {typed && !exact && (
          <button type="button" disabled={busy} className="cond-tile ad-hoc" title="A condition of this time only (its menu can add it to the template)" onClick={() => apply(null)}>
            <ChipIcon chip={{ icon: typed.slice(0, 1).toUpperCase(), color: '#9b7bd8' }} size="m" />
            <span className="cond-tile-name">＋ “{typed}”</span>
          </button>
        )}
        {!shown.length && !typed && <p className="muted small">No conditions in the template yet: type one to put it on (Template › Conditions makes them for good).</p>}
      </div>
      {more && (
        <div className="cond-options">
          <label className="field">
            <span className="field-label">Rounds</span>
            <input type="number" min={1} max={1000} placeholder="its own" value={options.rounds} onChange={(e) => setOptions({ ...options, rounds: e.target.value })} />
          </label>
          {picked && picked.levels > 1 && (
            <label className="field">
              <span className="field-label">Level</span>
              <input type="number" min={1} max={picked.levels} value={options.level} onChange={(e) => setOptions({ ...options, level: Math.max(1, Math.min(picked.levels, Number(e.target.value) || 1)) })} />
            </label>
          )}
          {picked?.params.map((p) => (
            <label key={p.key} className="field">
              <span className="field-label">{p.name}</span>
              <input type={p.type === 'number' ? 'number' : 'text'} value={String(options.params[p.key] ?? p.default)}
                onChange={(e) => setOptions({ ...options, params: { ...options.params, [p.key]: p.type === 'number' ? Number(e.target.value) : e.target.value } })} />
            </label>
          ))}
          <label className="field">
            <span className="field-label">Source</span>
            <select value={options.source} onChange={(e) => setOptions({ ...options, source: e.target.value })}>
              <option value="">None</option>
              {source && !creatures.some((c) => c.ref[0] === source[0] && c.ref[1] === source[1]) && (
                <option value={JSON.stringify(source)}>Whose turn it is</option>
              )}
              {creatures.map((c) => <option key={c.ref.join(':')} value={JSON.stringify(c.ref)}>{c.name}</option>)}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={options.hidden} onChange={(e) => setOptions({ ...options, hidden: e.target.checked })} /> Hidden from players
          </label>
          <button type="button" className="primary small" disabled={busy || (!picked && !(typed && !exact))} onClick={() => apply(picked)}>
            {picked ? `Put ${picked.name} on` : typed && !exact ? `Put “${typed}” on` : 'Pick a condition'}
          </button>
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
