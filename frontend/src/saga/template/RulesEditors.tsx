/**
 * The Saga template's rules, on the Template page: the Actions tab (actions on characters, items and groups as cards,
 * filtered, in sections by what they are like; each opens in a window: Settings, Mechanics: costs, changes (add, remove or set) with fixed
 * amounts, max or formulas with dice, triggers; Triggered by and Trigger chain, plan 146) and the calculation of a calculated variable. Every change is a template
 * command; the server checks it against the variables. See docs/implementation/30-actions-and-calculated-variables.md.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ActionCue, ActionChange, ActionConditionLine, ActionCost, ActionDef, ActionFormula, ActionPlace, ActionTrigger, Calc, ChangeOp, SagaTemplateDoc, SagaTemplateView, TemplateVariable } from '../../api/types'
import Modal from '../../components/Modal'
import { chainOf, KIND_HINTS, loopThrough, sections, wouldLoop } from '../actionChain'
import ActionPicker, { OnTag } from '../ActionPicker'
import IconField, { ActionIcon } from '../conditions/IconField'
import { COND_DOES, COND_TARGET_LABELS, COND_TARGETS, describeAction, DICE_SIDES, isFormula, NOTIFY_HINTS, NOTIFY_LABELS, ON_LABELS, OP_LABELS, PLACE_LABELS, PLACES, placeKind, WHO_HINTS, WHO_LABELS, type ActionOn } from '../actions'

type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>

/** A kind's variables in the template (every type's; "group": the group variables), each once. */
export function docVariables(doc: SagaTemplateDoc, kind: string): TemplateVariable[] {
  if (kind === 'group') return doc.group_attributes || []
  const data = doc.kinds[kind]
  if (!data) return []
  const seen = new Map<string, TemplateVariable>()
  for (const v of [...(data.attributes || []), ...Object.values(data.types || {}).flatMap((t) => t.attributes || [])]) {
    if (!seen.has(v.key)) seen.set(v.key, v)
  }
  return [...seen.values()]
}

const numeric = (doc: SagaTemplateDoc, kind: string, withCalculated = false) =>
  docVariables(doc, kind).filter((v) => v.type === 'number' || v.type === 'counter' || (withCalculated && v.type === 'calculated'))

// -- calculated variables -----------------------------------------------------------------------------------

const OPS: [Calc['op'], string][] = [['sum', 'Total'], ['count', 'How many'], ['min', 'Lowest'], ['max', 'Highest'], ['avg', 'Average'], ['formula', 'Formula']]
const OF: Record<string, [string, string][]> = {
  character: [['inventory', 'its inventory (items)'], ['groups', 'its groups']],
  item: [['owner', 'its owner (the character holding it)']],
  group: [['characters', 'its characters']],
}
const OF_KIND: Record<string, string> = { inventory: 'item', groups: 'group', owner: 'character', characters: 'character' }

