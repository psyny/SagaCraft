/**
 * The character editor's Build tab (plan 100): the choices its template opens (a class and its level, a background,
 * skills, its class's picks...), its generated scores, and what's wrong or left to choose. The server works the build
 * out after every change (`check`); nothing is saved until the editor's Save.
 */
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ArchetypeCategory, ArchetypeDef, BuildCheck, BuildOption, CharacterBuild, GuidanceTheme, OpenSlot, Ruleset, ScoreMethod } from '../../api/types'
import Picture from '../../components/Picture'
import { archetypesOf } from '../archetypes'
import { excerpt, methodWords, replaces, requirementWords, rolledDice, rollWords, scoreCost, sharedCategories, sharedCategoryOf, shortNumber, slotProgress, slotState, withManual, withPick, withScore, withScoreSet } from './build'
import { byFit, fitOf, planLeft, tagName, themeOf, themesOf, withThemeScores } from './guidance'
import IdleHint from './IdleHint'
import RollTray, { setColor } from './RollTray'
import RuleText from './RuleText'
import { useOptionalSaga } from '../SagaContext'
import { sigilSpell, sigilWords } from '../../spellbook/SigilView'
import SigilButton from '../../spellbook/SigilButton'
import SigilThumb from '../../spellbook/SigilThumb'

const SCORES = '*:scores'
const BY_HAND = 'manual'

/** A character's variables' names by key (requirements name them). */
export function variableNames(ruleset: Ruleset): Record<string, string> {
  const out: Record<string, string> = {}
  for (const type of Object.values(ruleset.kinds.character?.types ?? {})) for (const a of type.attributes) out[a.key] = a.name
  for (const archetype of ruleset.archetypes ?? []) for (const v of archetype.variables) out[v.key] = v.name
  return out
}

/** A fact of an archetype's data as text (a list joined; nothing for what isn't plain). */
export function factText(value: unknown): string {
  if (Array.isArray(value)) return value.filter((v) => typeof v === 'string' || typeof v === 'number').join(', ')
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number') return String(value)
  return ''
}

/** The values a filter reads from an archetype's data (plan 133): one, or each of a list's (a spell's essences). */
export function filterValues(value: unknown): string[] {
  const values = Array.isArray(value) ? value.map(factText) : [factText(value)]
  return [...new Set(values.filter(Boolean))]
}

/** Options as their categories order them (plan 129: spells by level, then by name): numbers before words. Options
 *  of a category that names no order, or of different categories, keep their places among themselves. */
export function inCategoryOrder<T extends { key: string }>(options: T[], categories: ArchetypeCategory[], byKey: Map<string, ArchetypeDef>): T[] {
  const orderOf = new Map(categories.filter((c) => c.order).map((c) => [c.key, c.order!]))
  if (!orderOf.size) return options
  const place = (option: T) => {
    const archetype = byKey.get(option.key)
    const key = archetype ? orderOf.get(archetype.category) : undefined
    if (!archetype || !key) return null
    const value = archetype.data?.[key]
    return { category: archetype.category, number: typeof value === 'number' ? value : null, word: typeof value === 'number' ? '' : String(value ?? '').toLowerCase(), name: archetype.name.toLowerCase() }
  }
  return options.map((option, i) => ({ option, i, at: place(option) })).sort((a, b) => {
    if (!a.at || !b.at || a.at.category !== b.at.category) return a.i - b.i
    if ((a.at.number === null) !== (b.at.number === null)) return a.at.number === null ? 1 : -1
    return (a.at.number ?? 0) - (b.at.number ?? 0) || a.at.word.localeCompare(b.at.word) || a.at.name.localeCompare(b.at.name) || a.i - b.i
  }).map((x) => x.option)
}

/** What a list of options can be narrowed by (plan 126): the filters their categories name, each with the values
 *  the options have, in order (numbers as numbers, said with the filter's name: "Level 3"; words by the name they are
 *  shown with). One that would offer a single value is left out. */
