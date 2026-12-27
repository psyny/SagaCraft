/**
 * The character editor's Build tab (plan 100): the choices its template opens (a class and its level, a background,
 * skills, its class's picks...), its generated scores, and what's wrong or left to choose. The server works the build
 * out after every change (`check`); nothing is saved until the editor's Save.
 */
import { useMemo, useState, type ReactNode } from 'react'
import type { ArchetypeDef, BuildCheck, BuildOption, CharacterBuild, GuidanceTheme, OpenSlot, Ruleset, ScoreMethod } from '../../api/types'
import Picture from '../../components/Picture'
import { archetypesOf } from '../archetypes'
import { replaces, requirementWords, rolledDice, rollWords, scoreCost, shortNumber, slotProgress, slotState, withManual, withPick, withScore, withScoreSet } from './build'
import { byFit, fitOf, planLeft, tagName, themeOf, themesOf, withThemeScores } from './guidance'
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
  const theme = themeOf(ruleset, build)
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
  // With a theme: its plan's picks first, then what fits it best
  const shown = byFit(slot.options, theme, byKey).filter((option) => {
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
          const fit = fitOf(theme, archetype)
          return (
            <li key={option.key} className={`build-option ${picked ? 'on' : ''} ${why && !picked ? 'blocked' : ''} ${fit.planned ? 'planned' : fit.score ? 'fits' : ''}`}>
              <div className="build-option-row">
                {levels && picked ? (
                  <Stepper value={level} min={0} max={disabled || why ? level : option.max} disabled={disabled}
                    onChange={(n) => set(option.key, n)} label={`${archetype.name}: level`} />
                ) : (
                  <button type="button" className={`small build-take ${picked ? 'on' : ''}`} disabled={disabled || (!picked && Boolean(why))}
                    aria-pressed={picked} aria-label={`${picked ? 'Take off' : 'Take'} ${archetype.name}`}
                    onClick={() => set(option.key, picked ? 0 : 1)}>{picked ? '✓' : '＋'}</button>
                )}
                {archetype.picture?.url && <Picture url={archetype.picture.url} mode="full" className="build-option-pic" />}
                <button type="button" className="build-option-name" aria-expanded={open === option.key} onClick={() => setOpen(open === option.key ? null : option.key)}>
                  <strong>{archetype.name}</strong>
                  {archetype.description && <span className="muted small"> {archetype.description}</span>}
                </button>
                {archetype.activation && <span className="chip small">{archetype.activation}</span>}
                {slot.mode === 'points' && <span className="muted small build-cost">{option.cost} pt{option.cost === 1 ? '' : 's'}{levels ? ' / rank' : ''}</span>}
                {levels && !picked && <span className="muted small">{option.max} {slot.mode === 'points' ? 'ranks' : 'levels'}</span>}
              </div>
              {theme && fit.planned && (
                <span className="build-fit planned small">★ {theme.name} takes it{fit.planned.level > 1 ? ` to ${fit.planned.level}` : ''}{fit.planned.note ? `: ${fit.planned.note}` : ''}</span>
              )}
              {theme && !fit.planned && fit.score > 0 && <span className="build-fit small">Fits {theme.name}: {fit.tags.map((t) => tagName(ruleset, t)).join(', ')}</span>}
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

function ScoresPane({ ruleset, build, check, disabled, onChange, onRoll }: {
  ruleset: Ruleset; build: CharacterBuild; check: BuildCheck; disabled: boolean; onChange: (next: CharacterBuild) => void
  /** Rolls a method's score sets on the server (undefined: this member can't roll now). */
  onRoll?: (method: string) => Promise<void>
}) {
  const [rolling, setRolling] = useState(false)
  const [rollError, setRollError] = useState('')
  const roll = (key: string) => {
    if (!onRoll) return
    setRolling(true)
    setRollError('')
    onRoll(key).catch((e: Error) => setRollError(e.message)).finally(() => setRolling(false))
  }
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
      {(() => {
        const theme = themeOf(ruleset, build)
        if (!theme || !Object.keys(theme.scores).length || method?.kind === 'roll' || disabled) return null
        return <div><button type="button" className="small" onClick={() => onChange(withThemeScores(build, theme, ruleset))}>★ Use {theme.name}'s scores</button>
          <span className="muted small"> {scores.variables.map((key) => `${names[key] ?? key} ${theme.scores[key] ?? '—'}`).join(' · ')}</span></div>
      })()}
      {method?.text && <p className="muted small">{method.text}</p>}
      {method?.kind === 'roll' && (() => {
        const rolled = build.rolls?.method === method.key ? build.rolls.sets : check.scores?.sets ?? []
        const chosen = build.scores?.set ?? (rolled.length === 1 ? 0 : null)
        return (
          <div className="build-rolls">
            <p className="muted small">Each score: {rollWords(method)}.{method.sets > 1 ? ` ${method.sets} sets are rolled: pick one.` : ''}
              {method.order === 'rolled' ? ' Scores go in the order they fell.' : ' Place each score where you want it.'}
              {' '}The app rolls, once: every die stays on the sheet for the DM.</p>
            {rollError && <div className="error">{rollError}</div>}
            {!rolled.length && <button type="button" className="primary" disabled={disabled || rolling || !onRoll} onClick={() => roll(method.key)}>🎲 Roll{method.sets > 1 ? ` ${method.sets} sets` : ''}</button>}
            {!rolled.length && !onRoll && <p className="muted small">Rolled once the character is created.</p>}
            {rolled.map((scoresOf, i) => (
              <button key={i} type="button" className={`build-roll-set ${chosen === i ? 'on' : ''}`} aria-pressed={chosen === i}
                disabled={disabled || rolled.length === 1} onClick={() => onChange(withScoreSet(build, method.key, i))}>
                {rolled.length > 1 && <span className="build-roll-name">Set {i + 1}</span>}
                {scoresOf.map((score, j) => (
                  <span key={j} className="build-roll-score">
                    <strong>{score.total}</strong>
                    <span className="build-roll-dice">{rolledDice(score).map((d, k) => <span key={k} className={d.dropped ? 'dropped' : ''}>{d.value}</span>)}</span>
                  </span>
                ))}
                <span className="muted small build-roll-total">total {scoresOf.reduce((sum, score) => sum + score.total, 0)}</span>
              </button>
            ))}
            {rolled.length > 0 && onRoll && !disabled && <button type="button" className="small ghost" disabled={rolling} onClick={() => roll(method.key)}>🎲 Roll again (the DM)</button>}
          </div>
        )
      })()}
      {method && !(method.kind === 'roll' && (!(check.scores?.sets ?? build.rolls?.sets ?? []).length || (build.scores?.set ?? check.scores?.set ?? null) === null)) && (
        <div className="build-scores">
          {scores.variables.map((key) => {
            const value = values[key]
            const set = (next: number | null) => onChange(withScore(build, method.key, key, next))
            return (
              <label key={key} className="build-score">
                <span>{names[key] ?? key}</span>
                {method.kind === 'roll' && method.order === 'rolled' ? (
                  <strong className="build-score-fixed">{check.scores?.placed?.[key] ?? value ?? '—'}</strong>
                ) : method.kind === 'array' || method.kind === 'roll' ? (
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
      {method?.kind === 'roll' && method.order === 'free' && (check.scores?.sets?.length ?? 0) > 0 && left.length > 0 && <p className="muted small">Left to place: {[...left].sort((a, b) => b - a).join(', ')}.</p>}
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

/** The guided editor's first step: the kind of character to be. Picking one orders and marks every choice after
 *  it; its plan can be taken in one click (`onFill`). */
export function ThemePane({ ruleset, build, check, disabled, onChange, onFill }: {
  ruleset: Ruleset; build: CharacterBuild; check: BuildCheck | null; disabled: boolean; onChange: (next: CharacterBuild) => void
  onFill?: (theme: GuidanceTheme) => void
}) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const themes = themesOf(ruleset)
  const mine = themeOf(ruleset, build)
  const words = query.trim().toLowerCase()
  // Themes go by what they start with (their plan's first archetype: a class)
  const starts = (theme: GuidanceTheme) => byKey.get(theme.plan[0]?.key ?? '')?.name ?? ''
  const tags = [...new Set(themes.flatMap((t) => Object.keys(t.tags)))].sort()
  const shown = themes.filter((t) => (!tag || t.tags[tag]) && (!words || `${t.name} ${t.pitch} ${starts(t)} ${Object.keys(t.tags).join(' ')}`.toLowerCase().includes(words)))
  const pick = (key: string | null) => {
    const { theme: _had, ...rest } = build
    onChange(key ? { ...rest, theme: key } : rest)
  }
  const left = mine && check ? planLeft(mine, check) : []
  return (
    <>
      <header className="build-pane-head"><h3>I want to be…</h3>{mine && <button type="button" className="small ghost" disabled={disabled} onClick={() => pick(null)}>No theme</button>}</header>
      <p className="muted small">Pick a kind of character and every choice after this shows what fits it first, and why. It's advice: you can take anything the rules allow, and change theme any time.</p>
      {mine && (
        <div className="theme-mine">
          {mine.picture?.url && <Picture url={mine.picture.url} mode="full" className="theme-pic" />}
          <div>
            <strong>{mine.name}</strong> <span className="muted small">{starts(mine)} · {'●'.repeat(mine.difficulty)}{'○'.repeat(3 - mine.difficulty)} {['easy', 'medium', 'advanced'][mine.difficulty - 1]}</span>
            <RuleText text={mine.text || mine.pitch} />
            {left.length > 0 && (
              <p className="small">Next in its plan: {left.slice(0, 4).map((s) => `${byKey.get(s.key)?.name ?? s.key}${s.level > 1 ? ` ${s.level}` : ''}`).join(', ')}{left.length > 4 ? '…' : ''}</p>
            )}
            {onFill && left.length > 0 && <button type="button" className="primary small" disabled={disabled} onClick={() => onFill(mine)} title="Takes everything of its plan the rules allow now; what you already chose stays">★ Fill in from its plan</button>}
            {mine.plan.length > 0 && !left.length && <p className="muted small">Its plan is all taken.</p>}
          </div>
        </div>
      )}
      {themes.length > 8 && (
        <div className="build-filters">
          <input type="search" placeholder="Search themes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search themes" />
          <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="A playstyle">
            <option value="">Any playstyle</option>
            {tags.map((t) => <option key={t} value={t}>{tagName(ruleset, t)}</option>)}
          </select>
        </div>
      )}
      <div className="theme-grid">
        {shown.map((t) => (
          <button key={t.key} type="button" className={`theme-card ${mine?.key === t.key ? 'on' : ''}`} aria-pressed={mine?.key === t.key} disabled={disabled} onClick={() => pick(t.key)}>
            {t.picture?.url && <Picture url={t.picture.url} mode="full" className="theme-pic" />}
            <strong>{t.name}</strong>
            <span className="muted small">{starts(t)} · {'●'.repeat(t.difficulty)}{'○'.repeat(3 - t.difficulty)}</span>
            <span className="small">{t.pitch}</span>
            <span className="muted small">{Object.keys(t.tags).sort((a, b) => t.tags[b] - t.tags[a]).slice(0, 4).map((x) => tagName(ruleset, x)).join(' · ')}</span>
          </button>
        ))}
        {!shown.length && <p className="muted small">Nothing matches.</p>}
      </div>
    </>
  )
}

/** A step of the guided editor that isn't a choice of the build (its theme, its name and pictures, the review). */
export interface GuideStep { key: string; name: string; hint?: string; state: 'done' | 'todo' | 'error'; body: ReactNode }

export default function BuildTab({ ruleset, build, check, error, byHand, disabled = false, onChange, onRoll, guided = false, before = [], after = [], scoresLocked = false, note }: {
  ruleset: Ruleset
  build: CharacterBuild
  /** The build as the server worked it out (null: still asking). */
  check: BuildCheck | null
  error: string
  /** The DM: archetypes given by hand. */
  byHand: boolean
  disabled?: boolean
  onChange: (next: CharacterBuild) => void
  onRoll?: (method: string) => Promise<void>
  /** The guided editor: one step after another (Back, Next), with its own steps before and after the build's. */
  guided?: boolean
  before?: GuideStep[]
  after?: GuideStep[]
  /** A level-up: its scores stay as generated. */
  scoresLocked?: boolean
  /** Said over the steps (what the DM's token opened, or that its choices are locked). */
  note?: ReactNode
}) {
  const [step, setStep] = useState<string | null>(null)
  if (!check) return <p className="muted">{error || 'Working out its build…'}</p>
  const hasScores = Boolean(ruleset.creation?.scores)
  const steps: string[] = [...before.map((s) => s.key), ...(hasScores ? [SCORES] : []), ...check.slots.map((s) => s.path), ...(byHand ? [BY_HAND] : []), ...after.map((s) => s.key)]
  const own = [...before, ...after]
  // The step shown: the one picked, else the first with something left to choose (the guided editor: its first
  // step still to do, in order)
  // A character nothing was chosen for yet opens on its first step (the theme, when the template has guidance)
  const untouched = !Object.values(build.picks ?? {}).some((picks) => picks.length) && !build.scores?.method && !build.theme
  const firstOpen = untouched && guided ? steps[0] : (guided ? steps.find((key) => (own.find((s) => s.key === key)?.state ?? 'done') !== 'done'
    || check.issues.some((i) => i.path === key)) : check.issues.find((i) => i.level === 'todo' && i.path && steps.includes(i.path))?.path) ?? steps[0]
  const current = step && steps.includes(step) ? step : firstOpen
  // Once something changes, the step shown stays (it doesn't jump on to the next thing left to choose)
  const change = (next: CharacterBuild) => { if (!step) setStep(current); onChange(next) }
  const slot = check.slots.find((s) => s.path === current)
  const errors = check.issues.filter((i) => i.level === 'error')
  const todos = check.issues.filter((i) => i.level === 'todo')
  const scoreIssues = check.issues.filter((i) => i.path === SCORES)
  const scoreState = scoreIssues.some((i) => i.level === 'error') ? 'error' : scoreIssues.length ? 'todo' : 'done'
  const stepButton = (s: GuideStep) => (
    <button key={s.key} type="button" className={`build-step ${current === s.key ? 'on' : ''}`} onClick={() => setStep(s.key)}>
      <span className={`build-dot ${s.state}`} aria-hidden /><span className="build-step-name">{s.name}</span>
      {s.hint && <span className="muted small">{s.hint}</span>}
    </button>
  )
  const mine = own.find((s) => s.key === current)
  const at = steps.indexOf(current)
  return (
    <div className="build-tab">
      {error && <div className="error">{error}</div>}
      <nav className="build-steps" aria-label="Its choices">
        {note}
        {errors.length > 0 && (
          <div className="build-issues error">
            <strong>Not allowed</strong>
            <ul>{errors.map((i, n) => <li key={n}><button type="button" className="link-button" onClick={() => i.path && steps.includes(i.path) && setStep(i.path)}>{i.text}</button></li>)}</ul>
          </div>
        )}
        <p className={`build-summary small ${check.legal && !todos.length ? 'done' : ''}`}>
          {errors.length ? `${errors.length} thing${errors.length > 1 ? 's' : ''} to fix` : todos.length ? `${todos.length} still to choose` : 'Complete: nothing left to choose.'}
        </p>
        {before.map(stepButton)}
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
        {after.map(stepButton)}
        {check.changes.length > 0 && (
          <div className="build-changes small">
            <strong>With Save</strong>
            <ul>{check.changes.map((c) => <li key={c.key}>{c.name}: {shortNumber(c.from)} → {shortNumber(c.to)}</li>)}</ul>
          </div>
        )}
      </nav>
      <div className="build-main">
        {mine ? <section className="build-pane" key={mine.key}>{mine.body}</section>
          : current === SCORES && hasScores ? <ScoresPane ruleset={ruleset} build={build} check={check} disabled={disabled || scoresLocked} onChange={change} onRoll={onRoll} />
            : current === BY_HAND ? <ByHandPane ruleset={ruleset} build={build} onChange={change} />
              : slot ? <SlotPane key={slot.path} slot={slot} ruleset={ruleset} build={build} disabled={disabled} onChange={change} />
                : <p className="muted">This template has no choices to make.</p>}
        {guided && steps.length > 1 && (
          <div className="button-row build-walk">
            <button type="button" disabled={at <= 0} onClick={() => setStep(steps[at - 1])}>← Back</button>
            <span className="muted small">Step {at + 1} of {steps.length}</span>
            <button type="button" className="primary" disabled={at >= steps.length - 1} onClick={() => setStep(steps[at + 1])}>Next →</button>
          </div>
        )}
      </div>
    </div>
  )
}
