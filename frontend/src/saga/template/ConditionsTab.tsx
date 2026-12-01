/**
 * Template › Conditions (plan 76): the template's conditions as cards; one opens in a window to edit: what it is (name,
 * icon: a letter or a library shape, its background and details colours (plan 91), description, who sees it, unique, levels, parameters, on a defeated creature), while it's on
 * (modifiers), its effects (on a cue: a reminder, a change, an action run) and when it ends. The window keeps a draft:
 * Save sends it whole (`condition.update`), checked by the server. Modified values' rounding is the template's.
 */
import { useEffect, useRef, useState } from 'react'
import type { ConditionAmount, ConditionCue, ConditionDef, ConditionEffect, ConditionEnd, ConditionIconKind, ConditionModifier, ConditionParam, SagaTemplateView } from '../../api/types'
import Modal from '../../components/Modal'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import Segmented from '../../components/Segmented'
import { ChipIcon } from '../conditions/ConditionChips'
import { backgroundOf } from '../conditions/conditions'
import ShapeGlyph from '../conditions/ShapeGlyph'
import ShapePicker from '../conditions/ShapePicker'
import { shapeOf, suggestShape } from '../conditions/shapes'
import { docVariables } from './RulesEditors'

type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>

const UNIQUE: [ConditionDef['unique'], string, string][] = [
  ['character', 'One per creature', 'Put on again: refreshed (or a level more)'],
  ['source', 'One per source', 'Each source puts on its own; the same source moves it (a hunter’s mark)'],
  ['global', 'One in the Saga', 'Put on someone else, it leaves the first'],
  ['none', 'Stacks', 'Every time, one more'],
]
const DEFEATED: [ConditionDef['defeated'], string][] = [['paused', 'Paused (fires nothing)'], ['fires', 'Fires (holds the turn on it)'], ['keeps_turn', 'Keeps its turn (Dying)']]
const OPS: [ConditionModifier['op'], string][] = [['add', 'Add'], ['multiply', 'Multiply by'], ['at_least', 'At least'], ['at_most', 'At most'], ['set', 'Set to']]
export const CUE_LABELS: Record<ConditionCue, string> = {
  on: 'It’s put on', turn_start: 'Its bearer’s turn starts', turn_end: 'Its bearer’s turn ends',
  source_turn_start: 'Its source’s turn starts', source_turn_end: 'Its source’s turn ends',
  round_start: 'A round starts', round_end: 'A round ends', off: 'It ends',
}
const ASK_CUES: ConditionCue[] = ['turn_start', 'turn_end', 'source_turn_start', 'source_turn_end', 'round_start', 'round_end']
const ENDS: [ConditionEnd['kind'], string][] = [['rounds', 'After N rounds'], ['turns', 'After N of its bearer’s turns'], ['source_turn', 'Its source’s next turn'], ['ask', 'Ask the DM'], ['fight_end', 'When the fight ends']]

/** An end, in words on a card ("after 3 rounds", "ask the DM"). */
function endText(e: ConditionEnd): string {
  if (e.kind === 'rounds') return `after ${e.n ?? 1} round${e.n === 1 ? '' : 's'}`
  if (e.kind === 'turns') return `after ${e.n ?? 1} of its turns`
  if (e.kind === 'source_turn') return `its source's next turn ${e.at === 'end' ? 'end' : 'start'}`
  if (e.kind === 'ask') return 'ask the DM'
  return 'the fight’s end'
}

/** An amount typed: a number, "max", or a formula. */
function amountOf(text: string, allowMax: boolean): ConditionAmount {
  const t = text.trim()
  if (allowMax && t.toLowerCase() === 'max') return 'max'
  if (t !== '' && Number.isFinite(Number(t))) return Number(t)
  return { formula: t || '0' }
}
const amountText = (a: ConditionAmount | undefined) => (a === undefined ? '' : typeof a === 'object' ? a.formula : String(a))

function AmountInput({ value, onChange, allowMax = false, placeholder }: { value: ConditionAmount | undefined; onChange: (a: ConditionAmount) => void; allowMax?: boolean; placeholder?: string }) {
  return (
    <input className="cond-amount" key={amountText(value)} defaultValue={amountText(value)} placeholder={placeholder ?? (allowMax ? '2, max, 1d6 + level' : '2, 0.5, dc / 2')}
      title="A number, or a formula of its level and parameters (changes: dice too)" aria-label="Amount"
      onBlur={(e) => onChange(amountOf(e.target.value, allowMax))} />
  )
}