/** A calculated variable's calculation: over a list, or a formula of the thing's own numbers. */
export function CalcEditor({ kind, variable, doc, onSave }: {
  kind: string; variable: TemplateVariable; doc: SagaTemplateDoc; onSave: (calc: Calc) => void
}) {
  const calc: Calc = variable.calc ?? { op: 'count', of: (OF[kind]?.[0]?.[0] ?? 'inventory') as 'inventory' }
  const own = numeric(doc, kind).filter((v) => v.key !== variable.key)
  const setOp = (op: Calc['op']) => {
    if (op === 'formula') return onSave({ op, formula: own[0]?.key ?? '0' })
    const of = (calc.op !== 'formula' ? calc.of : OF[kind][0][0]) as 'inventory'
    const first = numeric(doc, OF_KIND[of], true)[0]?.key
    onSave(op === 'count' ? { op, of } : { op, of, variable: calc.op !== 'formula' && calc.variable ? calc.variable : first ?? '' })
  }
  return (
    <div className="calc-editor">
      <span className="field-label">Worked out as</span>
      <select value={calc.op} aria-label="Calculation" onChange={(e) => setOp(e.target.value as Calc['op'])}>
        {OPS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {calc.op === 'formula' ? (
        <>
          <input key={calc.formula} defaultValue={calc.formula} aria-label="Formula" placeholder="strength * 15"
            onBlur={(e) => e.target.value.trim() && e.target.value !== calc.formula && onSave({ op: 'formula', formula: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          <span className="muted small">Its own numbers and counters ({own.map((v) => v.key).join(', ') || 'none yet'}), + − × ÷ as + - * /,
            brackets, min, max, floor, ceil, round.</span>
        </>
      ) : (
        <>
          <label className="inline">of
            <select value={calc.of} onChange={(e) => {
              const of = e.target.value as 'inventory'
              const first = numeric(doc, OF_KIND[of], true)[0]?.key ?? ''
              onSave(calc.op === 'count' ? { op: 'count', of } : { op: calc.op, of, variable: first })
            }}>
              {(OF[kind] || []).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          {calc.op !== 'count' && (
            <label className="inline">their
              <select value={calc.variable ?? ''} onChange={(e) => onSave({ ...calc, variable: e.target.value })}>
                {numeric(doc, OF_KIND[calc.of], true).map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
              </select>
            </label>
          )}
          {calc.op !== 'count' && (
            <label className="inline">each multiplied by
              <select value={calc.times ?? ''} onChange={(e) => {
                const { times: _drop, ...rest } = calc
                void _drop
                onSave(e.target.value ? { ...rest, times: e.target.value } : rest)
              }}>
                <option value="">—</option>
                {numeric(doc, OF_KIND[calc.of]).map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}
      <span className="muted small">Worked out by the server whenever it's shown: nobody types it.</span>
    </div>
  )
}

// -- actions ------------------------------------------------------------------------------------------------

function VariableSelect({ doc, kind, value, onChange }: { doc: SagaTemplateDoc; kind: string; value: string; onChange: (key: string) => void }) {
  const options = numeric(doc, kind)
  return (
    <select value={value} aria-label="Variable" onChange={(e) => onChange(e.target.value)}>
      {!options.some((v) => v.key === value) && <option value={value}>{value || '—'}</option>}
      {options.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
    </select>
  )
}

function PlaceSelect({ on, value, onChange }: { on: ActionOn; value: ActionPlace; onChange: (place: ActionPlace) => void }) {
  if (PLACES[on].length < 2) return null
  return (
    <select value={value} aria-label="Where" onChange={(e) => onChange(e.target.value as ActionPlace)}>
      {PLACES[on].map((p) => <option key={p} value={p}>{PLACE_LABELS[on][p]}</option>)}
    </select>
  )
}

/** A number typed in (saved on leaving the field). */
function NumberInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <input className="amount" type="number" min={0} key={value} defaultValue={value} aria-label="Amount"
      onBlur={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0 && n !== value) onChange(n) }} />
  )
}

type Amount = number | 'max' | ActionFormula

/**
 * A formula with its builder: the text (dice like 2d6 or "level d20", the thing's numbers, + - * / and brackets,
 * min max floor ceil round abs), and buttons that add a die (a count, or a variable's worth, of a size), a variable
 * or an operator. Saved on leaving the text or when a button adds something; the server checks it.
 */
export function FormulaBuilder({ value, variables, onChange }: {
  value: string; variables: TemplateVariable[]; onChange: (formula: string) => void
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const [count, setCount] = useState('1')
  const [sides, setSides] = useState(20)
  const add = (piece: string, op = ' + ') => {
    const trimmed = text.trim()
    const joined = !trimmed || /[+\-*/(]$/.test(trimmed) ? `${trimmed}${trimmed ? ' ' : ''}${piece}` : `${trimmed}${op}${piece}`
    setText(joined)
    onChange(joined)
  }
  const known = new Set(variables.map((v) => v.key))
  const unknown = (text.match(/[A-Za-z_]\w*/g) || []).filter((w) => !known.has(w) && !/^d\d+$/i.test(w)
    && !['min', 'max', 'floor', 'ceil', 'round', 'abs'].includes(w))
  return (
    <div className="formula-builder">
      <input className="formula-text" value={text} placeholder="e.g. level d20 + int" aria-label="Formula"
        onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() && text !== value && onChange(text.trim())}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      {unknown.length > 0 && <span className="small error-inline">Not a number here: {[...new Set(unknown)].join(', ')}</span>}
      <div className="formula-tools">
        <span className="muted small">Dice</span>
        <select value={count} aria-label="How many dice" onChange={(e) => setCount(e.target.value)}>
          {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={String(n)}>{n}</option>)}
          {variables.map((v) => <option key={v.key} value={v.key}>{v.name} ×</option>)}
        </select>
        <select value={sides} aria-label="Dice size" onChange={(e) => setSides(Number(e.target.value))}>
          {DICE_SIDES.map((n) => <option key={n} value={n}>d{n}</option>)}
        </select>
        <button type="button" className="small" onClick={() => add(/^\d+$/.test(count) ? `${count}d${sides}` : `${count} d${sides}`)}>＋ Dice</button>
        <span className="formula-sep" />
        {variables.map((v) => (
          <button key={v.key} type="button" className="chip small" title={`Add ${v.name} (${v.key})`} onClick={() => add(v.key)}>{v.name}</button>
        ))}
        <span className="formula-sep" />
        {['+', '-', '*', '/', '(', ')'].map((op) => (
          <button key={op} type="button" className="small ghost" onClick={() => {
            const joined = `${text.trim()} ${op}`.trim()
            setText(joined)
            if (op === ')') onChange(joined)
          }}>{op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : op}</button>
        ))}
      </div>
      <span className="muted small">Rolled each time the action runs: "level d20" rolls a d20 per level; the values are the thing's own.</span>
    </div>
  )
}

/** An amount: Fixed (a number), Max (a change adding to or setting a counter: to its maximum) or Formula. */
function AmountField({ value, canMax, maxHint = 'fills it', variables, onChange }: {
  value: Amount; canMax: boolean; maxHint?: string; variables: TemplateVariable[]; onChange: (amount: Amount) => void
}) {
  const mode = value === 'max' ? 'max' : isFormula(value) ? 'formula' : 'fixed'
  return (
    <span className="amount-field">
      <select value={mode} aria-label="Amount" onChange={(e) => {
        const next = e.target.value
        onChange(next === 'max' ? 'max' : next === 'formula' ? { formula: typeof value === 'number' ? String(value) : '1' } : 1)
      }}>
        <option value="fixed">Fixed</option>
        {canMax && <option value="max">Max</option>}
        <option value="formula">Formula</option>
      </select>
      {mode === 'fixed' && <NumberInput value={value as number} onChange={onChange} />}
      {mode === 'max' && <span className="muted small">{maxHint}</span>}
      {mode === 'formula' && <FormulaBuilder value={(value as ActionFormula).formula} variables={variables} onChange={(formula) => onChange({ formula })} />}
    </span>
  )
}

type EditorTab = 'settings' | 'mechanics' | 'by' | 'chain'

/** The archetypes an action comes with, by name ("Fighter, Monk"): what tells two actions of one name apart. */
function comesWith(doc: SagaTemplateDoc, action: ActionDef): string {
  return (action.archetypes ?? []).map((k) => (doc.archetypes || []).find((a) => a.key === k)?.name ?? k).join(', ')
}
const EDITOR_TABS: [EditorTab, string][] = [['settings', 'Settings'], ['mechanics', 'Mechanics'], ['by', 'Triggered by'], ['chain', 'Trigger chain']]

const CUE_LABELS: Record<ActionCue, string> = { fight_start: 'A fight starts', round_start: 'A round starts', turn_start: 'Its turn starts', turn_end: 'Its turn ends', fight_end: 'The fight ends' }

/** An action's chain as a graph (plan 146): what ends up running it on its left, what it ends up running on its
 *  right, in columns by steps away. A full line is a "Then" line; a dashed one, "runs after". Another action's box
 *  opens it. */
function ChainGraph({ action, actions, onOpen }: { action: ActionDef; actions: ActionDef[]; onOpen: (key: string) => void }) {
  const chain = chainOf(actions, action.key)
  const loop = loopThrough(actions, action.key)
  const byKey = new Map(actions.map((a) => [a.key, a]))
  const W = 264, H = 40, GX = 72, GY = 8
  // A long column (everything a rest brings back): the action itself starts in view
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = scroll.current, here = box?.querySelector<HTMLElement>('.chain-node.here')
    if (!box || !here) return
    box.scrollTop = here.offsetTop + here.offsetHeight / 2 - box.clientHeight / 2
    box.scrollLeft = here.offsetLeft + here.offsetWidth / 2 - box.clientWidth / 2
  }, [action.key])
  const sizes = new Map(chain.columns.map((c) => [c, chain.nodes.filter((n) => n.column === c).length]))
  const at = (n: { column: number; row: number }) => ({
    x: chain.columns.indexOf(n.column) * (W + GX),
    y: n.row * (H + GY) + ((chain.rows - (sizes.get(n.column) ?? 1)) * (H + GY)) / 2,
  })
  const place = new Map(chain.nodes.map((n) => [n.key, at(n)]))
  const width = chain.columns.length * (W + GX) - GX
  const height = chain.rows * (H + GY) - GY
  return (
    <section className="action-chain">
      {loop && <div className="error" role="alert">A loop: {loop.map((k) => byKey.get(k)?.name ?? k).join(' → ')}. Running stops at the repeat, but one of these links should go.</div>}
      {chain.nodes.length === 1 ? <p className="muted small">Nothing makes it run but its own button, and it runs nothing else.</p> : (
        <>
          <p className="muted small">Left: what ends up running it. Right: what it ends up running. <span className="chain-key"><i className="chain-line" /> a "Then" line</span>
            <span className="chain-key"><i className="chain-line dashed" /> runs after</span> A box opens its action.</p>
          <div className="chain-scroll" ref={scroll}>
            <div className="chain-board" style={{ width, height }}>
              <svg width={width} height={height} aria-hidden>
                <defs><marker id="chain-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" /></marker></defs>
                {chain.links.map((l) => {
                  const a = place.get(l.from)!, b = place.get(l.to)!
                  const forward = b.x > a.x
                  const x1 = forward ? a.x + W : a.x, x2 = forward ? b.x : b.x + (b.x === a.x ? 0 : W)
                  const y1 = a.y + H / 2, y2 = b.y + H / 2
                  const bend = forward ? GX / 2 : -GX / 2
                  return <path key={`${l.from}>${l.to}:${l.how}`} className={`chain-link ${l.how}`} markerEnd="url(#chain-arrow)"
                    d={`M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - (b.x === a.x ? -GX / 2 : bend)} ${y2} ${x2} ${y2}`} />
                })}
              </svg>
              {chain.nodes.map((n) => {
                const a = byKey.get(n.key)!
                const spot = place.get(n.key)!
                return (
                  <button key={n.key} type="button" className={`chain-node ${n.key === action.key ? 'here' : ''} ${loop?.includes(n.key) ? 'looped' : ''}`}
                    style={{ left: spot.x, top: spot.y, width: W, height: H }} disabled={n.key === action.key} title={a.name}
                    onClick={() => onOpen(n.key)}>
                    <span className="chain-node-name">{a.name}</span><OnTag on={a.on} />
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </section>
  )
}

/** An action in a window: Settings (name, description, what it's on, for which types, who runs it), Mechanics
 *  (costs, changes, the actions it runs next), Triggered by (what makes it run: the actions it runs after, the ones
 *  that trigger it, the turns) and Trigger chain (the graph of all that). */
function ActionEditor({ action, doc, actions, run, error, onGone, tab, setTab, onOpen }: {
  action: ActionDef; doc: SagaTemplateDoc; actions: ActionDef[]; run: Run; error: string; onGone: () => void
  tab: EditorTab; setTab: (tab: EditorTab) => void; onOpen: (key: string) => void
}) {
  const update = (changes: Partial<ActionDef>) => void run('action.update', { key: action.key, changes })
  const on = action.on
  const first = (kind: string) => numeric(doc, kind)[0]?.key ?? ''
  const kindOf = (place: ActionPlace) => placeKind(on, place)
  const isCounter = (kind: string, key: string) => docVariables(doc, kind).find((v) => v.key === key)?.type === 'counter'
  const types = on === 'group' ? {} : doc.kinds[on]?.types || {}
  const names = {
    nameOf: (kind: string, key: string) => docVariables(doc, kind).find((v) => v.key === key)?.name ?? key,
    actionName: (key: string) => actions.find((a) => a.key === key)?.name ?? key,
    conditionName: (key: string) => (doc.conditions || []).find((c) => c.key === key)?.name ?? key,
  }
  // Plan 76: its Conditions lines (put on, take off, a level more or less) on itself, its party, or picked creatures
  const conditions = doc.conditions || []
  const condLines = action.conditions || []
  const setCondLine = (i: number, changes: Partial<ActionConditionLine>) => update({ conditions: condLines.map((c, j) => (j === i ? { ...c, ...changes } : c)) })
  const setCost = (i: number, changes: Partial<ActionCost>) => update({ costs: action.costs.map((c, j) => (j === i ? { ...c, ...changes } : c)) })
  const setChange = (i: number, changes: Partial<ActionChange>) => update({ changes: action.changes.map((g, j) => (j === i ? { ...g, ...changes } : g)) })
  // "Max" (to the counter's maximum) is for adding to or setting a counter
  const canMax = (g: Pick<ActionChange, 'target' | 'variable' | 'op'>) => g.op !== 'remove' && isCounter(kindOf(g.target), g.variable)
  const setTrigger = (i: number, changes: Partial<ActionTrigger>) => update({ triggers: action.triggers.map((t, j) => (j === i ? { ...t, ...changes } : t)) })
  const byName = (a: ActionDef, b: ActionDef) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
  const triggerable = (place: ActionPlace) => actions.filter((a) => a.on === kindOf(place)).sort(byName)
  // Plan 146: what would end with this action running itself can't be picked
  const loops = (key: string) => wouldLoop(actions, action.key, key)
  const after = action.after ?? []
  const followers = actions.filter((a) => (a.after ?? []).includes(action.key)).sort(byName)
  const triggering = actions.filter((a) => a.triggers.some((t) => t.action === action.key)).sort(byName)
  const free = (place: ActionPlace) => triggerable(place).filter((a) => !loops(a.key))
  const lines = describeAction(action, names.nameOf, names.actionName, names.conditionName)
  const usedBy = triggering.map((a) => a.name)

  return (
    <div className="action-editor">
      {error && <div className="error">{error}</div>}
      <div className="tool-tabs" role="tablist" aria-label="The action">
        {EDITOR_TABS.map(([key, name]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={`tool-tab ${tab === key ? 'on' : ''}`} onClick={() => setTab(key)}>{name}</button>
        ))}
      </div>
      {tab === 'settings' ? (
        <section className="action-settings">
          <label>Name<input key={action.key + action.name} defaultValue={action.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== action.name && update({ name: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></label>
          <label>Description<textarea key={action.key + action.description} rows={3} defaultValue={action.description} placeholder="What it means in the story"
            onBlur={(e) => e.target.value !== action.description && update({ description: e.target.value })} /></label>
          <div className="field"><span className="field-label">On</span>
            <span>{ON_LABELS[on]} <span className="muted small">(for another kind, make a new action)</span></span>
          </div>
          {on !== 'group' && Object.keys(types).length > 1 && (
            <div className="field"><span className="field-label">Only for</span>
              <div className="chips">
                <button type="button" className={`chip ${action.types.length === 0 ? 'on' : ''}`} onClick={() => update({ types: [] })}>Every {on}</button>
                {Object.entries(types).map(([key, t]) => {
                  const has = action.types.includes(key)
                  return <button key={key} type="button" className={`chip ${has ? 'on' : ''}`}
                    onClick={() => update({ types: has ? action.types.filter((x) => x !== key) : [...action.types, key] })}>{t.name}</button>
                })}
              </div>
            </div>
          )}
          {on === 'character' && (doc.archetypes || []).length > 0 && (
            <div className="field"><span className="field-label">Comes with <span className="muted small">(only characters with one of these archetypes; none: all)</span></span>
              <div className="chips">
                {(action.archetypes ?? []).map((k) => (
                  <button key={k} type="button" className="chip on" title="Take it off"
                    onClick={() => update({ archetypes: (action.archetypes ?? []).filter((x) => x !== k) })}>{(doc.archetypes || []).find((a) => a.key === k)?.name ?? k} ✕</button>
                ))}
                <select value="" aria-label="Add an archetype it comes with"
                  onChange={(e) => e.target.value && update({ archetypes: [...(action.archetypes ?? []), e.target.value] })}>
                  <option value="">＋ Archetype</option>
                  {(doc.archetype_categories || []).map((c) => (
                    <optgroup key={c.key} label={c.name}>
                      {(doc.archetypes || []).filter((a) => a.category === c.key && !(action.archetypes ?? []).includes(a.key)).map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
                    </optgroup>
                  ))}
                </select>
                {(action.archetypes ?? []).length > 0 && (
                  <label className="check small">from level
                    <input type="number" min={1} max={30} key={action.min_level ?? 1} defaultValue={action.min_level ?? 1} className="tiny-number"
                      onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n !== (action.min_level ?? 1)) update({ min_level: n }) }} /></label>
                )}
              </div>
            </div>
          )}
          <label>What it is like <span className="muted small">(how a Stage's EFX - Actions shows it being run)</span>
            <select value={action.kind ?? 'common'} onChange={(e) => update({ kind: e.target.value as ActionDef['kind'] })}>
              <option value="spell">Spell-like</option>
              <option value="ability">Ability-like</option>
              <option value="common">Common</option>
              <option value="system">System</option>
            </select></label>
          <div className="field"><span className="field-label">Icon <span className="muted small">(before its name, wherever it is listed or rolled)</span></span>
            <div className="chips">
              <IconField value={action.icon} color={action.icon_color} label={`${action.name}: icon`} onPick={(key) => update({ icon: key ?? '' })} />
              {action.icon && (
                <>
                  <input type="color" key={action.key + (action.icon_color ?? '')} defaultValue={action.icon_color ?? '#e6dfd3'} aria-label={`${action.name}: icon color`}
                    onBlur={(e) => e.target.value !== (action.icon_color ?? '') && update({ icon_color: e.target.value })} />
                  {action.icon_color && <button type="button" className="small ghost" onClick={() => update({ icon_color: '' })}>Theme color</button>}
                </>
              )}
            </div>
          </div>
          <label>Used as <span className="muted small">(Action, Bonus Action, Reaction…: a label beside its name)</span>
            <input key={action.key + (action.activation ?? '')} defaultValue={action.activation ?? ''}
              onBlur={(e) => e.target.value !== (action.activation ?? '') && update({ activation: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={action.listed !== false} onChange={(e) => update({ listed: e.target.checked })} />
            Has a button <span className="muted small">(off: it only runs from what triggers it: see Triggered by)</span></label>
          <div className="field"><span className="field-label">Who can run it <span className="muted small">(the DM always can)</span></span>
            <div className="chips">
              {(Object.keys(WHO_LABELS) as ActionDef['who'][]).map((w) => (
                <button key={w} type="button" title={WHO_HINTS[w]} className={`chip ${action.who === w ? 'on' : ''}`} onClick={() => update({ who: w })}>{WHO_LABELS[w]}</button>
              ))}
            </div>
          </div>
          <div className="field"><span className="field-label">Notify <span className="muted small">(who is told it ran; the DM always is)</span></span>
            <div className="chips">
              {(Object.keys(NOTIFY_LABELS) as NonNullable<ActionDef['notify']>[]).map((n) => (
                <button key={n} type="button" title={NOTIFY_HINTS[n]} className={`chip ${(action.notify ?? 'user') === n ? 'on' : ''}`} onClick={() => update({ notify: n })}>{NOTIFY_LABELS[n]}</button>
              ))}
            </div>
            <span className="muted small">{NOTIFY_HINTS[action.notify ?? 'user']}.</span>
          </div>
          <div className="button-row">
            <span className="spacer" />
            {usedBy.length ? <span className="muted small">Triggered by {usedBy.join(', ')}: it can't be deleted</span> : (
              <button className="small ghost danger" onClick={() => {
                if (window.confirm(`Delete the action "${action.name}"?`)) void run('action.delete', { key: action.key }).then((ok) => ok && onGone())
              }}>Delete the action</button>
            )}
          </div>
        </section>
      ) : tab === 'by' ? (
        <section className="action-by">
          <h3>Runs after</h3>
          <p className="muted small">Whenever one of these runs, this one runs too, on the same {on}: the other action needs no line for it.
            What comes back on a rest says so here, and the rest stays simple.</p>
          {after.length > 0 && (
            <ul className="action-links">
              {after.map((key) => {
                const other = actions.find((a) => a.key === key)
                return (
                  <li key={key}>
                    <button type="button" className="link" onClick={() => onOpen(key)}>{other?.name ?? key}</button>
                    {other && <OnTag on={other.on} />}
                    <button type="button" className="small ghost" aria-label={`Stop running after ${other?.name ?? key}`}
                      onClick={() => update({ after: after.filter((k) => k !== key) })}>✕</button>
                  </li>
                )
              })}
            </ul>
          )}
          <div><ActionPicker label="＋ Run after…"
            choices={actions.filter((a) => a.on === on && a.key !== action.key && !after.includes(a.key))
              .map((a) => ({ key: a.key, name: a.name, on: a.on, kind: a.kind, icon: a.icon, icon_color: a.icon_color, note: comesWith(doc, a) || undefined,
                refused: wouldLoop(actions, a.key, action.key) ? 'would loop' : undefined }))}
            onPick={(key) => update({ after: [...after, key] })} /></div>
          <h3>Triggered by</h3>
          <p className="muted small">Actions that run it as one of their own lines (their Mechanics › Then).</p>
          {triggering.length ? (
            <ul className="action-links">
              {triggering.map((a) => (
                <li key={a.key}><button type="button" className="link" onClick={() => onOpen(a.key)}>{a.name}</button><OnTag on={a.on} /></li>
              ))}
            </ul>
          ) : <span className="muted small">No action triggers it.</span>}
          {on === 'character' && (
            <>
              <h3>Proposed by the turns</h3>
              <p className="muted small">The turn controls propose it then, in the DM's review, for whoever has it: the DM confirms.</p>
              <div className="chips">
                {(Object.keys(CUE_LABELS) as ActionCue[]).map((cue) => {
                  const has = (action.cues ?? []).includes(cue)
                  return <button key={cue} type="button" className={`chip ${has ? 'on' : ''}`}
                    onClick={() => update({ cues: has ? (action.cues ?? []).filter((x) => x !== cue) : [...(action.cues ?? []), cue] })}>{CUE_LABELS[cue]}</button>
                })}
              </div>
            </>
          )}
        </section>
      ) : tab === 'chain' ? (
        <ChainGraph action={action} actions={actions} onOpen={onOpen} />
      ) : (
        <section className="action-mechanics">
          <div className="field"><span className="field-label">What it does</span>
            {lines.length ? <ul className="action-summary">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : <span className="muted small">Nothing yet: add costs, changes or what it runs next.</span>}
          </div>
          <h3>Costs</h3>
          <p className="muted small">What it takes. Needed: not enough, and it doesn't run. Not spent: it only checks it's there.</p>
          {action.costs.map((c, i) => (
            <div key={i} className="rule-row">
              <PlaceSelect on={on} value={c.source} onChange={(source) => setCost(i, { source, variable: first(kindOf(source)) })} />
              <AmountField value={c.amount} canMax={false} variables={numeric(doc, kindOf(c.source))} onChange={(amount) => setCost(i, { amount: amount as ActionCost['amount'] })} />
              <VariableSelect doc={doc} kind={kindOf(c.source)} value={c.variable} onChange={(variable) => setCost(i, { variable })} />
              <label className="check small"><input type="checkbox" checked={c.consume} onChange={(e) => setCost(i, { consume: e.target.checked })} /> Spent</label>
              <label className="check small"><input type="checkbox" checked={c.required} onChange={(e) => setCost(i, { required: e.target.checked })} /> Needed</label>
              <button className="small ghost" aria-label="Remove cost" onClick={() => update({ costs: action.costs.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button className="small" disabled={!PLACES[on].some((p) => first(kindOf(p)))}
            onClick={() => {
              const source = PLACES[on].find((p) => first(kindOf(p))) ?? 'self'
              update({ costs: [...action.costs, { source, variable: first(kindOf(source)), amount: 1, consume: true, required: true }] })
            }}>＋ Cost</button>
          <h3>Changes</h3>
          <p className="muted small">What it changes: <strong>adds</strong> (a counter never passes its maximum), <strong>removes</strong> (never below 0)
            or <strong>sets</strong> a value. "Max" is a counter's maximum; a formula rolls its dice each time.</p>
          {action.changes.map((g, i) => (
            <div key={i} className="rule-row">
              <PlaceSelect on={on} value={g.target} onChange={(target) => setChange(i, { target, variable: first(kindOf(target)), amount: 1 })} />
              <select className="change-op" value={g.op ?? 'add'} aria-label="What it does"
                onChange={(e) => {
                  const op = e.target.value as ChangeOp
                  setChange(i, { op, ...(g.amount === 'max' && !canMax({ ...g, op }) ? { amount: 1 } : {}) })
                }}>
                {(Object.keys(OP_LABELS) as ChangeOp[]).map((op) => <option key={op} value={op}>{OP_LABELS[op]}</option>)}
              </select>
              <AmountField value={g.amount} canMax={canMax(g)} maxHint={g.op === 'set' ? 'its maximum' : 'fills it'} variables={numeric(doc, kindOf(g.target))}
                onChange={(amount) => setChange(i, { amount })} />
              <VariableSelect doc={doc} kind={kindOf(g.target)} value={g.variable}
                onChange={(variable) => setChange(i, { variable, ...(g.amount === 'max' && !canMax({ ...g, variable }) ? { amount: 1 } : {}) })} />
              <button className="small ghost" aria-label="Remove change" onClick={() => update({ changes: action.changes.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button className="small" disabled={!PLACES[on].some((p) => first(kindOf(p)))}
            onClick={() => {
              const target = PLACES[on].find((p) => first(kindOf(p))) ?? 'self'
              update({ changes: [...action.changes, { target, variable: first(kindOf(target)), op: 'add', amount: 1 }] })
            }}>＋ Change</button>
          <h3>Then</h3>
          <p className="muted small">Other actions it runs, as part of it (a party's long rest runs each character's).</p>
          {action.triggers.map((t, i) => (
            <div key={i} className="rule-row">
              <PlaceSelect on={on} value={t.target} onChange={(target) => setTrigger(i, { target, action: triggerable(target)[0]?.key ?? '' })} />
              <select value={t.action} aria-label="Action" onChange={(e) => setTrigger(i, { action: e.target.value })}>
                {triggerable(t.target).map((a) => <option key={a.key} value={a.key} disabled={a.key !== t.action && loops(a.key)}>{a.name}{a.key !== t.action && loops(a.key) ? ' (would loop)' : ''}</option>)}
              </select>
              <span className="rule-skips">
                {(['skip_costs', 'skip_changes', 'skip_triggers'] as const).map((flag) => (
                  <label key={flag} className="check small"><input type="checkbox" checked={t[flag]} onChange={(e) => setTrigger(i, { [flag]: e.target.checked })} />
                    {' '}No {flag === 'skip_costs' ? 'costs' : flag === 'skip_changes' ? 'changes' : 'triggers'}</label>
                ))}
              </span>
              <button className="small ghost" aria-label="Remove trigger" onClick={() => update({ triggers: action.triggers.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button className="small" disabled={!PLACES[on].some((p) => free(p).length)}
            onClick={() => {
              const target = PLACES[on].find((p) => p !== 'self' && free(p).length) ?? PLACES[on].find((p) => free(p).length) ?? 'self'
              update({ triggers: [...action.triggers, { target, action: free(target)[0]?.key ?? '', skip_costs: false, skip_changes: false, skip_triggers: false }] })
            }}>＋ Then…</button>
          {followers.length > 0 && (
            <div className="field"><span className="field-label">Also runs after it <span className="muted small">(each says so itself, in its Triggered by)</span></span>
              <ul className="action-links">
                {followers.map((a) => <li key={a.key}><button type="button" className="link" onClick={() => onOpen(a.key)}>{a.name}</button></li>)}
              </ul>
            </div>
          )}
          <h3>Conditions</h3>
          <p className="muted small">Conditions it puts on or takes off (Template › Conditions). On picked creatures, running it asks
            “On whom?”: the live Stage's creatures whoever runs it sees.</p>
          {condLines.map((c, i) => {
            const def = conditions.find((d) => d.key === c.condition)
            return (
              <div key={i} className="rule-row">
                <select value={c.do} aria-label="What it does" onChange={(e) => setCondLine(i, { do: e.target.value as ActionConditionLine['do'] })}>
                  {(Object.keys(COND_DOES) as ActionConditionLine['do'][]).map((d) => <option key={d} value={d}>{COND_DOES[d]}</option>)}
                </select>
                <select value={c.condition} aria-label="Condition" onChange={(e) => setCondLine(i, { condition: e.target.value })}>
                  {conditions.map((d) => <option key={d.key} value={d.key}>{d.icon} {d.name}</option>)}
                </select>
                <select value={c.target} aria-label="On whom" onChange={(e) => setCondLine(i, { target: e.target.value as ActionConditionLine['target'] })}>
                  {COND_TARGETS[on].map((t) => <option key={t} value={t}>{COND_TARGET_LABELS[t]}</option>)}
                </select>
                {c.do === 'apply' && (
                  <>
                    {def && def.levels > 1 && (
                      <label className="small">Level <input type="number" className="narrow" min={1} max={def.levels} key={`${i}-${c.level}`} defaultValue={c.level ?? 1}
                        onBlur={(e) => Number(e.target.value) !== (c.level ?? 1) && setCondLine(i, { level: Math.max(1, Number(e.target.value) || 1) })} /></label>
                    )}
                    <label className="small">Rounds <input type="number" className="narrow" min={1} max={1000} placeholder="its own" key={`${i}-${c.rounds}`} defaultValue={c.rounds ?? ''}
                      onBlur={(e) => setCondLine(i, { rounds: e.target.value ? Math.max(1, Number(e.target.value)) : null })} /></label>
                  </>
                )}
                <button className="small ghost" aria-label="Remove conditions line" onClick={() => update({ conditions: condLines.filter((_, j) => j !== i) })}>✕</button>
              </div>
            )
          })}
          <button className="small" disabled={!conditions.length} title={conditions.length ? undefined : 'Make conditions in Template › Conditions first'}
            onClick={() => update({ conditions: [...condLines, { do: 'apply', condition: conditions[0].key, target: COND_TARGETS[on][0] }] })}>＋ Conditions line</button>
        </section>
      )}
    </div>
  )
}

/** Template › Actions: every action as a card (filtered: search, what it's on, who runs it, a type); a card opens
 *  the action's window; ＋ New action names one and opens it. */
export function ActionsTab({ view, run, error }: { view: SagaTemplateView; run: Run; error: string }) {
  const doc = view.template
  const actions = doc.actions || []
  const [open, setOpen] = useState<string | null>(null)
  const [tab, setTab] = useState<EditorTab>('settings')
  const [query, setQuery] = useState('')
  const [onFilter, setOnFilter] = useState<ActionOn | 'all'>('all')
  const [who, setWho] = useState<ActionDef['who'] | 'all'>('all')
  const [type, setType] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [on, setOn] = useState<ActionOn>('character')
  const action = actions.find((a) => a.key === open) ?? null
  // An action just added arrives with the next view: open it then
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...actions].reverse().find((a) => a.name === pending.current)
    if (made) setOpen(made.key)
    pending.current = null
  })
  const add = () => {
    if (!name.trim()) return
    const wanted = name.trim()
    void run('action.add', { name: wanted, on }).then((ok) => { if (ok) { pending.current = wanted; setName(''); setAdding(false) } })
  }
  const names = {
    nameOf: (kind: string, key: string) => docVariables(doc, kind).find((v) => v.key === key)?.name ?? key,
    actionName: (key: string) => actions.find((a) => a.key === key)?.name ?? key,
    conditionName: (key: string) => (doc.conditions || []).find((c) => c.key === key)?.name ?? key,
  }
  const typeChoices = onFilter === 'character' || onFilter === 'item' ? Object.entries(doc.kinds[onFilter]?.types || {}) : []
  const words = query.trim().toLowerCase()
  const shown = actions.filter((a) => (onFilter === 'all' || a.on === onFilter) && (who === 'all' || a.who === who)
    && (!type || !a.types.length || a.types.includes(type))
    && (!words || `${a.name} ${a.description}`.toLowerCase().includes(words)))
  return (
    <div className="actions-page">
      <p className="muted small">Rules players and the DM run in one click: a short rest spends a hit die and gives back HP; a party's
        long rest uses its rations and runs each character's. They show in the character, item and group editors, on sheets
        and in the Stage's Action control.</p>
      <div className="actions-filters">
        <input type="search" placeholder="Search actions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search actions" />
        <div className="chips">
          {(['all', 'character', 'item', 'group'] as const).map((k) => (
            <button key={k} type="button" className={`chip ${onFilter === k ? 'on' : ''}`} onClick={() => { setOnFilter(k); setType('') }}>
              {k === 'all' ? 'All' : ON_LABELS[k]} <span className="muted small">{k === 'all' ? actions.length : actions.filter((a) => a.on === k).length}</span>
            </button>
          ))}
        </div>
        {typeChoices.length > 1 && (
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="For a type">
            <option value="">Every type</option>
            {typeChoices.map(([key, t]) => <option key={key} value={key}>{t.name}</option>)}
          </select>
        )}
        <select value={who} onChange={(e) => setWho(e.target.value as ActionDef['who'] | 'all')} aria-label="Who can run it">
          <option value="all">Anyone runs it</option>
          {(Object.keys(WHO_LABELS) as ActionDef['who'][]).map((w) => <option key={w} value={w}>{WHO_LABELS[w]}</option>)}
        </select>
        <span className="spacer" />
        <button className="primary" onClick={() => setAdding(true)}>＋ New action</button>
      </div>
      {!actions.length ? <p className="muted">No actions yet: ＋ New action makes one.</p>
        : !shown.length ? <p className="muted">No action matches.</p> : (
          sections(shown).map((section) => (
            <section key={section.kind} className="action-section" aria-label={section.title}>
              <h3>{section.title} <span className="muted small">{section.actions.length} · {KIND_HINTS[section.kind]}</span></h3>
              <div className="action-cards">
                {section.actions.map((a) => {
                  const lines = describeAction(a, names.nameOf, names.actionName, names.conditionName)
                  return (
                    <button key={a.key} type="button" className="action-card" onClick={() => { setTab('settings'); setOpen(a.key) }}>
                      <span className="action-card-head"><strong><ActionIcon icon={a.icon} color={a.icon_color} />{a.name}</strong><OnTag on={a.on} /></span>
                      {a.description && <span className="muted small action-card-text">{a.description}</span>}
                      <span className="action-card-lines small">
                        {lines.slice(0, 3).map((l, i) => <span key={i}>{l}</span>)}
                        {lines.length > 3 && <span className="muted">and {lines.length - 3} more</span>}
                        {!lines.length && <span className="muted">Nothing yet</span>}
                      </span>
                      <span className="muted small">{WHO_LABELS[a.who]}{comesWith(doc, a) ? ` · ${comesWith(doc, a)}` : ''}{a.listed === false ? ' · no button' : ''}{a.types.length ? ` · only ${a.types.map((t) => doc.kinds[a.on]?.types?.[t]?.name ?? t).join(', ')}` : ''}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))
        )}
      <Modal open={adding} title="New action" onClose={() => setAdding(false)}>
        <div className="form">
          <label>Name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /></label>
          <div className="field"><span className="field-label">On</span>
            <div className="chips">
              {(['character', 'item', 'group'] as ActionOn[]).map((k) => (
                <button key={k} type="button" className={`chip ${on === k ? 'on' : ''}`} onClick={() => setOn(k)}>{ON_LABELS[k]}</button>
              ))}
            </div>
          </div>
          {error && adding && <div className="error">{error}</div>}
          <div className="button-row"><span className="spacer" /><button className="primary" disabled={!name.trim()} onClick={add}>Make it</button></div>
        </div>
      </Modal>
      <Modal open={Boolean(action)} wide title={action ? `${action.name} · ${ON_LABELS[action.on].toLowerCase()}` : ''} onClose={() => setOpen(null)}>
        {action && <ActionEditor key={action.key} action={action} doc={doc} actions={actions} run={run} error={error} onGone={() => setOpen(null)}
          tab={tab} setTab={setTab} onOpen={setOpen} />}
      </Modal>
    </div>
  )
}
