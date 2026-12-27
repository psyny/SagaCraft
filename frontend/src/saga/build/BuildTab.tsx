/**
 * The character editor's Build tab (plan 100): the choices its template opens (a class and its level, a background,
 * skills, its class's picks...), its generated scores, and what's wrong or left to choose. The server works the build
 * out after every change (`check`); nothing is saved until the editor's Save.
 */
import { useMemo, useState } from 'react'
import type { ArchetypeDef, BuildCheck, BuildOption, CharacterBuild, OpenSlot, Ruleset, ScoreMethod } from '../../api/types'
import { archetypesOf } from '../archetypes'
import { replaces, requirementWords, scoreCost, shortNumber, slotProgress, slotState, withManual, withPick, withScore } from './build'
import RuleText from './RuleText'

const SCORES = '*:scores'
const BY_HAND = 'manual'

/** A character's variables' names by key (requirements name them). */
export function variableNames(ruleset: Ruleset): Record<string, string> {
  const out: Record<string, string> = {}
  for (const type of Object.values(ruleset.kinds.character?.types ?? {})) for (const a of type.attributes) out[a.key] = a.name
  for (const archetype of ruleset.archetypes ?? []) for (const v of archetype.variables) out[v.key] = v.name
  return out
}

/** An archetype's rules in full: its text, what each level or rank gives, what it needs. */
export function ArchetypeDetails({ archetype, level, ruleset }: { archetype: ArchetypeDef; level?: number; ruleset: Ruleset }) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const needs = requirementWords(archetype.requires, byKey, variableNames(ruleset))
  return (
    <div className="build-details">
      <RuleText text={archetype.text} />
      {(archetype.features ?? []).map((f, i) => (
        <div key={i} className={`build-feature ${level !== undefined && f.level > level ? 'later' : ''}`}>
          <strong>{f.name}</strong>
          {archetype.max_level > 1 && <span className="muted small"> · level {f.level}</span>}
          {f.activation && <span className="chip small">{f.activation}</span>}
          <RuleText text={f.text} />
        </div>
      ))}
      {needs.length > 0 && (
        <p className="muted small">Needs {needs.map((n) => `${n.text}${n.from > 1 ? ` (from its level ${n.from})` : ''}`).join('; ')}.</p>
      )}
    </div>
  )
}