export function optionFilters(categories: ArchetypeCategory[], archetypes: ArchetypeDef[]): { key: string; name: string; values: { value: string; name: string }[] }[] {
  const out: { key: string; name: string; values: { value: string; name: string }[] }[] = []
  for (const category of categories) {
    for (const filter of category.filters ?? []) {
      if (out.some((f) => f.key === filter.key)) continue
      const found = new Set<string>()
      for (const a of archetypes) {
        if (a.category === category.key) filterValues(a.data?.[filter.key]).forEach((value) => found.add(value))
      }
      if (found.size < 2) continue
      const numbers = [...found].every((v) => v.trim() !== '' && Number.isFinite(Number(v)))
      const values = [...found].map((value) => ({ value, name: filter.names?.[value] ?? (numbers ? `${filter.name} ${value}` : value) }))
      out.push({ key: filter.key, name: filter.name, values: values.sort((a, b) => (numbers ? Number(a.value) - Number(b.value) : a.name.localeCompare(b.name))) })
    }
  }
  return out
}

/** An archetype's rules in full: its text, what each level or rank gives, what it needs. */
export function ArchetypeDetails({ archetype, level, ruleset }: { archetype: ArchetypeDef; level?: number; ruleset: Ruleset }) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const needs = requirementWords(archetype.requires, byKey, variableNames(ruleset))
  // What its category shows of its own data (plan 124: a spell's range, its sigil)
  const category = (ruleset.archetype_categories ?? []).find((c) => c.key === archetype.category)
  const facts = (category?.facts ?? []).map((f) => ({ name: f.name, value: factText(archetype.data?.[f.key]) })).filter((f) => f.value)
  const spell = sigilSpell(archetype, category?.sigil)
  const drawn = spell && sigilWords(spell)
  return (
    <div className="build-details">
      {(facts.length > 0 || spell) && (
        <div className="build-facts">
          {spell && <SigilButton spell={spell} className="build-sigil" />}
          <dl>
            {facts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}
            {drawn && (
              <div className="build-nature" title="What its sigil is drawn from: what the spell is made of, what it is for, how far it acts and how it spreads">
                <dt>Sigil</dt>
                <dd>
                  {drawn.essence.map((e) => <span key={e} className="chip small">{e}</span>)}
                  {drawn.intent.map((i) => <span key={i} className="chip small">{i}</span>)}
                  {drawn.reach && <span className="muted small">reach: {drawn.reach}</span>}
                  {drawn.flow && <span className="muted small">flow: {drawn.flow}</span>}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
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

function Stepper({ value, min, max, onChange, label, disabled = false, caption }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; disabled?: boolean; caption?: string }) {
  return (
    <span className="build-stepper" role="group" aria-label={label}>
      {caption && <span className="build-stepper-caption">{caption}</span>}
      <button type="button" className="small" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`${label}: one less`}>−</button>
      <span className="build-stepper-value">{value}</span>
      <button type="button" className="small" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label}: one more`}>＋</button>
    </span>
  )
}

function SlotPane({ slot, ruleset, build, disabled, onChange, startAt }: {
  slot: OpenSlot; ruleset: Ruleset; build: CharacterBuild; disabled: boolean; onChange: (next: CharacterBuild) => void
  /** A choice that counts as the character's level, while a token is open: the levels it may still gain. Taking an
   *  option starts it there (a level 3 token: a class taken is at 3), not at 1. */
  startAt?: number
}) {
  const theme = themeOf(ruleset, build)
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [available, setAvailable] = useState(false)
  // What the list is narrowed to, by filter (plan 126)
  const [only, setOnly] = useState<Record<string, string>>({})
  const left = slot.budget - slot.spent
  const one = replaces(slot)
  // The options whose rules are open (the ? beside each, or a click on its name)
  const [opened, setFlipped] = useState<Set<string>>(() => new Set())
  const isOpen = (key: string) => opened.has(key)
  const flip = (key: string) => setFlipped((current) => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next })
  const words = query.trim().toLowerCase()
  const categories = (ruleset.archetype_categories ?? []).filter((c) => slot.options.some((o) => byKey.get(o.key)?.category === c.key))
  const filters = optionFilters(categories, slot.options.flatMap((o) => byKey.get(o.key) ?? []))
  /** Why an option can't be taken now (the server's reason, or nothing left to spend). */
  const blockedNow = (option: BuildOption): string | null => {
    if (option.blocked) return option.blocked
    if (one) return null
    if (slot.mode === 'points' ? option.cost > left : left < 1 && option.level === 0) return slot.mode === 'points' ? 'not enough points' : 'no picks left'
    return null
  }
  // With a theme: its plan's picks first, then what fits it best
  const shown = byFit(inCategoryOrder(slot.options, categories, byKey), theme, byKey).filter((option) => {
    const archetype = byKey.get(option.key)
    if (!archetype) return false
    if (category !== 'all' && archetype.category !== category) return false
    if (available && option.level === 0 && blockedNow(option)) return false
    if (filters.some((f) => only[f.key] && !filterValues(archetype.data?.[f.key]).includes(only[f.key]))) return false
    return !words || `${archetype.name} ${archetype.description} ${(archetype.tags ?? []).join(' ')} ${archetype.activation ?? ''}`.toLowerCase().includes(words)
  })
  const set = (key: string, level: number) => onChange(withPick(build, slot, key, level))
  return (
    <section className="build-pane">
      <header className="build-pane-head">
        <h3>{slot.owner_name ? `${slot.owner_name}: ` : ''}{slot.name}</h3>
        <span className={`build-progress ${left < 0 ? 'over' : left === 0 ? 'done' : ''}`}>{slotProgress(slot)}{slot.optional ? ' (optional)' : ''}</span>
      </header>
      {slot.text && <p className="build-intro">{slot.text}</p>}
      {slot.options.length > 8 && (
        <div className="build-filters">
          <input type="search" placeholder="Search by name or tag" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${slot.name}`} />
          {filters.map((f) => (
            <select key={f.key} value={only[f.key] ?? ''} onChange={(e) => setOnly((current) => ({ ...current, [f.key]: e.target.value }))} aria-label={f.name}>
              <option value="">Any {f.name.toLowerCase()}</option>
              {f.values.map((v) => <option key={v.value} value={v.value}>{v.name}</option>)}
            </select>
          ))}
          <label className="check small"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> Only what it can take</label>
          {shown.length < slot.options.length && <span className="muted small build-count">{shown.length} of {slot.options.length}</span>}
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
          // Its sigil, small, when its category draws one (plan 134)
          const drawn = sigilSpell(archetype, categories.find((c) => c.key === archetype.category)?.sigil)
          return (
            <li key={option.key} className={`build-option ${archetype.picture?.url && !isOpen(option.key) ? 'big' : ''} ${picked ? 'on' : ''} ${why && !picked ? 'blocked' : ''} ${fit.planned ? 'planned' : fit.score ? 'fits' : ''}`}>
              <div className="build-option-row">
                {levels ? (
                  // Always both buttons, so the row doesn't move when its first level is taken
                  <Stepper value={level} min={0} max={disabled || why ? level : option.max} disabled={disabled}
                    onChange={(n) => set(option.key, level === 0 && n === 1 && startAt && startAt > 1 ? Math.min(option.max, startAt) : n)} label={`${archetype.name}: level`}
                    caption={slot.mode === 'points' ? 'Rank' : 'Level'} />
                ) : (
                  // A box to tick: empty until taken
                  <button type="button" className={`build-take ${picked ? 'on' : ''}`} disabled={disabled || (!picked && Boolean(why))}
                    aria-pressed={picked} aria-label={`${picked ? 'Take off' : 'Take'} ${archetype.name}`}
                    onClick={() => set(option.key, picked ? 0 : 1)}>{picked ? '✓' : ''}</button>
                )}
                <button type="button" className={`build-help ${isOpen(option.key) ? 'on' : ''}`} aria-expanded={isOpen(option.key)} aria-label={`${isOpen(option.key) ? 'Hide' : 'Read'} ${archetype.name}'s rules`}
                  title={isOpen(option.key) ? 'Hide its rules' : 'Read its rules'} onClick={() => flip(option.key)}>?</button>
                {archetype.picture?.url && !isOpen(option.key) && <Picture url={archetype.picture.url} mode="full" className="build-option-pic" />}
                {drawn && !archetype.picture?.url && !isOpen(option.key) && <SigilThumb spell={drawn} />}
                <button type="button" className="build-option-name" tabIndex={-1} title={isOpen(option.key) ? 'Hide its rules' : 'Read its rules'} onClick={() => flip(option.key)}>
                  <strong>{archetype.name}</strong>
                  {archetype.description && <span className="muted small"> {archetype.description}</span>}
                  {!isOpen(option.key) && excerpt(archetype.text) && <span className="build-option-excerpt">{excerpt(archetype.text)}</span>}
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
              {isOpen(option.key) && (
                // Open: its picture goes with its rules, bigger
                <div className={archetype.picture?.url ? 'build-open' : undefined}>
                  {archetype.picture?.url && <Picture url={archetype.picture.url} mode="full" className="build-open-pic" />}
                  <ArchetypeDetails archetype={archetype} level={picked ? level : undefined} ruleset={ruleset} />
                </div>
              )}
            </li>
          )
        })}
        {!shown.length && <li className="muted small">Nothing matches.</li>}
      </ul>
    </section>
  )
}