function LevelFrom({ levels, value, onChange }: { levels: number; value: number; onChange: (n: number) => void }) {
  if (levels <= 1) return null
  return (
    <label className="small">from level <input type="number" className="narrow" min={1} max={levels} value={value}
      onChange={(e) => onChange(Math.max(1, Math.min(levels, Number(e.target.value) || 1)))} /></label>
  )
}

function ConditionEditor({ condition, view, run, error, onGone, onClose }: {
  condition: ConditionDef; view: SagaTemplateView; run: Run; error: string; onGone: () => void; onClose: () => void
}) {
  const doc = view.template
  const [draft, setDraft] = useState<ConditionDef>(condition)
  const [saving, setSaving] = useState(false)
  useEffect(() => setDraft(condition), [condition])
  const set = (changes: Partial<ConditionDef>) => setDraft((d) => ({ ...d, ...changes }))
  const numbers = docVariables(doc, 'character').filter((v) => v.type === 'number' || v.type === 'counter')
  const isCounter = (key: string | undefined) => numbers.find((v) => v.key === key)?.type === 'counter'
  const characterActions = (doc.actions || []).filter((a) => a.on === 'character')
  const usedBy = (doc.actions || []).filter((a) => (a.conditions || []).some((l) => l.condition === condition.key)).map((a) => a.name)
  const firstNumber = numbers[0]?.key ?? ''
  const changed = JSON.stringify(draft) !== JSON.stringify(condition)
  const save = () => {
    const { key, ...changes } = draft
    setSaving(true)
    void run('condition.update', { key, changes }).finally(() => setSaving(false))
  }
  const list = <T,>(field: 'params' | 'modifiers' | 'effects' | 'ends', items: T[]) => ({
    edit: (i: number, changes: Partial<T>) => set({ [field]: items.map((x, j) => (j === i ? { ...x, ...changes } : x)) } as Partial<ConditionDef>),
    drop: (i: number) => set({ [field]: items.filter((_, j) => j !== i) } as Partial<ConditionDef>),
    add: (item: T) => set({ [field]: [...items, item] } as Partial<ConditionDef>),
  })
  const params = list<ConditionParam>('params', draft.params)
  const mods = list<ConditionModifier>('modifiers', draft.modifiers)
  const effects = list<ConditionEffect>('effects', draft.effects)
  const ends = list<ConditionEnd>('ends', draft.ends)
  const levels = draft.unique === 'none' ? 1 : draft.levels
  // Plan 91: its icon, a letter or a library shape; its two colours
  const look = useRef<HTMLDivElement>(null)
  const [picking, setPicking] = useState<Anchor | null>(null)
  const kind: ConditionIconKind = draft.icon_kind === 'shape' && draft.shape ? 'shape' : 'letter'
  const shape = shapeOf(draft.shape)
  const background = draft.background || backgroundOf(draft.color)
  const pickKind = (next: ConditionIconKind) => {
    if (next === 'letter') return set({ icon_kind: 'letter' })
    // Its shape back, or the best match for its name; none: the picker
    const guess = draft.shape || suggestShape(draft.name)?.key
    if (guess) set({ icon_kind: 'shape', shape: guess })
    else if (look.current) setPicking(anchorOf(look.current))
  }

  return (
    <div className="cond-editor">
      {error && <div className="error">{error}</div>}
      <section className="cond-editor-basics">
        <div className="cond-editor-look" ref={look}>
          <ChipIcon chip={{ ...draft, icon_kind: kind, background }} size="l" />
          <div className="field"><span className="field-label">Icon</span>
            <Segmented<ConditionIconKind> value={kind} options={[['letter', 'Letter'], ['shape', 'Shape']]} onChange={pickKind} />
          </div>
          {kind === 'letter'
            ? <label>Letter<input className="narrow" maxLength={4} value={draft.icon} onChange={(e) => set({ icon: e.target.value })} title="A letter, a few letters or an emoji" /></label>
            : (
              <div className="field"><span className="field-label">Shape</span>
                <button type="button" className="small shape-current" onClick={(e) => setPicking(anchorOf(e.currentTarget))} title="Pick another shape">
                  <ShapeGlyph shape={shape} /> {shape?.name ?? draft.shape} ▾
                </button>
              </div>
            )}
          <label>Background<input type="color" value={background} onChange={(e) => set({ background: e.target.value })} title="Its background" /></label>
          <label>Details<input type="color" value={draft.color} onChange={(e) => set({ color: e.target.value })} title="Its shape's colour and its border's" /></label>
        </div>
        {picking && (
          <Popover anchor={picking} onClose={() => setPicking(null)} className="shape-pop">
            <ShapePicker value={draft.shape} color={draft.color} background={background}
              onPick={(key) => { set({ icon_kind: 'shape', shape: key }); setPicking(null) }} />
          </Popover>
        )}
        <label>Name<input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>Description<textarea rows={3} value={draft.description} placeholder="What it does at the table ({param} shows a parameter)"
          onChange={(e) => set({ description: e.target.value })} /></label>
        <div className="field"><span className="field-label">Who sees it</span>
          <Segmented<ConditionDef['who']> value={draft.who} options={[['players', 'Everyone'], ['dm', 'Only the DM']]} onChange={(who) => set({ who })} />
        </div>
        <div className="field"><span className="field-label">Unique</span>
          <div className="chips">
            {UNIQUE.map(([k, label, hint]) => <button key={k} type="button" title={hint} className={`chip ${draft.unique === k ? 'on' : ''}`} onClick={() => set({ unique: k })}>{label}</button>)}
          </div>
        </div>
        <div className="cond-editor-row">
          <label>Levels<input type="number" className="narrow" min={1} max={10} disabled={draft.unique === 'none'} value={levels}
            title={draft.unique === 'none' ? 'Only unique conditions have levels' : 'Exhaustion has 6'}
            onChange={(e) => set({ levels: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} /></label>
          <label>On a defeated creature
            <select value={draft.defeated} onChange={(e) => set({ defeated: e.target.value as ConditionDef['defeated'] })}>
              {DEFEATED.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </div>
        <h3>Parameters</h3>
        <p className="muted small">Values asked when it's put on (a DC, a damage die), used in its amounts, texts and description.</p>
        {draft.params.map((p, i) => (
          <div key={i} className="rule-row">
            <input value={p.name} placeholder="DC" aria-label="Parameter name" onChange={(e) => params.edit(i, { name: e.target.value })} />
            <select value={p.type} aria-label="Type" onChange={(e) => params.edit(i, { type: e.target.value as ConditionParam['type'], default: e.target.value === 'number' ? 0 : '' })}>
              <option value="number">Number</option><option value="text">Text</option>
            </select>
            <input value={String(p.default)} aria-label="Default" type={p.type === 'number' ? 'number' : 'text'}
              onChange={(e) => params.edit(i, { default: p.type === 'number' ? Number(e.target.value) : e.target.value })} />
            {p.key && <code className="muted small">{`{${p.key}}`}</code>}
            <button className="small ghost" aria-label="Remove parameter" onClick={() => params.drop(i)}>✕</button>
          </div>
        ))}
        <button className="small" disabled={draft.params.length >= 6} onClick={() => params.add({ key: '', name: `Value ${draft.params.length + 1}`, type: 'number', default: 0 })}>＋ Parameter</button>
      </section>
      <section className="cond-editor-rules">
        <h3>While it's on</h3>
        <p className="muted small">What it changes in the creature's values (shown on cards, sheets and tokens; the editor keeps the base).
          Adds, then multiplies, then at least / at most, then sets; rounded once ({doc.rounding ?? 'down'}).</p>
        {draft.modifiers.map((m, i) => (
          <div key={i} className="rule-row">
            <select value={m.variable} aria-label="Value" onChange={(e) => mods.edit(i, { variable: e.target.value })}>
              {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}{v.type === 'counter' ? ' (its max)' : ''}</option>)}
            </select>
            <select value={m.op} aria-label="How" onChange={(e) => mods.edit(i, { op: e.target.value as ConditionModifier['op'] })}>
              {OPS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <AmountInput value={m.amount} onChange={(amount) => mods.edit(i, { amount })} />
            <LevelFrom levels={levels} value={m.from_level} onChange={(from_level) => mods.edit(i, { from_level })} />
            <button className="small ghost" aria-label="Remove modifier" onClick={() => mods.drop(i)}>✕</button>
          </div>
        ))}
        <button className="small" disabled={!firstNumber} onClick={() => mods.add({ variable: firstNumber, op: 'add', amount: -2, from_level: 1 })}>＋ Modifier</button>
        <h3>Effects</h3>
        <p className="muted small">What it does when something happens: the turn controls' cues wait for your review (Saga → Settings).</p>
        {draft.effects.map((e, i) => (
          <div key={i} className="rule-row">
            <select value={e.cue} aria-label="When" onChange={(ev) => effects.edit(i, { cue: ev.target.value as ConditionCue })}>
              {(Object.keys(CUE_LABELS) as ConditionCue[]).map((c) => <option key={c} value={c}>{CUE_LABELS[c]}</option>)}
            </select>
            <select value={e.do} aria-label="What" onChange={(ev) => {
              const does = ev.target.value as ConditionEffect['do']
              effects.edit(i, does === 'reminder' ? { do: does, text: e.text || 'Reminder' }
                : does === 'change' ? { do: does, variable: e.variable || firstNumber, how: 'remove', target: 'bearer', amount: e.amount ?? 1 }
                  : { do: does, action: characterActions[0]?.key ?? '', target: 'bearer' })
            }}>
              <option value="reminder">Remind</option><option value="change">Change a value</option>
              <option value="action" disabled={!characterActions.length}>Run an action</option>
            </select>
            {e.do === 'reminder' && (
              <input className="wide" value={e.text ?? ''} placeholder="CON save DC {dc}" aria-label="Reminder" onChange={(ev) => effects.edit(i, { text: ev.target.value })} />
            )}
            {e.do === 'change' && (
              <>
                <select value={e.how} aria-label="How" onChange={(ev) => effects.edit(i, { how: ev.target.value as ConditionEffect['how'] })}>
                  <option value="remove">Remove</option><option value="add">Add</option><option value="set">Set to</option>
                </select>
                <AmountInput value={e.amount} allowMax={isCounter(e.variable) && e.how !== 'remove'} placeholder="1d6, 2, max" onChange={(amount) => effects.edit(i, { amount })} />
                <select value={e.variable} aria-label="Value" onChange={(ev) => effects.edit(i, { variable: ev.target.value })}>
                  {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
                </select>
                <select value={e.target} aria-label="On" onChange={(ev) => effects.edit(i, { target: ev.target.value as ConditionEffect['target'] })}>
                  <option value="bearer">of its bearer</option><option value="source">of its source</option>
                </select>
              </>
            )}
            {e.do === 'action' && (
              <>
                <select value={e.action} aria-label="Action" onChange={(ev) => effects.edit(i, { action: ev.target.value })}>
                  {characterActions.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
                </select>
                <select value={e.target} aria-label="On" onChange={(ev) => effects.edit(i, { target: ev.target.value as ConditionEffect['target'] })}>
                  <option value="bearer">on its bearer</option><option value="source">on its source</option>
                </select>
              </>
            )}
            <LevelFrom levels={levels} value={e.from_level} onChange={(from_level) => effects.edit(i, { from_level })} />
            <button className="small ghost" aria-label="Remove effect" onClick={() => effects.drop(i)}>✕</button>
          </div>
        ))}
        <button className="small" onClick={() => effects.add({ cue: 'turn_start', do: 'reminder', text: `${draft.name}: reminder`, from_level: 1 })}>＋ Effect</button>
        <h3>Ends</h3>
        <p className="muted small">None: until it's taken off. Time counts on its source's turns (no source: each round).</p>
        {draft.ends.map((e, i) => (
          <div key={i} className="rule-row">
            <select value={e.kind} aria-label="Ends" onChange={(ev) => {
              const kind = ev.target.value as ConditionEnd['kind']
              ends.edit(i, { kind, n: kind === 'rounds' || kind === 'turns' ? e.n ?? 1 : undefined, at: kind === 'source_turn' ? 'start' : undefined,
                cue: kind === 'ask' ? 'turn_end' : undefined, text: kind === 'ask' ? `Does ${draft.name} end?` : undefined })
            }}>
              {ENDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            {(e.kind === 'rounds' || e.kind === 'turns') && (
              <input type="number" className="narrow" min={1} max={1000} value={e.n ?? 1} aria-label="How many" onChange={(ev) => ends.edit(i, { n: Math.max(1, Number(ev.target.value) || 1) })} />
            )}
            {e.kind === 'source_turn' && (
              <Segmented<'start' | 'end'> value={e.at ?? 'start'} options={[['start', 'starts'], ['end', 'ends']]} onChange={(at) => ends.edit(i, { at })} />
            )}
            {e.kind === 'ask' && (
              <>
                <select value={e.cue} aria-label="When" onChange={(ev) => ends.edit(i, { cue: ev.target.value as ConditionCue })}>
                  {ASK_CUES.map((c) => <option key={c} value={c}>{CUE_LABELS[c]}</option>)}
                </select>
                <input className="wide" value={e.text ?? ''} aria-label="Question" onChange={(ev) => ends.edit(i, { text: ev.target.value })} />
              </>
            )}
            <button className="small ghost" aria-label="Remove end" onClick={() => ends.drop(i)}>✕</button>
          </div>
        ))}
        <button className="small" disabled={draft.ends.length >= 5} onClick={() => ends.add({ kind: 'rounds', n: 1 })}>＋ End</button>
      </section>
      <div className="button-row">
        {usedBy.length ? <span className="muted small">Used by {usedBy.join(', ')}: it can't be deleted</span> : (
          <button className="small ghost danger" onClick={() => {
            if (window.confirm(`Delete the condition "${condition.name}"? Creatures that have it keep it, by its name.`)) void run('condition.delete', { key: condition.key }).then((ok) => ok && onGone())
          }}>Delete the condition</button>
        )}
        <span className="spacer" />
        <button onClick={onClose}>{changed ? 'Cancel' : 'Close'}</button>
        <button className="primary" disabled={!changed || saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  )
}

/** Template › Conditions: the cards, ＋ New condition, the rounding. */
export default function ConditionsTab({ view, run, error }: { view: SagaTemplateView; run: Run; error: string }) {
  const doc = view.template
  const conditions = doc.conditions || []
  const [open, setOpen] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...conditions].reverse().find((c) => c.name === pending.current)
    if (made) setOpen(made.key)
    pending.current = null
  })
  const add = () => {
    const wanted = name.trim()
    if (!wanted) return
    void run('condition.add', { name: wanted }).then((ok) => { if (ok) { pending.current = wanted; setName('') } })
  }
  const condition = conditions.find((c) => c.key === open) ?? null
  const words = query.trim().toLowerCase()
  const shown = conditions.filter((c) => !words || `${c.name} ${c.description}`.toLowerCase().includes(words))
  return (
    <div className="conditions-page">
      <p className="muted small">Conditions the DM puts on creatures (Poisoned, Burning, Hunter's mark): their icons on cards, sheets and
        tokens; what they change while on; what they do when a turn starts or ends (for your review); when they end. Actions can put them on too.</p>
      <div className="actions-filters">
        <input type="search" placeholder="Search conditions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search conditions" />
        <span className="field-label">Modified values round</span>
        <Segmented<'down' | 'nearest' | 'up'> value={doc.rounding ?? 'down'} options={[['down', 'Down'], ['nearest', 'Nearest'], ['up', 'Up']]}
          onChange={(rounding) => void run('info.set', { changes: { rounding } })} />
        <span className="spacer" />
        <input placeholder="New condition" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="New condition name" />
        <button className="primary" disabled={!name.trim()} onClick={add}>＋ Add</button>
      </div>
      {!conditions.length ? <p className="muted">No conditions yet: name one and ＋ Add.</p>
        : !shown.length ? <p className="muted">No condition matches.</p> : (
          <div className="action-cards cond-cards">
            {shown.map((c) => (
              <button key={c.key} type="button" className="action-card cond-card" onClick={() => setOpen(c.key)}>
                <span className="action-card-head"><ChipIcon chip={c} size="m" /><strong>{c.name}</strong>
                  {c.levels > 1 && <span className="chip small">{c.levels} levels</span>}
                  {c.who === 'dm' && <span className="chip small">DM only</span>}
                </span>
                {c.description && <span className="muted small action-card-text">{c.description}</span>}
                <span className="muted small">
                  {[c.modifiers.length && `${c.modifiers.length} modifier${c.modifiers.length > 1 ? 's' : ''}`,
                    c.effects.length && `${c.effects.length} effect${c.effects.length > 1 ? 's' : ''}`,
                    c.ends.length ? `ends: ${c.ends.map(endText).join(', ')}` : 'until taken off']
                    .filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
          </div>
        )}
      <Modal open={Boolean(condition)} wide title={condition ? `Condition: ${condition.name}` : ''} onClose={() => setOpen(null)}>
        {condition && <ConditionEditor key={condition.key} condition={condition} view={view} run={run} error={error} onGone={() => setOpen(null)} onClose={() => setOpen(null)} />}
      </Modal>
    </div>
  )
}