function Stepper({ value, min, max, onChange, label, disabled = false }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; disabled?: boolean }) {
  return (
    <span className="build-stepper" role="group" aria-label={label}>
      <button type="button" className="small" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`${label}: one less`}>−</button>
      <span className="build-stepper-value">{value}</span>
      <button type="button" className="small" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label}: one more`}>＋</button>
    </span>
  )
}

function SlotPane({ slot, ruleset, build, disabled, onChange }: {
  slot: OpenSlot; ruleset: Ruleset; build: CharacterBuild; disabled: boolean; onChange: (next: CharacterBuild) => void
}) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  const [available, setAvailable] = useState(false)
  const left = slot.budget - slot.spent
  const one = replaces(slot)
  const words = query.trim().toLowerCase()
  const categories = (ruleset.archetype_categories ?? []).filter((c) => slot.options.some((o) => byKey.get(o.key)?.category === c.key))
  /** Why an option can't be taken now (the server's reason, or nothing left to spend). */
  const blockedNow = (option: BuildOption): string | null => {
    if (option.blocked) return option.blocked
    if (one) return null
    if (slot.mode === 'points' ? option.cost > left : left < 1 && option.level === 0) return slot.mode === 'points' ? 'not enough points' : 'no picks left'
    return null
  }
  const shown = slot.options.filter((option) => {
    const archetype = byKey.get(option.key)
    if (!archetype) return false
    if (category !== 'all' && archetype.category !== category) return false
    if (available && option.level === 0 && blockedNow(option)) return false
    return !words || `${archetype.name} ${archetype.description} ${(archetype.tags ?? []).join(' ')} ${archetype.activation ?? ''}`.toLowerCase().includes(words)
  })
  const set = (key: string, level: number) => onChange(withPick(build, slot, key, level))
  return (
    <section className="build-pane">
      <header className="build-pane-head">
        <h3>{slot.owner_name ? `${slot.owner_name}: ` : ''}{slot.name}</h3>
        <span className={`build-progress ${left < 0 ? 'over' : left === 0 ? 'done' : ''}`}>{slotProgress(slot)}{slot.optional ? ' (optional)' : ''}</span>
      </header>
      {slot.text && <p className="muted small">{slot.text}</p>}
      {slot.options.length > 8 && (
        <div className="build-filters">
          <input type="search" placeholder="Search by name or tag" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${slot.name}`} />
          <label className="check small"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> Only what it can take</label>
        </div>
      )}
      {categories.length > 1 && (
        <div className="chips small">
          <button type="button" className={`chip ${category === 'all' ? 'on' : ''}`} onClick={() => setCategory('all')}>All</button>
          {categories.map((c) => <button key={c.key} type="button" className={`chip ${category === c.key ? 'on' : ''}`} onClick={() => setCategory(c.key)}>{c.name}</button>)}
        </div>
      )}
      <ul className="build-options">
        {shown.map((option) => {
          const archetype = byKey.get(option.key)!
          const why = blockedNow(option)
          // Its level as the build has it now (the server's answer comes a moment later: quick taps each count)
          const mine = (build.picks[slot.path] ?? []).find((p) => p.key === option.key)
          const level = mine?.level ?? 0
          const picked = level > 0
          const levels = option.max > 1
          return (
            <li key={option.key} className={`build-option ${picked ? 'on' : ''} ${why && !picked ? 'blocked' : ''}`}>
              <div className="build-option-row">
                {levels && picked ? (
                  <Stepper value={level} min={0} max={disabled || why ? level : option.max} disabled={disabled}
                    onChange={(n) => set(option.key, n)} label={`${archetype.name}: level`} />
                ) : (
                  <button type="button" className={`small build-take ${picked ? 'on' : ''}`} disabled={disabled || (!picked && Boolean(why))}
                    aria-pressed={picked} aria-label={`${picked ? 'Take off' : 'Take'} ${archetype.name}`}
                    onClick={() => set(option.key, picked ? 0 : 1)}>{picked ? '✓' : '＋'}</button>
                )}
                <button type="button" className="build-option-name" aria-expanded={open === option.key} onClick={() => setOpen(open === option.key ? null : option.key)}>
                  <strong>{archetype.name}</strong>
                  {archetype.description && <span className="muted small"> {archetype.description}</span>}
                </button>
                {archetype.activation && <span className="chip small">{archetype.activation}</span>}
                {slot.mode === 'points' && <span className="muted small build-cost">{option.cost} pt{option.cost === 1 ? '' : 's'}{levels ? ' / rank' : ''}</span>}
                {levels && !picked && <span className="muted small">{option.max} {slot.mode === 'points' ? 'ranks' : 'levels'}</span>}
              </div>
              {why && !picked && <span className="build-why small">{why}</span>}
              {why && picked && levels && option.level < option.max && <span className="build-why small">Next: {why}</span>}
              {open === option.key && <ArchetypeDetails archetype={archetype} level={picked ? level : undefined} ruleset={ruleset} />}
            </li>
          )
        })}
        {!shown.length && <li className="muted small">Nothing matches.</li>}
      </ul>
    </section>
  )
}