/** The step of a category chosen in one go (plan 105: skills): `~all:<category>`. */
const ALL = '~all:'

/**
 * Every choice of one category on one page (skills): a row per option, a column per choice that offers it (the
 * character's own picks, then what its class, its background... let it pick), each with a box to tick. What one
 * column takes, the others can't: everything that gives them is seen at once.
 */
function SharedPane({ name, slots, ruleset, build, disabled, onChange }: {
  name: string; slots: OpenSlot[]; ruleset: Ruleset; build: CharacterBuild; disabled: boolean; onChange: (next: CharacterBuild) => void
}) {
  const byKey = useMemo(() => archetypesOf(ruleset), [ruleset])
  const [opened, setOpened] = useState<Set<string>>(() => new Set())
  const flip = (key: string) => setOpened((current) => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next })
  const keys = [...new Set(slots.flatMap((s) => s.options.map((o) => o.key)))].filter((key) => byKey.has(key))
    .sort((a, b) => byKey.get(a)!.name.localeCompare(byKey.get(b)!.name))
  const left = slots.reduce((sum, s) => sum + Math.max(0, s.budget - s.spent), 0)
  return (
    <section className="build-pane">
      <header className="build-pane-head">
        <h3>{name}</h3>
        <span className={`build-progress ${left === 0 ? 'done' : ''}`}>{left === 0 ? 'all chosen' : `${left} left to choose`}</span>
      </header>
      <p className="build-intro">{slots.length > 1 ? 'One column for each thing that lets it pick: fill every column. What one column takes, the others can\'t.' : 'Choose until nothing is left.'}
        {slots.some((s) => s.options.some((o) => o.max > 1)) ? ' Press ＋ again to take the same one more than once.' : ''}</p>
      <div className="build-shared-scroll">
        <table className="build-shared">
          <thead>
            <tr>
              <th />
              {slots.map((s) => (
                <th key={s.path} title={s.text || undefined}>
                  <span className="build-shared-from">{s.owner_name ?? 'Your picks'}</span>
                  <span className={`build-progress ${s.spent > s.budget ? 'over' : s.spent === s.budget ? 'done' : ''}`}>{s.spent} of {s.budget}{s.mode === 'points' ? ' points' : ''}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => {
              const archetype = byKey.get(key)!
              const open = opened.has(key)
              const taken = slots.some((s) => (build.picks[s.path] ?? []).some((p) => p.key === key))
              return (
                <Fragment key={key}>
                  <tr className={taken ? 'on' : ''}>
                    <th scope="row">
                      <button type="button" className={`build-help ${open ? 'on' : ''}`} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} ${archetype.name}'s rules`}
                        title={open ? 'Hide its rules' : 'Read its rules'} onClick={() => flip(key)}>?</button>
                      <button type="button" className="build-option-name" tabIndex={-1} onClick={() => flip(key)}>
                        <strong>{archetype.name}</strong>{archetype.description && <span className="muted small"> {archetype.description}</span>}
                      </button>
                    </th>
                    {slots.map((s) => {
                      const option = s.options.find((o) => o.key === key)
                      if (!option) return <td key={s.path} />
                      const level = (build.picks[s.path] ?? []).find((p) => p.key === key)?.level ?? 0
                      const picked = level > 0
                      const room = s.budget - s.spent
                      const why = option.blocked ?? (!replaces(s) && (s.mode === 'points' ? option.cost > room : room < 1 && !picked) ? `no ${s.mode === 'points' ? 'points' : 'picks'} left in this column` : null)
                      // Taken more than once (an ability raised twice): how many times, not a box
                      if (option.max > 1) return (
                        <td key={s.path}>
                          <Stepper value={level} min={0} max={disabled || why ? level : option.max} disabled={disabled}
                            onChange={(n) => onChange(withPick(build, s, key, n))} label={`${archetype.name} (${s.owner_name ?? 'your picks'})`} />
                        </td>
                      )
                      return (
                        <td key={s.path}>
                          <button type="button" className={`build-take ${picked ? 'on' : ''}`} disabled={disabled || (!picked && Boolean(why))} aria-pressed={picked}
                            aria-label={`${picked ? 'Take off' : 'Take'} ${archetype.name} (${s.owner_name ?? 'your picks'})`} title={!picked && why ? why : undefined}
                            onClick={() => onChange(withPick(build, s, key, picked ? 0 : 1))}>{picked ? '✓' : ''}</button>
                        </td>
                      )
                    })}
                  </tr>
                  {open && <tr className="build-shared-details"><td colSpan={slots.length + 1}><ArchetypeDetails archetype={archetype} ruleset={ruleset} /></td></tr>}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ScoresPane({ ruleset, build, check, disabled, onChange, onRoll, dm }: {
  /** The DM: scores typed in are theirs to give (a player sees that way only on a character that has it, or where
   *  the template has no other). */
  dm: boolean
  ruleset: Ruleset; build: CharacterBuild; check: BuildCheck; disabled: boolean; onChange: (next: CharacterBuild) => void
  /** Rolls a method's score sets on the server (undefined: this member can't roll now). */
  onRoll?: (method: string) => Promise<void>
}) {
  const [rolling, setRolling] = useState(false)
  const [rollError, setRollError] = useState('')
  // A roll made here, now: its dice are thrown in the tray (0: none yet)
  const [thrown, setThrown] = useState(0)
  const mine = useOptionalSaga()?.saga.me.color ?? '#d6a84a'
  const roll = (key: string) => {
    if (!onRoll) return
    setRolling(true)
    setRollError('')
    onRoll(key).then(() => setThrown(Date.now() % 1000000)).catch((e: Error) => setRollError(e.message)).finally(() => setRolling(false))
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
      <p className="build-intro">Scores are what your character is naturally good at: {scores.variables.map((key) => names[key] ?? key).join(', ')}. Higher is better.
        {' '}{method ? 'Generated with:' : 'First, pick how to generate them:'}</p>
      <div className="build-methods">
        {scores.methods.filter((m) => dm || m.kind !== 'manual' || m.key === method?.key || scores.methods.every((other) => other.kind === 'manual')).map((m) => (
          <button key={m.key} type="button" disabled={disabled} className={`build-method ${method?.key === m.key ? 'on' : ''}`} aria-pressed={method?.key === m.key} onClick={() => method?.key !== m.key && onChange(withScore(build, m.key))}>
            <strong>{m.name}</strong>
            <span>{m.text || methodWords(m)}</span>
          </button>
        ))}
      </div>
      {(() => {
        const theme = themeOf(ruleset, build)
        if (!theme || !Object.keys(theme.scores).length || method?.kind === 'roll' || disabled) return null
        return <div><button type="button" className="small" onClick={() => onChange(withThemeScores(build, theme, ruleset))}>★ Use {theme.name}'s scores</button>
          <span className="muted small"> {scores.variables.map((key) => `${names[key] ?? key} ${theme.scores[key] ?? '—'}`).join(' · ')}</span></div>
      })()}
      {method?.kind === 'roll' && (() => {
        const rolled = build.rolls?.method === method.key ? build.rolls.sets : check.scores?.sets ?? []
        const chosen = build.scores?.set ?? (rolled.length === 1 ? 0 : null)
        return (
          <div className="build-rolls">
            <p className="build-intro">Each score is {rollWords(method)}. {rolled.length ? (rolled.length > 1 ? 'Click the set you want to keep.' : '') : 'You roll once: the dice stay on the sheet for the DM to see.'}
              {rolled.length > 0 && (method.order === 'rolled' ? ' Scores go in the order they fell.' : ' Then place each number on the score you want.')}</p>
            {rollError && <div className="error">{rollError}</div>}
            {!rolled.length && <button type="button" className="primary" disabled={disabled || rolling || !onRoll} onClick={() => roll(method.key)}>🎲 Roll{method.sets > 1 ? ` ${method.sets} sets` : ''}</button>}
            {!rolled.length && !onRoll && <p className="muted small">Rolled once the character is created.</p>}
            {thrown > 0 && rolled.length > 0 && <RollTray sets={rolled} sides={method.sides} throwId={thrown} />}
            {rolled.map((scoresOf, i) => (
              <button key={i} type="button" className={`build-roll-set ${chosen === i ? 'on' : ''}`} aria-pressed={chosen === i}
                disabled={disabled || rolled.length === 1} onClick={() => onChange(withScoreSet(build, method.key, i))}>
                {rolled.length > 1 && <span className="build-roll-name"><span className="dice-dot" style={{ background: setColor(i, mine) }} />Set {i + 1}</span>}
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
      {method?.kind === 'roll' && method.order === 'free' && (check.scores?.sets?.length ?? 0) > 0 && left.length > 0 && <p className="build-intro">Left to place: {[...left].sort((a, b) => b - a).join(', ')}.</p>}
      {method?.kind === 'array' && <p className="build-intro">Left to assign: {left.length ? [...left].sort((a, b) => b - a).join(', ') : 'none'}.</p>}
      {method?.kind === 'points' && <p className="build-intro">Each score from {method.min} to {method.max}; a higher score costs more points.</p>}
      {method?.kind === 'manual' && <p className="build-intro">Type each score, from {method.min} to {method.max} (rolled at the table).</p>}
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
      <p className="build-intro">Archetypes you give it outside its choices (a boon, an odd case the rules don't cover). They count like any other, with no cost.</p>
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
      <p className="build-intro build-optional"><strong>Optional: this is only a guide.</strong> Skip it with Next if you already know what you want.</p>
      <p className="build-intro">Pick a kind of character and every choice after this shows what fits it first, and why. It never limits you: you can take anything the rules allow, and change or drop the theme any time.</p>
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

export default function BuildTab({ ruleset, build, check, error, byHand, disabled = false, onChange, onRoll, guided = false, before = [], after = [], scoresLocked = false, note, walkSlot, finish, gated = false, admin }: {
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
  /** The guided editor: where Back and Next go (the editor's bottom bar). */
  walkSlot?: HTMLElement | null
  /** The guided editor: what stands for Next on the last step (Done, Save). */
  finish?: ReactNode
  /** A player building: Next waits for the step's choices. */
  gated?: boolean
  /** The DM (in the guided editor too, where nothing is given by hand): what only they may do, typed-in scores. */
  admin?: boolean
}) {
  const [step, setStep] = useState<string | null>(null)
  const main = useRef<HTMLDivElement | null>(null)
  const shared = useMemo(() => sharedCategories(ruleset), [ruleset])
  const categoryOf = useMemo(() => { const byKey = archetypesOf(ruleset); return (key: string) => byKey.get(key)?.category }, [ruleset])
  if (!check) return <p className="muted">{error || 'Working out its build…'}</p>
  const hasScores = Boolean(ruleset.creation?.scores)
  // Choices of a shared category (skills) are one step, after the others: what gives them is chosen first
  const groupOf = (s: OpenSlot) => sharedCategoryOf(s, shared, categoryOf)
  const alone = check.slots.filter((s) => !groupOf(s))
  const groups = shared.map((category) => ({ key: ALL + category, category, slots: check.slots.filter((s) => groupOf(s) === category) })).filter((g) => g.slots.length)
    .map((g) => ({ ...g, name: g.slots.find((s) => !s.owner)?.name ?? ruleset.archetype_categories?.find((c) => c.key === g.category)?.name ?? g.category }))
  /** The step a choice is on (its own, or its category's). */
  const stepOf = (path: string | null | undefined): string | null => {
    const group = groups.find((g) => g.slots.some((s) => s.path === path))
    return group ? group.key : path ?? null
  }
  const steps: string[] = [...before.map((s) => s.key), ...(hasScores ? [SCORES] : []), ...alone.map((s) => s.path), ...groups.map((g) => g.key), ...(byHand ? [BY_HAND] : []), ...after.map((s) => s.key)]
  const own = [...before, ...after]
  // The step shown: the one picked, else the first with something left to choose (the guided editor: its first
  // step still to do, in order)
  // A character nothing was chosen for yet opens on its first step (the theme, when the template has guidance)
  const untouched = !Object.values(build.picks ?? {}).some((picks) => picks.length) && !build.scores?.method && !build.theme
  const firstOpen = untouched && guided ? steps[0] : (guided ? steps.find((key) => (own.find((s) => s.key === key)?.state ?? 'done') !== 'done'
    || check.issues.some((i) => stepOf(i.path) === key)) : stepOf(check.issues.find((i) => i.level === 'todo' && steps.includes(stepOf(i.path) ?? ''))?.path)) ?? steps[0]
  const current = step && steps.includes(step) ? step : firstOpen
  // Once something changes, the step shown stays (it doesn't jump on to the next thing left to choose)
  const change = (next: CharacterBuild) => { if (!step) setStep(current); onChange(next) }
  const slot = alone.find((s) => s.path === current)
  const group = groups.find((g) => g.key === current)
  const worst = (states: string[]) => (states.includes('error') ? 'error' : states.includes('todo') ? 'todo' : 'done')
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
  const last = at >= steps.length - 1
  // What Next waits for on this step (a player building): its choices, its scores, its name
  // A choice that counts as the character's level, while a token is open: how many levels it may still gain
  const session = check.session
  const levelSlot = (s: OpenSlot) => !s.owner && Boolean(ruleset.creation?.level?.slots.includes(s.key))
  const levelsLeft = (s: OpenSlot) => (session?.open && session.allowed !== null && levelSlot(s) ? Math.max(0, session.allowed - (session.level ?? 0)) : undefined)
  const short = slot && gated && (levelsLeft(slot) ?? 0) > 0 && slot.spent > 0 ? `Raise its level to ${session!.allowed} (now ${session!.level ?? 0}): press ＋` : null
  const stateNow = mine ? mine.state : current === SCORES ? scoreState : slot ? slotState(slot, check) : group ? worst(group.slots.map((s) => slotState(s, check))) : 'done'
  const waits = gated && !last && short ? short : gated && !last && stateNow !== 'done'
    ? (check.issues.find((i) => stepOf(i.path) === current)?.text ?? (mine ? `${mine.name}: ${mine.hint ?? 'to do'}` : 'Something here is still to choose'))
    : null
  return (
    <div className="build-tab">
      {error && <div className="error">{error}</div>}
      <nav className="build-steps" aria-label="Its choices">
        {note}
        {errors.length > 0 && (
          <div className="build-issues error">
            <strong>Not allowed</strong>
            <ul>{errors.map((i, n) => <li key={n}><button type="button" className="link-button" onClick={() => { const to = stepOf(i.path); if (to && steps.includes(to)) setStep(to) }}>{i.text}</button></li>)}</ul>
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
        {alone.map((s) => {
          const state = slotState(s, check)
          return (
            <button key={s.path} type="button" className={`build-step ${current === s.path ? 'on' : ''}`} onClick={() => setStep(s.path)}>
              <span className={`build-dot ${state}`} aria-hidden />
              <span className="build-step-name">{s.owner_name && <span className="muted small">{s.owner_name} · </span>}{s.name}</span>
              <span className="muted small">{s.spent}/{s.budget}</span>
            </button>
          )
        })}
        {groups.map((g) => (
          <button key={g.key} type="button" className={`build-step ${current === g.key ? 'on' : ''}`} onClick={() => setStep(g.key)}>
            <span className={`build-dot ${worst(g.slots.map((s) => slotState(s, check)))}`} aria-hidden />
            <span className="build-step-name">{g.name}</span>
            <span className="muted small">{g.slots.reduce((n, s) => n + s.spent, 0)}/{g.slots.reduce((n, s) => n + s.budget, 0)}</span>
          </button>
        ))}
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
      <div className="build-main" ref={main}>
        {guided && !disabled && <IdleHint root={main} walk={walkSlot ?? null} complete={stateNow === 'done'} step={current} />}
        {mine ? <section className="build-pane" key={mine.key}>{mine.body}</section>
          : current === SCORES && hasScores ? <ScoresPane ruleset={ruleset} build={build} check={check} disabled={disabled || scoresLocked} onChange={change} onRoll={onRoll} dm={admin ?? byHand} />
            : current === BY_HAND ? <ByHandPane ruleset={ruleset} build={build} onChange={change} />
              : group ? <SharedPane key={group.key} name={group.name} slots={group.slots} ruleset={ruleset} build={build} disabled={disabled} onChange={change} />
              : slot ? <SlotPane key={slot.path} slot={slot} ruleset={ruleset} build={build} disabled={disabled} onChange={change} startAt={levelsLeft(slot)} />
                : <p className="muted">This template has no choices to make.</p>}
        {guided && walkSlot && createPortal(
          <>
            <button type="button" disabled={at <= 0} onClick={() => setStep(steps[at - 1])}>← Back</button>
            <span className={`small build-walk-at ${waits ? 'waits' : 'muted'}`}>{waits ?? `Step ${at + 1} of ${steps.length}`}</span>
            {last ? finish : <button type="button" className="primary" disabled={Boolean(waits)} title={waits ?? undefined} onClick={() => setStep(steps[at + 1])}>Next →</button>}
          </>, walkSlot)}
      </div>
    </div>
  )
}
