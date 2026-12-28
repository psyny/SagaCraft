/** The Template page's editors for building characters (plan 100): an archetype's rules (what it says, needs, adds,
 *  brings and lets choose) and the template's creation (the choices every character makes, how scores are generated).
 *  Lists are edited in place: a text saves when left, a pick at once. */
import { useEffect, useRef, useState } from 'react'
import type { ArchetypeBonus, ArchetypeFeature, ArchetypeGrant, ArchetypeRequirement, BuildSlot, Creation, SagaTemplateDoc, ScoreMethod, TemplateArchetype } from '../../api/types'
import PictureField from './PictureField'
import { docVariables } from './RulesEditors'

type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>

/** A value edited here before it's saved: `edit` changes the draft, `commit` saves it (or what it's given). A newer
 *  value from the server replaces the draft, unless something was typed since the last save: then the draft stays. */
export function useDraft<T>(value: T, save: (next: T) => void): [T, (next: T) => void, (next?: T) => void] {
  const [draft, setDraft] = useState(value)
  const saved = JSON.stringify(value)
  const latest = useRef(draft)
  latest.current = draft
  // What the draft was when it was last sent, or last taken from the server
  const settled = useRef(saved)
  useEffect(() => {
    if (JSON.stringify(latest.current) === settled.current) setDraft(JSON.parse(saved) as T)
    settled.current = JSON.stringify(latest.current) === settled.current ? saved : settled.current
  }, [saved])
  const commit = (next?: T) => {
    const now = next ?? latest.current
    if (next !== undefined) { setDraft(next); latest.current = next }
    settled.current = JSON.stringify(now)
    if (settled.current !== saved) save(now)
  }
  return [draft, setDraft, commit]
}

/** A number typed freely (empty while typing), given when the field is left. */
export function NumberField({ value, min, max, onCommit, placeholder, empty }: {
  value: number | null; min?: number; max?: number; onCommit: (n: number | null) => void; placeholder?: string
  /** What an empty field means (none: the value it had). */
  empty?: number | null
}) {
  const [text, setText] = useState(value === null ? '' : String(value))
  useEffect(() => { setText(value === null ? '' : String(value)) }, [value])
  const leave = () => {
    const typed = text.trim() === '' || !Number.isFinite(Number(text)) ? (empty === undefined ? value : empty) : Math.round(Number(text))
    const next = typed === null ? null : Math.min(max ?? Infinity, Math.max(min ?? -Infinity, typed))
    setText(next === null ? '' : String(next))
    if (next !== value) onCommit(next)
  }
  return <input type="number" min={min} max={max} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={leave}
    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
}

const replaced = <T,>(list: T[], i: number, changes: Partial<T>): T[] => list.map((x, j) => (j === i ? { ...x, ...changes } : x))
const without = <T,>(list: T[], i: number): T[] => list.filter((_, j) => j !== i)
const words = (text: string) => text.split(',').map((w) => w.trim()).filter(Boolean)
/** "5: 2, 9: 3" as pairs, and back. */
const pairsText = (pairs: { level: number; value: number }[]) => pairs.map((p) => `${p.level}: ${p.value}`).join(', ')
const pairsOf = (text: string) => words(text).map((w) => w.split(':').map((n) => Number(n.trim())))
  .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)).map(([level, value]) => ({ level, value }))