function ScoresPane({ ruleset, build, check, disabled, onChange }: {
  ruleset: Ruleset; build: CharacterBuild; check: BuildCheck; disabled: boolean; onChange: (next: CharacterBuild) => void
}) {
  const scores = ruleset.creation!.scores!
  const names = variableNames(ruleset)
  const method: ScoreMethod | undefined = scores.methods.find((m) => m.key === build.scores?.method)
  const values = build.scores?.values ?? {}
  const left = check.scores?.left ?? []
  return (
    <section className="build-pane">
      <header className="build-pane-head">
        <h3>Scores</h3>
        {method?.kind === 'points' && check.scores && <span className={`build-progress ${(check.scores.spent ?? 0) > (check.scores.budget ?? 0) ? 'over' : ''}`}>{check.scores.spent ?? 0} of {check.scores.budget} points</span>}
      </header>
      <div className="chips">
        {scores.methods.map((m) => (
          <button key={m.key} type="button" disabled={disabled} className={`chip ${method?.key === m.key ? 'on' : ''}`} onClick={() => onChange(withScore(build, m.key))}>{m.name}</button>
        ))}
      </div>
      {!method && <p className="muted small">Pick how its scores are generated.</p>}
      {method && (
        <div className="build-scores">
          {scores.variables.map((key) => {
            const value = values[key]
            const set = (next: number | null) => onChange(withScore(build, method.key, key, next))
            return (
              <label key={key} className="build-score">
                <span>{names[key] ?? key}</span>
                {method.kind === 'array' ? (
                  <select value={value ?? ''} disabled={disabled} onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))}>
                    <option value="">—</option>
                    {[...(value !== undefined ? [value] : []), ...left].filter((n, i, all) => all.indexOf(n) === i).sort((a, b) => b - a)
                      .map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                ) : (
                  <input type="number" min={method.min} max={method.max} value={value ?? ''} disabled={disabled}
                    onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))} />
                )}
                {method.kind === 'points' && value !== undefined && <span className="muted small">{scoreCost(method, value) ?? '?'} pts</span>}
              </label>
            )
          })}
        </div>
      )}
      {method?.kind === 'array' && <p className="muted small">Left to assign: {left.length ? [...left].sort((a, b) => b - a).join(', ') : 'none'}.</p>}
      {method?.kind === 'points' && <p className="muted small">Each score from {method.min} to {method.max}; a higher score costs more points.</p>}
      {method?.kind === 'manual' && <p className="muted small">Type each score, from {method.min} to {method.max} (rolled at the table).</p>}
    </section>
  )
}

function ByHandPane({ ruleset, build, onChange }: { ruleset: Ruleset; build: CharacterBuild; onChange: (next: CharacterBuild) => void }) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase()
  const found = words ? (ruleset.archetypes ?? []).filter((a) => !build.manual.some((p) => p.key === a.key) && a.name.toLowerCase().includes(words)).slice(0, 12) : []
  const category = (key: string) => ruleset.archetype_categories?.find((c) => c.key === key)?.name ?? key
  return (
    <section className="build-pane">
      <header className="build-pane-head"><h3>Given by hand</h3></header>
      <p className="muted small">Archetypes you give it outside its choices (a boon, an odd case the rules don't cover). They count like any other, with no cost.</p>
      <ul className="build-options">
        {build.manual.map((p) => {
          const archetype = byKey.get(p.key)
          return (
            <li key={p.key} className="build-option on">
              <div className="build-option-row">
                {archetype && archetype.max_level > 1
                  ? <Stepper value={p.level} min={0} max={archetype.max_level} onChange={(n) => onChange(withManual(build, p.key, n))} label={`${archetype.name}: level`} />
                  : <button type="button" className="small build-take on" aria-label={`Take off ${archetype?.name ?? p.key}`} onClick={() => onChange(withManual(build, p.key, 0))}>✓</button>}
                <span className="build-option-name"><strong>{archetype?.name ?? p.key}</strong> <span className="muted small">{archetype ? category(archetype.category) : 'no longer in the template'}</span></span>
              </div>
            </li>
          )
        })}
      </ul>
      <input type="search" placeholder="Add an archetype: type its name" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Add an archetype by hand" />
      {found.length > 0 && (
        <ul className="build-options">
          {found.map((a) => (
            <li key={a.key} className="build-option">
              <div className="build-option-row">
                <button type="button" className="small build-take" aria-label={`Give ${a.name}`} onClick={() => { onChange(withManual(build, a.key, 1)); setQuery('') }}>＋</button>
                <span className="build-option-name"><strong>{a.name}</strong> <span className="muted small">{category(a.category)}</span></span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function BuildTab({ ruleset, build, check, error, byHand, disabled = false, onChange }: {
  ruleset: Ruleset
  build: CharacterBuild
  /** The build as the server worked it out (null: still asking). */
  check: BuildCheck | null
  error: string
  /** The DM: archetypes given by hand. */
  byHand: boolean
  disabled?: boolean
  onChange: (next: CharacterBuild) => void
}) {
  const [step, setStep] = useState<string | null>(null)
  if (!check) return <p className="muted">{error || 'Working out its build…'}</p>
  const hasScores = Boolean(ruleset.creation?.scores)
  const steps: string[] = [...(hasScores ? [SCORES] : []), ...check.slots.map((s) => s.path), ...(byHand ? [BY_HAND] : [])]
  // The step shown: the one picked, else the first with something left to choose
  const firstOpen = check.issues.find((i) => i.level === 'todo' && i.path && steps.includes(i.path))?.path ?? steps[0]
  const current = step && steps.includes(step) ? step : firstOpen
  // Once something changes, the step shown stays (it doesn't jump on to the next thing left to choose)
  const change = (next: CharacterBuild) => { if (!step) setStep(current); onChange(next) }
  const slot = check.slots.find((s) => s.path === current)
  const errors = check.issues.filter((i) => i.level === 'error')
  const todos = check.issues.filter((i) => i.level === 'todo')
  const scoreIssues = check.issues.filter((i) => i.path === SCORES)
  const scoreState = scoreIssues.some((i) => i.level === 'error') ? 'error' : scoreIssues.length ? 'todo' : 'done'
  return (
    <div className="build-tab">
      {error && <div className="error">{error}</div>}
      <nav className="build-steps" aria-label="Its choices">
        {errors.length > 0 && (
          <div className="build-issues error">
            <strong>Not allowed</strong>
            <ul>{errors.map((i, n) => <li key={n}><button type="button" className="link-button" onClick={() => i.path && steps.includes(i.path) && setStep(i.path)}>{i.text}</button></li>)}</ul>
          </div>
        )}
        <p className={`build-summary small ${check.legal && !todos.length ? 'done' : ''}`}>
          {errors.length ? `${errors.length} thing${errors.length > 1 ? 's' : ''} to fix` : todos.length ? `${todos.length} still to choose` : 'Complete: nothing left to choose.'}
        </p>
        {hasScores && (
          <button type="button" className={`build-step ${current === SCORES ? 'on' : ''}`} onClick={() => setStep(SCORES)}>
            <span className={`build-dot ${scoreState}`} aria-hidden /><span className="build-step-name">Scores</span>
            <span className="muted small">{scoreState === 'done' ? 'set' : scoreState === 'error' ? 'check' : 'to set'}</span>
          </button>
        )}
        {check.slots.map((s) => {
          const state = slotState(s, check)
          return (
            <button key={s.path} type="button" className={`build-step ${current === s.path ? 'on' : ''}`} onClick={() => setStep(s.path)}>
              <span className={`build-dot ${state}`} aria-hidden />
              <span className="build-step-name">{s.owner_name && <span className="muted small">{s.owner_name} · </span>}{s.name}</span>
              <span className="muted small">{s.spent}/{s.budget}</span>
            </button>
          )
        })}
        {byHand && (
          <button type="button" className={`build-step ${current === BY_HAND ? 'on' : ''}`} onClick={() => setStep(BY_HAND)}>
            <span className="build-dot done" aria-hidden /><span className="build-step-name">Given by hand</span>
            <span className="muted small">{build.manual.length || ''}</span>
          </button>
        )}
        {check.changes.length > 0 && (
          <div className="build-changes small">
            <strong>With Save</strong>
            <ul>{check.changes.map((c) => <li key={c.key}>{c.name}: {shortNumber(c.from)} → {shortNumber(c.to)}</li>)}</ul>
          </div>
        )}
      </nav>
      {current === SCORES && hasScores ? <ScoresPane ruleset={ruleset} build={build} check={check} disabled={disabled} onChange={change} />
        : current === BY_HAND ? <ByHandPane ruleset={ruleset} build={build} onChange={change} />
          : slot ? <SlotPane key={slot.path} slot={slot} ruleset={ruleset} build={build} disabled={disabled} onChange={change} />
            : <p className="muted">This template has no choices to make.</p>}
    </div>
  )
}