function ArchetypeSelect({ doc, value, onChange, label }: { doc: SagaTemplateDoc; value: string; onChange: (key: string) => void; label: string }) {
  const archetypes = doc.archetypes || []
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
      {!archetypes.some((a) => a.key === value) && <option value={value}>{value || 'Pick one'}</option>}
      {(doc.archetype_categories || []).map((c) => (
        <optgroup key={c.key} label={c.name}>
          {archetypes.filter((a) => a.category === c.key).map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

/** Several archetypes: chips to take off, a select to add. */
function ArchetypeChips({ doc, keys, onChange, label }: { doc: SagaTemplateDoc; keys: string[]; onChange: (keys: string[]) => void; label: string }) {
  const nameOf = (key: string) => (doc.archetypes || []).find((a) => a.key === key)?.name ?? key
  return (
    <div className="chips">
      {keys.map((k) => <button key={k} type="button" className="chip on" title="Take it off" onClick={() => onChange(keys.filter((x) => x !== k))}>{nameOf(k)} ✕</button>)}
      <ArchetypeSelect doc={doc} value="" label={label} onChange={(k) => k && !keys.includes(k) && onChange([...keys, k])} />
    </div>
  )
}

function LevelInput({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  if (max <= 1) return null
  return <label className="rules-narrow">{label}<NumberField value={value} min={1} max={max} onCommit={(n) => n !== null && onChange(n)} /></label>
}

/** A choice with everything the editor reads (a template written by hand or generated may leave defaults out). */
const SLOT_DEFAULTS = { text: '', level: 1, mode: 'count', amount: 1, by_level: [], stack: false, upgrade: false, max_each: null, optional: false }
const fullSlot = (s: BuildSlot): BuildSlot => {
  const given: Partial<BuildSlot> = s
  const from: Partial<BuildSlot['from']> = given.from ?? {}
  return { ...SLOT_DEFAULTS, ...given, from: { categories: from.categories ?? [], tags: from.tags ?? [], keys: from.keys ?? [] } } as BuildSlot
}

/** The choices of an archetype or of the creation. */
function SlotsEditor({ doc, slots: given, maxLevel, onEdit, onCommit }: {
  doc: SagaTemplateDoc; slots: BuildSlot[]; maxLevel: number; onEdit: (slots: BuildSlot[]) => void; onCommit: (slots?: BuildSlot[]) => void
}) {
  const slots = given.map(fullSlot)
  const categories = doc.archetype_categories || []
  const add = () => onCommit([...slots, { key: '', name: 'New choice', text: '', level: 1, mode: 'count', amount: 1, by_level: [],
    from: { categories: categories[0] ? [categories[0].key] : [], tags: [], keys: [] }, stack: false, upgrade: false, max_each: null, optional: false } as BuildSlot])
  return (
    <div className="rules-list">
      {slots.map((s, i) => {
        const edit = (changes: Partial<BuildSlot>) => onEdit(replaced(slots, i, changes))
        const now = (changes: Partial<BuildSlot>) => onCommit(replaced(slots, i, changes))
        const from = (changes: Partial<BuildSlot['from']>) => now({ from: { ...s.from, ...changes } })
        return (
          <div key={i} className="rules-item">
            <div className="rules-row">
              <label>Name<input value={s.name} onChange={(e) => edit({ name: e.target.value })} onBlur={() => onCommit()} /></label>
              <LevelInput label="Opens at level" value={s.level} max={maxLevel} onChange={(level) => now({ level })} />
              <label className="rules-narrow">It
                <select value={s.mode} onChange={(e) => now({ mode: e.target.value as BuildSlot['mode'] })}>
                  <option value="count">counts picks</option>
                  <option value="points">spends points</option>
                </select>
              </label>
              <label className="rules-narrow">{s.mode === 'points' ? 'Points' : 'Picks'}
                <NumberField value={s.amount} min={0} onCommit={(n) => n !== null && now({ amount: n })} /></label>
              <button className="small ghost danger" aria-label={`Delete the choice ${s.name}`} onClick={() => onCommit(without(slots, i))}>✕</button>
            </div>
            <label>What the player reads<textarea rows={2} value={s.text} onChange={(e) => edit({ text: e.target.value })} onBlur={() => onCommit()} /></label>
            {maxLevel > 1 && (
              <label>More at later levels <span className="muted small">(level: total, as "5: 2, 9: 3")</span>
                <input key={pairsText(s.by_level)} defaultValue={pairsText(s.by_level)} onBlur={(e) => now({ by_level: pairsOf(e.target.value) })} /></label>
            )}
            <div className="field"><span className="field-label">Picks from</span>
              <div className="chips">
                {categories.map((c) => {
                  const has = s.from.categories.includes(c.key)
                  return <button key={c.key} type="button" className={`chip ${has ? 'on' : ''}`}
                    onClick={() => from({ categories: has ? s.from.categories.filter((x) => x !== c.key) : [...s.from.categories, c.key] })}>{c.name}</button>
                })}
              </div>
            </div>
            <div className="rules-row">
              <label>Only with one of these tags <span className="muted small">(commas; none: any)</span>
                <input key={s.from.tags.join()} defaultValue={s.from.tags.join(', ')} onBlur={(e) => from({ tags: words(e.target.value) })} /></label>
              <label className="rules-narrow">At most of each
                <NumberField value={s.max_each} min={1} empty={null} placeholder="no limit" onCommit={(n) => now({ max_each: n })} /></label>
            </div>
            <div className="field"><span className="field-label">Or only these archetypes</span>
              <ArchetypeChips doc={doc} keys={s.from.keys} label={`${s.name}: add an archetype`} onChange={(keys) => from({ keys })} />
            </div>
            <div className="chips">
              <label className="check"><input type="checkbox" checked={s.optional} onChange={(e) => now({ optional: e.target.checked })} /> May be left empty</label>
              <label className="check" title="Its picks add to what the character has from elsewhere (more ranks of a free one)"><input type="checkbox" checked={s.stack} onChange={(e) => now({ stack: e.target.checked })} /> Adds to what it has</label>
              <label className="check" title="Only what the character already has, a level higher (expertise in a skill it has)"><input type="checkbox" checked={s.upgrade} onChange={(e) => now({ upgrade: e.target.checked })} /> Raises what it has</label>
            </div>
          </div>
        )
      })}
      <div><button className="small" disabled={!categories.length} onClick={add}>＋ Choice</button></div>
    </div>
  )
}

/** Numbers of characters a bonus or requirement can read: the types' and every archetype's. */
function numbersOf(doc: SagaTemplateDoc): { key: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const v of docVariables(doc, 'character')) if (v.type === 'number' || v.type === 'counter') seen.set(v.key, v.name)
  for (const a of doc.archetypes || []) for (const v of a.variables || []) if ((v.type === 'number' || v.type === 'counter') && !seen.has(v.key)) seen.set(v.key, `${v.name} (${a.name})`)
  return [...seen].map(([key, name]) => ({ key, name }))
}

type Rules = Pick<TemplateArchetype, 'text' | 'tags' | 'cost' | 'activation' | 'features' | 'requires' | 'bonuses' | 'grants' | 'slots'>

/** An archetype's Rules tab. */
export function ArchetypeRulesEditor({ archetype, doc, run, error }: { archetype: TemplateArchetype; doc: SagaTemplateDoc; run: Run; error: string }) {
  const given: Required<Rules> = {
    text: archetype.text ?? '', tags: archetype.tags ?? [], cost: archetype.cost ?? 1, activation: archetype.activation ?? '',
    features: archetype.features ?? [], requires: archetype.requires ?? [], bonuses: archetype.bonuses ?? [], grants: archetype.grants ?? [], slots: archetype.slots ?? [],
  }
  const [rules, setRules, commitAll] = useDraft(given, (next) => {
    const changes: Record<string, unknown> = {}
    for (const k of Object.keys(next) as (keyof Rules)[]) if (JSON.stringify(next[k]) !== JSON.stringify(given[k])) changes[k] = next[k]
    void run('archetype.update', { key: archetype.key, changes })
  })
  const edit = (changes: Partial<Required<Rules>>) => setRules({ ...rules, ...changes })
  const now = (changes: Partial<Required<Rules>>) => commitAll({ ...rules, ...changes })
  const max = archetype.max_level
  const numbers = numbersOf(doc)
  const firstOther = (doc.archetypes || []).find((a) => a.key !== archetype.key)?.key ?? ''
  const amountText = (amount: ArchetypeBonus['amount']) => (typeof amount === 'number' ? String(amount) : amount.formula)
  const amountOf = (text: string): ArchetypeBonus['amount'] => (text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : { formula: text.trim() })
  const feature = (i: number, changes: Partial<ArchetypeFeature>) => edit({ features: replaced(rules.features, i, changes) })
  const requirement = (i: number, next: ArchetypeRequirement) => now({ requires: rules.requires.map((r, j) => (j === i ? next : r)) })
  const bonus = (i: number, changes: Partial<ArchetypeBonus>) => now({ bonuses: replaced(rules.bonuses, i, changes) })
  const grant = (i: number, changes: Partial<ArchetypeGrant>) => now({ grants: replaced(rules.grants, i, changes) })
  return (
    <section className="archetype-rules">
      {error && <div className="error rules-error">{error} <span className="small">Not saved yet.</span></div>}
      <label>Rules text <span className="muted small">(what it does, as the player reads it; Markdown)</span>
        <textarea rows={5} value={rules.text} onChange={(e) => edit({ text: e.target.value })} onBlur={() => commitAll()} /></label>
      <PictureField value={archetype.picture} onChange={(picture) => void run('archetype.update', { key: archetype.key, changes: { picture } })} />
      <div className="rules-row">
        <label>Tags <span className="muted small">(commas: choices can ask for one)</span>
          <input key={rules.tags.join()} defaultValue={rules.tags.join(', ')} onBlur={(e) => now({ tags: words(e.target.value) })} /></label>
        <label className="rules-narrow">Cost <span className="muted small">(points a level)</span>
          <NumberField value={rules.cost} min={0} onCommit={(n) => n !== null && now({ cost: n })} /></label>
        <label>Used as <span className="muted small">(Action, Bonus Action…)</span>
          <input value={rules.activation} onChange={(e) => edit({ activation: e.target.value })} onBlur={() => commitAll()} /></label>
      </div>

      <h3>Features</h3>
      <p className="muted small">What it gives by level, in words: shown in the builder and on the sheet's features.</p>
      <div className="rules-list">
        {rules.features.map((f, i) => (
          <div key={i} className="rules-item">
            <div className="rules-row">
              <LevelInput label="Level" value={f.level} max={max} onChange={(level) => now({ features: replaced(rules.features, i, { level }) })} />
              <label>Name<input value={f.name} onChange={(e) => feature(i, { name: e.target.value })} onBlur={() => commitAll()} /></label>
              <label>Used as<input value={f.activation} onChange={(e) => feature(i, { activation: e.target.value })} onBlur={() => commitAll()} /></label>
              <button className="small ghost danger" aria-label={`Delete the feature ${f.name}`} onClick={() => now({ features: without(rules.features, i) })}>✕</button>
            </div>
            <textarea rows={3} aria-label={`${f.name}: text`} value={f.text} onChange={(e) => feature(i, { text: e.target.value })} onBlur={() => commitAll()} />
          </div>
        ))}
        <div><button className="small" onClick={() => now({ features: [...rules.features, { level: 1, name: 'New feature', text: '', activation: '' }] })}>＋ Feature</button></div>
      </div>

      <h3>Requirements</h3>
      <p className="muted small">What taking it needs. Without them, anyone may.</p>
      <div className="rules-list">
        {rules.requires.map((r, i) => (
          <div key={i} className="rules-row rules-item">
            <label className="rules-narrow">Needs
              <select value={r.kind} onChange={(e) => {
                const kind = e.target.value as ArchetypeRequirement['kind']
                requirement(i, kind === 'has' ? { kind, key: firstOther, level: 1, from_level: r.from_level }
                  : kind === 'any' ? { kind, keys: firstOther ? [firstOther] : [], from_level: r.from_level }
                  : { kind, variable: numbers[0]?.key ?? '', at_least: 1, from_level: r.from_level })
              }}>
                <option value="has">an archetype</option>
                <option value="any">one of several</option>
                <option value="value">a number at least</option>
              </select>
            </label>
            {r.kind === 'has' && <>
              <ArchetypeSelect doc={doc} value={r.key} label="The archetype it needs" onChange={(key) => requirement(i, { ...r, key })} />
              <label className="rules-narrow">at level<NumberField value={r.level} min={1} onCommit={(n) => n !== null && requirement(i, { ...r, level: n })} /></label>
            </>}
            {r.kind === 'any' && <ArchetypeChips doc={doc} keys={r.keys} label="Add one it may have" onChange={(keys) => keys.length && requirement(i, { ...r, keys })} />}
            {r.kind === 'value' && <>
              <select value={r.variable} aria-label="The number" onChange={(e) => requirement(i, { ...r, variable: e.target.value })}>
                {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
              </select>
              <label className="rules-narrow">at least<NumberField value={r.at_least} onCommit={(n) => n !== null && requirement(i, { ...r, at_least: n })} /></label>
            </>}
            <LevelInput label="From its level" value={r.from_level} max={max} onChange={(from_level) => requirement(i, { ...r, from_level })} />
            <button className="small ghost danger" aria-label="Delete the requirement" onClick={() => now({ requires: without(rules.requires, i) })}>✕</button>
          </div>
        ))}
        <div><button className="small" disabled={!firstOther} onClick={() => now({ requires: [...rules.requires, { kind: 'has', key: firstOther, level: 1, from_level: 1 }] })}>＋ Requirement</button></div>
      </div>

      <h3>Bonuses</h3>
      <p className="muted small">What it adds to the character's numbers (a counter: its maximum). An amount is a number or a formula that reads
        the character's numbers and <code>level</code> (this archetype's), as <code>level * 2 + constitution_mod</code>.</p>
      <div className="rules-list">
        {rules.bonuses.map((b, i) => (
          <div key={i} className="rules-row rules-item">
            <select value={b.variable} aria-label="The number it adds to" onChange={(e) => bonus(i, { variable: e.target.value })}>
              {!numbers.some((v) => v.key === b.variable) && <option value={b.variable}>{b.variable}</option>}
              {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
            </select>
            <label>Amount<input key={amountText(b.amount)} defaultValue={amountText(b.amount)} onBlur={(e) => e.target.value.trim() && bonus(i, { amount: amountOf(e.target.value) })} /></label>
            <LevelInput label="From its level" value={b.from_level} max={max} onChange={(from_level) => bonus(i, { from_level })} />
            <button className="small ghost danger" aria-label="Delete the bonus" onClick={() => now({ bonuses: without(rules.bonuses, i) })}>✕</button>
          </div>
        ))}
        <div><button className="small" disabled={!numbers.length} onClick={() => now({ bonuses: [...rules.bonuses, { variable: numbers[0].key, amount: 1, from_level: 1 }] })}>＋ Bonus</button></div>
      </div>

      <h3>Comes with</h3>
      <p className="muted small">Other archetypes a character gets with it, without choosing.</p>
      <div className="rules-list">
        {rules.grants.map((g, i) => (
          <div key={i} className="rules-row rules-item">
            <LevelInput label="At its level" value={g.level} max={max} onChange={(level) => grant(i, { level })} />
            <ArchetypeSelect doc={doc} value={g.key} label="The archetype it brings" onChange={(key) => grant(i, { key })} />
            <label className="rules-narrow">at level<NumberField value={g.at} min={1} onCommit={(n) => n !== null && grant(i, { at: n })} /></label>
            <button className="small ghost danger" aria-label="Delete what it comes with" onClick={() => now({ grants: without(rules.grants, i) })}>✕</button>
          </div>
        ))}
        <div><button className="small" disabled={!firstOther} onClick={() => now({ grants: [...rules.grants, { level: 1, key: firstOther, at: 1 }] })}>＋ Archetype</button></div>
      </div>

      <h3>Choices</h3>
      <p className="muted small">What a character with it chooses (a class's skills, a lineage's traits).</p>
      <SlotsEditor doc={doc} slots={rules.slots} maxLevel={max} onEdit={(slots) => edit({ slots })} onCommit={(slots) => (slots ? now({ slots }) : commitAll())} />
    </section>
  )
}

const METHOD_WORDS: Record<ScoreMethod['kind'], string> = { array: 'A set of scores to place', points: 'Points to spend', roll: 'Rolled in the app', manual: 'Typed in (rolled at the table)' }

/** The template's Creation tab. */
export function CreationTab({ doc, run, error }: { doc: SagaTemplateDoc; run: Run; error: string }) {
  const given: Creation = { slots: doc.creation?.slots ?? [], scores: doc.creation?.scores ?? null, level: doc.creation?.level ?? null, types: doc.creation?.types ?? null }
  const characterTypes = Object.entries(doc.kinds?.character?.types ?? {})
  const [creation, setCreation, commitAll] = useDraft(given, (next) => {
    const changes: Record<string, unknown> = {}
    for (const k of Object.keys(next) as (keyof Creation)[]) if (JSON.stringify(next[k]) !== JSON.stringify(given[k])) changes[k] = next[k]
    void run('creation.set', { changes })
  })
  const now = (changes: Partial<Creation>) => commitAll({ ...creation, ...changes })
  const numbers = docVariables(doc, 'character').filter((v) => v.type === 'number')
  const scores = creation.scores
  const setScores = (changes: Partial<NonNullable<Creation['scores']>>, save = true) => {
    const next = { ...creation, scores: { ...scores!, ...changes } }
    if (save) commitAll(next); else setCreation(next)
  }
  const method = (i: number, changes: Partial<ScoreMethod>, save = true) => setScores({ methods: scores!.methods.map((m, j) => (j === i ? { ...m, ...changes } as ScoreMethod : m)) }, save)
  const newMethod = (kind: ScoreMethod['kind']): ScoreMethod => (kind === 'array' ? { key: '', name: 'Standard array', kind, values: scores!.variables.map(() => 10) }
    : kind === 'points' ? { key: '', name: 'Point buy', kind, budget: 27, min: 8, max: 15, costs: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 } }
    : kind === 'roll' ? { key: '', name: 'Rolled', kind, dice: 4, sides: 6, keep: 3, add: 0, sets: 1, order: 'free', min_total: null }
    : { key: '', name: 'By hand', kind, min: 3, max: 18 })
  // Turning scores on needs its variables and a method at once
  const start = () => numbers.length && now({ scores: { variables: [numbers[0].key], base: typeof numbers[0].default === 'number' ? numbers[0].default : 0, methods: [{ key: '', name: 'By hand', kind: 'manual', min: 3, max: 18 }] } })
  const costsText = (costs: Record<string, number>) => Object.entries(costs).map(([s, c]) => `${s}: ${c}`).join(', ')
  return (
    <div className="tpl-creation">
      {error && <div className="error rules-error">{error} <span className="small">Not saved yet.</span></div>}
      <p className="muted small">How a character is built: what every one chooses, and how its scores are generated. What its archetypes let it
        choose is in each archetype's Rules. Without choices here, characters get their archetypes by hand.</p>
      <p className="muted small">Players build their own with tokens from the DM (Characters → Tokens): a character token to create one,
        a level-up, a reset.</p>

      <h3>Who is built this way</h3>
      <p className="muted small">The character types that make these choices and generate their scores. The others (an NPC, a monster)
        get their values typed and their archetypes by hand.</p>
      <div className="chips">
        {characterTypes.map(([key, def]) => {
          const on = !creation.types || creation.types.includes(key)
          return <button key={key} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
            disabled={on && (creation.types ?? characterTypes.map(([k]) => k)).length < 2}
            onClick={() => {
              const now_ = creation.types ?? characterTypes.map(([k]) => k)
              const next = on ? now_.filter((k) => k !== key) : [...now_, key]
              now({ types: next.length === characterTypes.length ? null : next })
            }}>{(def as { name?: string }).name ?? key}</button>
        })}
      </div>

      <h3>Choices every character makes</h3>
      <SlotsEditor doc={doc} slots={creation.slots} maxLevel={1} onEdit={(slots) => setCreation({ ...creation, slots })} onCommit={(slots) => (slots ? now({ slots }) : commitAll())} />

      <h3>What a level is</h3>
      <p className="muted small">A character's level is the levels it has in these choices, added up (its class; several classes count
        together). Tokens count it: "a level 3 character", "one more level". None: this game has no levels (tokens then give picks in a choice).</p>
      <div className="chips">
        {creation.slots.filter((slot) => slot.key).map((slot) => {
          const on = creation.level?.slots.includes(slot.key) ?? false
          return <button key={slot.key} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
            onClick={() => {
              const slots = on ? creation.level!.slots.filter((k) => k !== slot.key) : [...(creation.level?.slots ?? []), slot.key]
              now({ level: slots.length ? { slots } : null })
            }}>{slot.name}</button>
        })}
        {!creation.slots.some((slot) => slot.key) && <span className="muted small">Add a choice above first.</span>}
      </div>

      <h3>Scores</h3>
      {!scores ? (
        <div><button className="small" disabled={!numbers.length} onClick={start}>＋ Generate scores</button>
          <span className="muted small"> The numbers a character starts with (ability scores), placed from a set, bought with points or typed in.</span></div>
      ) : (
        <div className="rules-list">
          <div className="field"><span className="field-label">The scores</span>
            <div className="chips">
              {numbers.map((v) => {
                const has = scores.variables.includes(v.key)
                return <button key={v.key} type="button" className={`chip ${has ? 'on' : ''}`}
                  onClick={() => {
                    const variables = has ? scores.variables.filter((k) => k !== v.key) : [...scores.variables, v.key]
                    if (!variables.length) return
                    // (a set to place has one score for each)
                    const methods = scores.methods.map((m) => (m.kind === 'array' ? { ...m, values: variables.map((_, j) => m.values[j] ?? 10) } : m))
                    setScores({ variables, methods })
                  }}>{v.name}</button>
              })}
            </div>
          </div>
          <label className="rules-narrow">They start at <span className="muted small">(the variables' default: a generated score takes its place)</span>
            <NumberField value={scores.base} onCommit={(n) => n !== null && setScores({ base: n })} /></label>
          {scores.methods.map((m, i) => (
            <div key={i} className="rules-item">
              <div className="rules-row">
                <label>Name<input value={m.name} onChange={(e) => method(i, { name: e.target.value }, false)} onBlur={() => commitAll()} /></label>
                <span className="muted small">{METHOD_WORDS[m.kind]}</span>
                <button className="small ghost danger" disabled={scores.methods.length < 2} aria-label={`Delete the method ${m.name}`}
                  onClick={() => setScores({ methods: without(scores.methods, i) })}>✕</button>
              </div>
              {m.kind === 'array' ? (
                <label>Its scores <span className="muted small">(one for each, commas)</span>
                  <input key={m.values.join()} defaultValue={m.values.join(', ')} onBlur={(e) => method(i, { values: words(e.target.value).map(Number).filter(Number.isFinite) })} /></label>
              ) : m.kind === 'roll' ? (
                <div className="rules-row">
                  <label className="rules-narrow">Dice<NumberField value={m.dice} min={1} onCommit={(n) => n !== null && method(i, { dice: n, keep: Math.min(m.keep, n) })} /></label>
                  <label className="rules-narrow">Sides<NumberField value={m.sides} min={2} onCommit={(n) => n !== null && method(i, { sides: n })} /></label>
                  <label className="rules-narrow">Keep the highest<NumberField value={m.keep} min={1} onCommit={(n) => n !== null && method(i, { keep: Math.min(n, m.dice) })} /></label>
                  <label className="rules-narrow">Then add<NumberField value={m.add} onCommit={(n) => n !== null && method(i, { add: n })} /></label>
                  <label className="rules-narrow">Sets to pick from<NumberField value={m.sets} min={1} onCommit={(n) => n !== null && method(i, { sets: n })} /></label>
                  <label>Placed
                    <select value={m.order} onChange={(e) => method(i, { order: e.target.value as 'free' | 'rolled' })}>
                      <option value="free">where the player wants</option>
                      <option value="rolled">in the order they fell</option>
                    </select></label>
                  <label className="rules-narrow">Roll a set again under a total of <span className="muted small">(empty: never)</span>
                    <NumberField value={m.min_total} empty={null} onCommit={(n) => method(i, { min_total: n })} /></label>
                </div>
              ) : (
                <div className="rules-row">
                  <label className="rules-narrow">Lowest<NumberField value={m.min} onCommit={(n) => n !== null && method(i, { min: n })} /></label>
                  <label className="rules-narrow">Highest<NumberField value={m.max} onCommit={(n) => n !== null && method(i, { max: n })} /></label>
                  {m.kind === 'points' && <>
                    <label className="rules-narrow">Points<NumberField value={m.budget} min={0} onCommit={(n) => n !== null && method(i, { budget: n })} /></label>
                    <label>What each score costs <span className="muted small">(score: points)</span>
                      <input key={costsText(m.costs)} defaultValue={costsText(m.costs)}
                        onBlur={(e) => method(i, { costs: Object.fromEntries(pairsOf(e.target.value).map((p) => [String(p.level), p.value])) })} /></label>
                  </>}
                </div>
              )}
            </div>
          ))}
          <div className="button-row">
            {(Object.keys(METHOD_WORDS) as ScoreMethod['kind'][]).map((kind) => (
              <button key={kind} className="small" onClick={() => setScores({ methods: [...scores.methods, newMethod(kind)] })}>＋ {METHOD_WORDS[kind]}</button>
            ))}
            <span className="spacer" />
            <button className="small ghost danger" onClick={() => now({ scores: null })}>No generated scores</button>
          </div>
        </div>
      )}
    </div>
  )
}
