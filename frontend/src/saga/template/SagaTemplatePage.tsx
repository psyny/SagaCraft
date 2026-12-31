/**
 * The Saga template (DM): what this Saga is built on. Per kind (characters, items, documents, locations): the
 * variables every resource of the kind has, and the types (character types, item types...) with their own
 * variables and who sees the shared ones. Every kind has sub-tabs (plan 38): **Variables** and **Types** (plan 40:
 * character types took over the categories); Characters and Items also **Display templates**. Then what a Saga made from
 * this template starts with (groups, Actors Scene tabs, turn order), and export / import as a JSON file.
 * See docs/concepts/rulesets.md ("Saga templates").
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import type { LevelChange, TemplateSource, SagaTemplateDoc, SagaTemplateView, StartingTab, TemplateArchetype, TemplateVariable } from '../../api/types'
import Modal from '../../components/Modal'
import { describeByLevel, shortValue, valueAt } from '../archetypes'
import { useSaga } from '../SagaContext'
import RollTypesEditor from '../../stage/sets/dice/RollTypesEditor'
import { DIE_SIDES, type RollType } from '../../stage/sets/dice/types'
import { TypesEditor } from './TypesTab'
import { ActionsTab, CalcEditor } from './RulesEditors'
import ConditionsTab from './ConditionsTab'
import TemplatesPage from '../templates/TemplatesPage'
import MovementRulesEditor from './MovementRulesEditor'
import NewMapsEditor from './NewMapsEditor'
import { ArchetypeRulesEditor, CreationTab } from './BuildEditors'
import GuidanceTab from './GuidanceEditor'
import CategoriesEditor from './CategoriesEditor'
import ModulesTab from './ModulesTab'
import { ExportWindow, ImportWindow, skippedNote } from './TemplateFileWindows'

const KIND_LABELS: Record<string, { title: string; one: string; types: string; typeOne: string; hint: string }> = {
  character: { title: 'Characters', one: 'character', types: 'Character types', typeOne: 'type',
    hint: 'Each is a section of the Characters page (Player, Major NPC…): whether they\'re player characters, whether new ones are instanceable.' },
  item: { title: 'Items', one: 'item', types: 'Item types', typeOne: 'type', hint: 'Each type adds its own variables.' },
  document: { title: 'Documents', one: 'document', types: 'Document types', typeOne: 'type', hint: 'Documents are pages of text or pictures; variables add details.' },
  location: { title: 'Locations', one: 'location', types: 'Location types', typeOne: 'type', hint: 'The map is the location\'s own; variables add details.' },
  event: { title: 'Events', one: 'event', types: 'Event types', typeOne: 'type', hint: 'Every event has one date (the timeline); variables add details.' },
}
const TYPE_LABELS: Record<string, string> = {
  text: 'Text', rich_text: 'Long text', number: 'Number', boolean: 'Yes / no', choice: 'Choice', counter: 'Counter (current / max)',
  image: 'Picture', member_ref: 'Members', resource_ref: 'Reference', list: 'List', pages: 'Pages', date: 'Date',
  calculated: 'Calculated',
}
// Viewers see what players see and never edit, so they're no choice of their own
const ROLES: [string, string, string][] = [['players', 'Players', 'Every player (and viewer: they see what players see)'],
  ['controllers', 'Its players', 'Its players in control, and whoever its "who can edit" names']]
const TAB_NAMES: Record<string, string> = { modules: 'Modules', group: 'Groups', archetypes: 'Archetypes', creation: 'Creation', guidance: 'Guidance', actions: 'Actions', conditions: 'Conditions', starting: 'Starting content' }
const PART_HINTS: Record<string, string> = {
  Rules: 'What a character, item or place is, and how characters are built',
  Game: 'What happens in play',
  Starting: 'What a new Saga starts with',
}
// The tabs under the template's parts (plan 99). The display part is Characters' and Items' "Display templates".
const TAB_GROUPS: [string, string[]][] = [
  ['Rules', ['modules', 'character', 'item', 'document', 'location', 'event', 'group', 'archetypes', 'creation', 'guidance']],
  ['Game', ['actions', 'conditions']],
  ['Starting', ['starting']],
]
/** A kind's sub-tabs (plan 38): its variables, its types (items: categories), and for characters their categories and
 * for characters and items their display templates. */
const SUBS: Record<string, [string, string][]> = {
  character: [['variables', 'Variables'], ['families', 'Categories'], ['types', 'Types'], ['displays', 'Display templates']],
  item: [['variables', 'Variables'], ['types', 'Types'], ['displays', 'Display templates']],
  document: [['variables', 'Variables'], ['types', 'Types']],
  location: [['variables', 'Variables'], ['types', 'Types'], ['world_map', 'World map'], ['local_map', 'Local map'], ['new_maps', 'New maps']],
  event: [['variables', 'Variables'], ['types', 'Types']],
}
const LAYOUTS: [string, string][] = [['grid', 'Grid'], ['row', 'Row'], ['circle', 'Circle'], ['bar', 'Turn bar'], ['boundary', 'Boundary'], ['free', 'Free'], ['standee', 'Standee']]

const locked = (v: TemplateVariable) => Boolean(v.required || v.controllers || v.parent || v.ends)
type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>

/** Who sees / edits: the DM always; players (viewers see what they see), the character's own players. */
function RoleChips({ value, kind, onChange, disabled = false }: { value: string[]; kind: string; onChange: (v: string[]) => void; disabled?: boolean }) {
  const current = value.filter((k) => k !== 'viewers')
  return (
    <div className="chips">
      <span className="chip on" title="The DM always does">DM</span>
      {ROLES.filter(([k]) => k !== 'controllers' || kind === 'character' || kind === 'archetype').map(([key, label, hint]) => {
        const on = value.includes(key)
        return (
          <button key={key} type="button" disabled={disabled} className={`chip ${on ? 'on' : ''}`} title={hint}
            onClick={() => onChange(on ? current.filter((x) => x !== key) : [...current, key])}>{label}</button>
        )
      })}
    </div>
  )
}

function DefaultField({ variable, onSave }: { variable: TemplateVariable; onSave: (v: unknown) => void }) {
  const value = variable.default
  switch (variable.type) {
    case 'text':
    case 'rich_text':
    case 'number':
      return (
        <label>Starts as
          <input key={`${variable.key}-${String(value)}`} type={variable.type === 'number' ? 'number' : 'text'} defaultValue={value === null || value === undefined ? '' : String(value)}
            onBlur={(e) => {
              const raw = e.target.value
              const next = raw === '' ? null : variable.type === 'number' ? Number(raw) : raw
              if (next !== value) onSave(next)
            }} />
        </label>
      )
    case 'boolean':
      return <label className="check"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onSave(e.target.checked)} /> Starts as yes</label>
    case 'choice':
      return (
        <label>Starts as
          <select value={(value as string) ?? ''} onChange={(e) => onSave(e.target.value || null)}>
            <option value="">—</option>
            {(variable.options || []).map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
      )
    case 'counter': {
      const c = (value as { current: number; max: number; min?: number }) || { current: 0, max: 0 }
      return (
        <div className="grid-3">
          <label className="inline">Starts at<input key={`c-${c.current}`} type="number" defaultValue={c.current} onBlur={(e) => Number(e.target.value) !== c.current && onSave({ ...c, current: Number(e.target.value) })} /></label>
          <label className="inline">Min<input key={`n-${c.min ?? 0}`} type="number" defaultValue={c.min ?? 0} onBlur={(e) => Number(e.target.value) !== (c.min ?? 0) && onSave({ ...c, min: Number(e.target.value) })} /></label>
          <label className="inline">Max<input key={`m-${c.max}`} type="number" defaultValue={c.max} onBlur={(e) => Number(e.target.value) !== c.max && onSave({ ...c, max: Number(e.target.value) })} /></label>
        </div>
      )
    }
    default:
      return null
  }
}

function VariableEditor({ kind, typeKey, variable, doc, run, onGone, maxLevel }: {
  kind: string; typeKey: string | null; variable: TemplateVariable; doc: SagaTemplateDoc; run: Run; onGone: () => void
  /** An archetype's variable: the archetype's levels (it comes at one of them). */
  maxLevel?: number
}) {
  const base = { kind, ...(typeKey ? { type: typeKey } : {}), key: variable.key }
  const update = (changes: Record<string, unknown>) => run('variable.update', { ...base, changes })
  return (
    <div className="tool-panel">
      <div className="tool-head">
        <strong>{variable.name}</strong>
        <span className="muted small">{TYPE_LABELS[variable.type] ?? variable.type}{variable.many ? ' (several)' : ''}</span>
      </div>
      <label>Name<input key={variable.key + variable.name} defaultValue={variable.name}
        onBlur={(e) => e.target.value.trim() && e.target.value !== variable.name && void update({ name: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></label>
      {maxLevel !== undefined && (
        <label>Comes at level
          <select value={variable.level ?? 1} onChange={(e) => void update({ level: Number(e.target.value) })}>
            {Array.from({ length: maxLevel }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <span className="muted small">A character has it from this level of the archetype on.</span>
        </label>
      )}
      {maxLevel !== undefined && ['number', 'counter', 'text', 'boolean', 'choice'].includes(variable.type) && (
        <ByLevelEditor variable={variable} maxLevel={maxLevel} onSave={(by_level) => void update({ by_level })} />
      )}
      {kind === 'character' && variable.type === 'counter' && (
        <label className="check"><input type="checkbox" checked={Boolean(variable.defeat)} onChange={(e) => void update({ defeat: e.target.checked })} />
          At 0, the creature is defeated <span className="muted small">(a skull on its card, its turn skipped: Hit Points. With no counter marked, the first one counts)</span></label>
      )}
      {kind === 'group' ? (
        <p className="muted small">Groups are yours (the DM's): you see and edit their values, in Characters → Groups.</p>
      ) : (
        <>
          <div className="field"><span className="field-label">Who sees it</span>
            <RoleChips value={variable.view || []} kind={kind} onChange={(view) => void update({ view })} />
          </div>
          {variable.type !== 'calculated' && (
            <div className="field"><span className="field-label">Who edits it</span>
              <RoleChips value={variable.edit || []} kind={kind} onChange={(edit) => void update({ edit })} />
            </div>
          )}
        </>
      )}
      {variable.type === 'calculated' && <CalcEditor kind={kind} variable={variable} doc={doc} onSave={(calc) => void update({ calc })} />}
      {variable.type === 'choice' && (
        <label>Options <span className="muted small">(one per line)</span>
          <textarea key={(variable.options || []).join('|')} rows={4} defaultValue={(variable.options || []).join('\n')}
            onBlur={(e) => {
              const options = e.target.value.split('\n').map((o) => o.trim()).filter(Boolean)
              if (options.join('|') !== (variable.options || []).join('|')) void update({ options })
            }} />
        </label>
      )}
      <DefaultField variable={variable} onSave={(value) => void update({ default: value })} />
      <div className="button-row">
        <button className="small" onClick={() => void run('variable.move', { ...base, delta: -1 })}>↑ Up</button>
        <button className="small" onClick={() => void run('variable.move', { ...base, delta: 1 })}>↓ Down</button>
        <span className="spacer" />
        {locked(variable) ? <span className="muted small">Needed by the app</span> : (
          <button className="small ghost danger" onClick={() => {
            if (!window.confirm(`Delete "${variable.name}"? Values already saved stay hidden on the resources.`)) return
            void run('variable.delete', base).then((ok) => ok && onGone())
          }}>Delete</button>
        )}
      </div>
    </div>
  )
}

function AddVariable({ kind, typeKey, types, run, onAdded }: { kind: string; typeKey: string | null; types: string[]; run: Run; onAdded: (name: string) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState(types[0] ?? 'text')
  const add = () => {
    if (!name.trim()) return
    void run('variable.add', { kind, ...(typeKey ? { type: typeKey } : {}), variable: { name: name.trim(), type } }).then((ok) => {
      if (ok) { onAdded(name.trim()); setName('') }
    })
  }
  return (
    <div className="add-variable">
      <input placeholder="New variable" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="New variable name" />
      <select value={type} onChange={(e) => setType(e.target.value)} aria-label="New variable type">
        {types.map((t) => <option key={t} value={t}>{TYPE_LABELS[t] ?? t}</option>)}
      </select>
      <button className="small" disabled={!name.trim()} onClick={add}>＋ Add</button>
    </div>
  )
}

function VariableList({ variables, selected, onSelect, who = true }: { variables: TemplateVariable[]; selected: string | null; onSelect: (key: string) => void; who?: boolean }) {
  if (!variables.length) return <p className="muted small">None yet.</p>
  return (
    <div className="path-list">
      {variables.map((v) => (
        <button key={v.key} className={`path-row ${selected === v.key ? 'on' : ''}`} onClick={() => onSelect(v.key)}>
          <span className="muted small var-type">{TYPE_LABELS[v.type] ?? v.type}</span>
          <span>{v.name}</span>
          {who && <span className="muted small">{(v.view || []).includes('players') ? 'players see' : 'DM'}</span>}
        </button>
      ))}
    </div>
  )
}

/**
 * A kind's variables (plan 38): on top, whose variables (every resource of the kind, or one of its types); below, that
 * one list (with ＋ add, and for a type who sees the shared variables for it) and the variable being edited. Types
 * are added, named and deleted in the kind's Types / Categories sub-tab.
 */
function KindEditor({ kind, view, run }: { kind: string; view: SagaTemplateView; run: Run }) {
  const labels = KIND_LABELS[kind]
  const data = view.template.kinds[kind] || { attributes: [], types: {} }
  const shared = data.attributes || []
  const typeKeys = Object.keys(data.types || {})
  // Whose variables: null, every resource of the kind; else a type
  const [scope, setScope] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const type = scope ? data.types[scope] : null
  const list = scope ? type?.attributes || [] : shared
  const variable = list.find((v) => v.key === selected) ?? null
  const pick = (next: string | null) => {
    setScope(next)
    setSelected(null)
  }
  // Variables just added arrive with the next view: select them then
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...list].reverse().find((v) => v.name === pending.current)
    if (made) setSelected(made.key)
    pending.current = null
  })

  return (
    <div className="tpl-vars">
      <section className="tpl-col tpl-scope">
        <span className="field-label">Whose variables</span>
        <div className="chips" role="tablist" aria-label="Whose variables">
          <button type="button" role="tab" aria-selected={scope === null} className={`chip ${scope === null ? 'on' : ''}`} onClick={() => pick(null)}>
            Every {labels.one} <span className="muted">{shared.length}</span>
          </button>
          {typeKeys.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={scope === key} className={`chip ${scope === key ? 'on' : ''}`} onClick={() => pick(key)}>
              {data.types[key].name} <span className="muted">{(data.types[key].attributes || []).length}</span>
            </button>
          ))}
        </div>
        <span className="muted small">
          {scope === null ? `What every ${labels.one} has.` : `What ${type?.plural || type?.name} have besides what every ${labels.one} has.`}
          {' '}{labels.types} are added and named in <Link to={`?${kind === 'character' ? '' : `tab=${kind}&`}sub=types`}>Types</Link>.
        </span>
      </section>
      <div className="tpl-vars-body">
        <section className="tpl-col">
          <h3>{scope && type ? `${type.name}'s own variables` : `Every ${labels.one}`}</h3>
          <VariableList variables={list} selected={variable?.key ?? null} onSelect={setSelected} />
          <AddVariable kind={kind} typeKey={scope} types={view.new_types} run={run} onAdded={(name) => { pending.current = name }} />
          {scope && type && shared.some((v) => !v.required) && (
            <>
              <h3>Who sees the shared variables, for {type.plural || type.name}</h3>
              <div className="override-list">
                {shared.filter((v) => !v.required).map((v) => {
                  const override = type.overrides?.[v.key]?.view
                  return (
                    <div key={v.key} className="override-row">
                      <span>{v.name}</span>
                      <RoleChips value={override ?? v.view ?? []} kind={kind}
                        onChange={(next) => void run('override.set', { kind, type: scope, key: v.key, view: next })} />
                      {override && <button className="small ghost" title="Like every type" onClick={() => void run('override.set', { kind, type: scope, key: v.key, view: null })}>Reset</button>}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </section>
        <section className="tpl-col">
          {variable ? (
            <VariableEditor key={`${scope}-${variable.key}`} kind={kind} typeKey={scope} variable={variable} doc={view.template} run={run}
              onGone={() => setSelected(null)} />
          ) : <p className="muted">Pick a variable to edit it.</p>}
        </section>
      </div>
    </div>
  )
}

/** An archetype's variables can be these (no calculated or dates). */
const ARCHETYPE_TYPES = ['text', 'rich_text', 'number', 'boolean', 'choice', 'counter']

/** One level's value for a variable: a number (a counter: its max), words, yes/no, one of a choice's options. */
function LevelValueInput({ variable, value, onSave }: { variable: TemplateVariable; value: unknown; onSave: (v: unknown) => void }) {
  if (variable.type === 'boolean') return <label className="check small"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onSave(e.target.checked)} /> yes</label>
  if (variable.type === 'choice') {
    return (
      <select value={(value as string) ?? ''} onChange={(e) => onSave(e.target.value)} aria-label="Its value">
        {(variable.options || []).map((o) => <option key={o}>{o}</option>)}
      </select>
    )
  }
  const numeric = variable.type === 'number' || variable.type === 'counter'
  return (
    <input className="amount" type={numeric ? 'number' : 'text'} min={variable.type === 'counter' ? 0 : undefined} key={String(value)}
      defaultValue={value === null || value === undefined ? '' : String(value)} aria-label={variable.type === 'counter' ? 'Its max' : 'Its value'}
      onBlur={(e) => { const next = numeric ? Number(e.target.value) : e.target.value; if (next !== value) onSave(next) }} />
  )
}

/**
 * Changes by level (an archetype's variable): only the levels where it changes, each with its value from then on (a
 * counter: its max), and the whole progression in one line ("3: 4 · 7: 5 · 15: 6").
 */
function ByLevelEditor({ variable, maxLevel, onSave }: { variable: TemplateVariable; maxLevel: number; onSave: (changes: LevelChange[]) => void }) {
  const changes = variable.by_level || []
  const from = variable.level ?? 1
  const free = Array.from({ length: maxLevel - from }, (_, i) => from + 1 + i).filter((n) => !changes.some((c) => c.level === n))
  const set = (next: LevelChange[]) => onSave([...next].sort((a, b) => a.level - b.level))
  const start = variable.type === 'counter' ? (variable.default as { max?: number } | null)?.max ?? 0 : variable.default
  return (
    <div className="field by-level">
      <span className="field-label">Changes by level <span className="muted small">(only the levels where it changes{variable.type === 'counter' ? '; its max' : ''})</span></span>
      <div className="by-level-row muted small"><span className="by-level-at">Level {from}</span><span>{shortValue(start)} <span className="muted">(it comes; "Starts as" below)</span></span></div>
      {changes.map((c, i) => (
        <div key={c.level} className="by-level-row">
          <select className="by-level-at" value={c.level} aria-label="At level"
            onChange={(e) => set(changes.map((x, j) => (j === i ? { ...x, level: Number(e.target.value) } : x)))}>
            {[c.level, ...free].sort((a, b) => a - b).map((n) => <option key={n} value={n}>Level {n}</option>)}
          </select>
          <LevelValueInput variable={variable} value={c.value} onSave={(value) => set(changes.map((x, j) => (j === i ? { ...x, value } : x)))} />
          <button type="button" className="small ghost" aria-label={`No change at level ${c.level}`} onClick={() => set(changes.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {free.length > 0 ? (
        <button type="button" className="small" onClick={() => {
          const at = free[0]
          set([...changes, { level: at, value: valueAt({ ...variable, by_level: changes }, at - 1) ?? (variable.type === 'counter' ? 0 : variable.default ?? null) }])
        }}>＋ A change at a level</button>
      ) : <span className="muted small">{maxLevel <= from ? 'The archetype has no later levels.' : 'A change at every level.'}</span>}
      {changes.length > 0 && <span className="muted small by-level-line">By level: {describeByLevel(variable)}</span>}
    </div>
  )
}

/** An archetype's levels as a table, like a class table in a rulebook: a row per level, a column per variable; where
 *  a variable comes ("new") and where it changes stand out; click a column to edit it. */
function ProgressionTable({ archetype, onPick }: { archetype: TemplateArchetype; onPick: (key: string) => void }) {
  const variables = [...archetype.variables].sort((a, b) => (a.level ?? 1) - (b.level ?? 1))
  if (!variables.length) return <p className="muted">No variables yet: add them in Variables.</p>
  const levels = Array.from({ length: archetype.max_level }, (_, i) => i + 1)
  return (
    <div className="progression-wrap">
      <table className="progression">
        <thead>
          <tr>
            <th>Level</th>
            {variables.map((v) => (
              <th key={v.key}><button type="button" className="link-button" title="Edit it" onClick={() => onPick(v.key)}>{v.name}</button>
                {v.type === 'counter' && <span className="muted small"> max</span>}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {levels.map((n) => (
            <tr key={n}>
              <th>{n}</th>
              {variables.map((v) => {
                const comes = (v.level ?? 1) === n
                const changes = (v.by_level || []).some((c) => c.level === n)
                const value = valueAt(v, n)
                return (
                  <td key={v.key} className={comes ? 'comes' : changes ? 'changes' : value === undefined ? 'before' : 'same'}
                    title={comes ? 'It comes at this level' : changes ? 'It changes at this level' : undefined}>
                    {value === undefined ? '' : shortValue(value)}{comes && <span className="progression-tag">new</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small"><span className="progression-key comes">new</span> it comes · <span className="progression-key changes">bold</span> it changes · faded: the same as before</p>
    </div>
  )
}

type ArchetypeTab = 'settings' | 'rules' | 'variables' | 'progression'

/** An archetype in a window: Settings, its Variables by level (the variable editor beside them), its Progression. */
function ArchetypeWindow({ archetype, view, run, error, onGone }: {
  archetype: TemplateArchetype; view: SagaTemplateView; run: Run; error: string; onGone: () => void
}) {
  const doc = view.template
  const categories = doc.archetype_categories || []
  const [tab, setTab] = useState<ArchetypeTab>('settings')
  const [variableKey, setVariableKey] = useState<string | null>(null)
  const variable = archetype.variables.find((v) => v.key === variableKey) ?? null
  const used = view.archetype_usage?.[archetype.key] ?? 0
  // A variable just added arrives with the next view: select it then
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...archetype.variables].reverse().find((v) => v.name === pending.current)
    if (made) setVariableKey(made.key)
    pending.current = null
  })
  const levels = Array.from({ length: archetype.max_level }, (_, i) => i + 1)
  const update = (changes: Record<string, unknown>) => void run('archetype.update', { key: archetype.key, changes })
  return (
    <div className="archetype-window">
      {error && tab !== 'rules' && <div className="error">{error}</div>}
      <div className="tool-tabs" role="tablist" aria-label="The archetype">
        {([['settings', 'Settings'], ['rules', 'Rules'], ['variables', `Variables (${archetype.variables.length})`], ['progression', 'Progression']] as [ArchetypeTab, string][]).map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`tool-tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>
      {tab === 'settings' && (
        <section className="archetype-settings">
          <div className="grid-2">
            <label>Name<input key={`${archetype.key}-${archetype.name}`} defaultValue={archetype.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== archetype.name && update({ name: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></label>
            <label>Category
              <select value={archetype.category} onChange={(e) => update({ category: e.target.value })}>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <label>Description<textarea key={`${archetype.key}-${archetype.description}`} rows={3} defaultValue={archetype.description}
            placeholder="What it is in the story" onBlur={(e) => e.target.value !== archetype.description && update({ description: e.target.value })} /></label>
          <label>Levels
            <input key={`${archetype.key}-${archetype.max_level}`} type="number" min={1} max={30} defaultValue={archetype.max_level}
              onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n !== archetype.max_level) update({ max_level: n }) }} />
            <span className="muted small">1 for an archetype without levels (a race, a talent): it shows without a number ("Dwarf"; "Fighter 5").</span>
          </label>
          <div className="button-row">
            <span className="muted small">{used ? `${used} character${used > 1 ? 's have' : ' has'} it` : 'No character has it yet'}</span>
            <span className="spacer" />
            <button className="small ghost danger" disabled={used > 0} title={used ? 'Take it off its characters first' : undefined}
              onClick={() => window.confirm(`Delete the archetype "${archetype.name}"?`) && void run('archetype.delete', { key: archetype.key }).then((ok) => ok && onGone())}>
              Delete the archetype
            </button>
          </div>
        </section>
      )}
      {tab === 'rules' && <ArchetypeRulesEditor key={archetype.key} archetype={archetype} doc={doc} run={run} error={error} />}
      {tab === 'variables' && (
        <div className="archetype-variables">
          <section className="tpl-col">
            <p className="muted small">The variables it gives a character, by the level each comes at. One that changes at later levels
              (a fighter's superiority dice) is one variable: its changes by level are in its editor.</p>
            {!archetype.variables.length && <p className="muted small">None yet.</p>}
            {levels.filter((n) => archetype.variables.some((v) => (v.level ?? 1) === n)).map((n) => (
              <div key={n} className="archetype-level">
                <span className="field-label">Level {n}</span>
                <div className="path-list">
                  {archetype.variables.filter((v) => (v.level ?? 1) === n).map((v) => (
                    <button key={v.key} className={`path-row ${variableKey === v.key ? 'on' : ''}`} onClick={() => setVariableKey(v.key)}>
                      <span className="muted small var-type">{TYPE_LABELS[v.type] ?? v.type}</span>
                      <span>{v.name}</span>
                      <span className="muted small">{(v.by_level?.length ?? 0) > 0 ? `changes at ${v.by_level!.map((c) => c.level).join(', ')}` : ''}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <AddVariable kind="archetype" typeKey={archetype.key} types={ARCHETYPE_TYPES} run={run} onAdded={(name) => { pending.current = name }} />
          </section>
          <section className="tpl-col">
            {variable ? (
              <VariableEditor key={`${archetype.key}-${variable.key}`} kind="archetype" typeKey={archetype.key} variable={variable} doc={doc} run={run}
                maxLevel={archetype.max_level} onGone={() => setVariableKey(null)} />
            ) : <p className="muted">Pick a variable to edit it.</p>}
          </section>
        </div>
      )}
      {tab === 'progression' && <ProgressionTable archetype={archetype} onPick={(key) => { setVariableKey(key); setTab('variables') }} />}
    </div>
  )
}

/**
 * The Archetypes tab (plan 33): what a character is besides its type (a race, a class, a talent…), as cards filtered by
 * search and category; Categories… and ＋ New archetype; a card opens the archetype's window.
 */
function ArchetypesTab({ view, run, error }: { view: SagaTemplateView; run: Run; error: string }) {
  const doc = view.template
  const categories = doc.archetype_categories || []
  const archetypes = doc.archetypes || []
  const [open, setOpen] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [managing, setManaging] = useState(false)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newIn, setNewIn] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const archetype = archetypes.find((a) => a.key === open) ?? null
  // An archetype just added arrives with the next view: open it then
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...archetypes].reverse().find((a) => a.name === pending.current)
    if (made) setOpen(made.key)
    pending.current = null
  })
  const words = query.trim().toLowerCase()
  const shown = archetypes.filter((a) => (category === 'all' || a.category === category)
    && (!words || `${a.name} ${a.description} ${a.variables.map((v) => v.name).join(' ')}`.toLowerCase().includes(words)))
  const into = newIn || (category !== 'all' ? category : categories[0]?.key) || ''
  const add = () => {
    const name = newName.trim()
    if (!name || !into) return
    void run('archetype.add', { name, category: into }).then((ok) => { if (ok) { pending.current = name; setNewName(''); setAdding(false) } })
  }
  const nameOf = (key: string) => categories.find((c) => c.key === key)?.name ?? key
  return (
    <div className="actions-page">
      <p className="muted small">What a character is besides its type: a race, a class, a talent… Each adds variables to the characters that
        have it, level by level ("Fighter 5" has the Fighter's level 1 to 5 variables), and a variable can change at later levels.
        Characters get them in their editor (Archetypes); display templates show them by category.</p>
      <div className="actions-filters">
        <input type="search" placeholder="Search archetypes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search archetypes" />
        <div className="chips">
          <button type="button" className={`chip ${category === 'all' ? 'on' : ''}`} onClick={() => setCategory('all')}>All <span className="muted small">{archetypes.length}</span></button>
          {categories.map((c) => (
            <button key={c.key} type="button" className={`chip ${category === c.key ? 'on' : ''}`} onClick={() => setCategory(c.key)}>
              {c.name} <span className="muted small">{archetypes.filter((a) => a.category === c.key).length}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button onClick={() => setManaging(true)}>Categories…</button>
        <button className="primary" disabled={!categories.length} title={categories.length ? undefined : 'Add a category first (Categories…)'}
          onClick={() => setAdding(true)}>＋ New archetype</button>
      </div>
      {!categories.length ? <p className="muted">Start with the categories (Race, Class, Talent…): <button className="link-button" onClick={() => setManaging(true)}>Categories…</button></p>
        : !archetypes.length ? <p className="muted">No archetypes yet: ＋ New archetype makes one.</p>
          : !shown.length ? <p className="muted">No archetype matches.</p> : (
            <div className="action-cards">
              {shown.map((a) => {
                const changing = a.variables.filter((v) => (v.by_level?.length ?? 0) > 0).length
                const used = view.archetype_usage?.[a.key] ?? 0
                return (
                  <button key={a.key} type="button" className="action-card" onClick={() => setOpen(a.key)}>
                    <span className="action-card-head"><strong>{a.name}</strong><span className="chip small">{nameOf(a.category)}</span></span>
                    {a.description && <span className="muted small action-card-text">{a.description}</span>}
                    <span className="action-card-lines small">
                      {a.variables.slice(0, 3).map((v) => <span key={v.key}>{v.name}{(v.level ?? 1) > 1 ? ` · from level ${v.level}` : ''}</span>)}
                      {a.variables.length > 3 && <span className="muted">and {a.variables.length - 3} more</span>}
                      {!a.variables.length && <span className="muted">No variables yet</span>}
                    </span>
                    <span className="muted small">
                      {a.max_level > 1 ? `${a.max_level} levels` : 'No levels'}{changing ? ` · ${changing} changing by level` : ''} · {used ? `${used} character${used > 1 ? 's' : ''}` : 'no character'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
      <Modal open={managing} title="Archetype categories" onClose={() => setManaging(false)}>
        <div className="form">
          <p className="muted small">The kinds of archetype (Race, Class, Talent…): each archetype is in one, display templates can show one category's.</p>
          {error && managing && <div className="error">{error}</div>}
          {categories.map((c) => (
            <div key={c.key} className="category-row">
              <input key={`${c.key}-${c.name}`} defaultValue={c.name} aria-label={`${c.name}: name`}
                onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void run('archetype_category.update', { key: c.key, changes: { name: e.target.value } })}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
              <span className="muted small">{archetypes.filter((a) => a.category === c.key).length} archetypes</span>
              <input type="color" value={c.color ?? '#888888'} aria-label={`${c.name}: colour`} title="Its colour: an action effect may take it (EFX → Action effects)"
                onChange={(e) => void run('archetype_category.update', { key: c.key, changes: { color: e.target.value } })} />
              <label className="check small" title="Its archetypes aren't listed on cards and sheets (skills, score increases: what shows in the numbers)">
                <input type="checkbox" checked={!!c.hidden} onChange={(e) => void run('archetype_category.update', { key: c.key, changes: { hidden: e.target.checked } })} /> Off the sheet</label>
              <button className="small ghost" aria-label={`Delete ${c.name}`} disabled={archetypes.some((a) => a.category === c.key)}
                title={archetypes.some((a) => a.category === c.key) ? 'Move or delete its archetypes first' : undefined}
                onClick={() => void run('archetype_category.delete', { key: c.key })}>✕</button>
            </div>
          ))}
          <div className="add-variable">
            <input placeholder="New category (Race, Class, Talent…)" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="New category"
              onKeyDown={(e) => e.key === 'Enter' && newCategory.trim() && void run('archetype_category.add', { name: newCategory.trim() }).then((ok) => ok && setNewCategory(''))} />
            <button className="small" disabled={!newCategory.trim()} onClick={() => void run('archetype_category.add', { name: newCategory.trim() }).then((ok) => ok && setNewCategory(''))}>＋ Add</button>
          </div>
        </div>
      </Modal>
      <Modal open={adding} title="New archetype" onClose={() => setAdding(false)}>
        <div className="form">
          <label>Name<input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /></label>
          <div className="field"><span className="field-label">Category</span>
            <div className="chips">
              {categories.map((c) => <button key={c.key} type="button" className={`chip ${into === c.key ? 'on' : ''}`} onClick={() => setNewIn(c.key)}>{c.name}</button>)}
            </div>
          </div>
          {error && adding && <div className="error">{error}</div>}
          <div className="button-row"><span className="spacer" /><button className="primary" disabled={!newName.trim()} onClick={add}>Make it</button></div>
        </div>
      </Modal>
      <Modal open={Boolean(archetype)} wide title={archetype ? `${archetype.name} · ${nameOf(archetype.category)}` : ''} onClose={() => setOpen(null)}>
        {archetype && <ArchetypeWindow key={archetype.key} archetype={archetype} view={view} run={run} error={error} onGone={() => setOpen(null)} />}
      </Modal>
    </div>
  )
}

/** The Groups tab: the variables every group of characters has (a party's shared gold...). Groups have no types. */
function GroupVariables({ view, run }: { view: SagaTemplateView; run: Run }) {
  const variables = view.template.group_attributes || []
  const [selected, setSelected] = useState<string | null>(null)
  const variable = variables.find((v) => v.key === selected) ?? null
  // A variable just added arrives with the next view: select it then
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    const made = [...variables].reverse().find((v) => v.name === pending.current)
    if (made) setSelected(made.key)
    pending.current = null
  })
  return (
    <div className="tpl-kind">
      <section className="tpl-col">
        <h3>Every group</h3>
        <p className="muted small">Variables every group of characters has (Characters → Groups): what a party or an encounter
          holds together, like the party's gold. Each group's values are set in its editor.</p>
        <VariableList variables={variables} selected={selected} onSelect={setSelected} who={false} />
        <AddVariable kind="group" typeKey={null} types={view.new_types} run={run} onAdded={(name) => { pending.current = name }} />
      </section>
      <section className="tpl-col">
        {variable ? (
          <VariableEditor key={variable.key} kind="group" typeKey={null} variable={variable} doc={view.template} run={run} onGone={() => setSelected(null)} />
        ) : <p className="muted">Pick a variable to edit it.</p>}
      </section>
    </div>
  )
}

/** No dice rolls in the template: the usual polyhedral set (as the server reads it). */
const DEFAULT_ROLLS: RollType[] = DIE_SIDES.map((sides) => ({ id: `d${sides}`, name: `d${sides}`, dice: [{ count: 1, sides }], read: 'sum', x: 0, modifier: 0 }))

function StartingContent({ view, run }: { view: SagaTemplateView; run: Run }) {
  const starting = view.template.starting || {}
  const tabs = starting.actors_tabs || []
  // Turns follow a number (typed in the order tray): any characters have, shared or a type's (plan 38)
  const characterKind = view.template.kinds.character
  const numbers = [...(characterKind?.attributes || []), ...Object.values(characterKind?.types || {}).flatMap((t) => t.attributes || [])]
    .filter((v, i, all) => v.type === 'number' && all.findIndex((w) => w.key === v.key) === i)
  const setTabs = (next: StartingTab[]) => run('starting.set', { changes: { actors_tabs: next } })
  const count = (n: number | undefined, one: string, many: string) => `${n ?? 0} ${n === 1 ? one : many}`
  return (
    <div className="tpl-starting">
      <section className="tpl-col">
        <h3>Actors Scene tabs</h3>
        <p className="muted small">The tabs a new Actors Scene starts with: their names and layouts (the layouts' settings are the Scene's).</p>
        {tabs.map((t, i) => (
          <div key={i} className="starting-row">
            <input defaultValue={t.name} key={`${i}-${t.name}`} aria-label="Tab name"
              onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && void setTabs(tabs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <select value={t.layout} aria-label="Layout" onChange={(e) => void setTabs(tabs.map((x, j) => (j === i ? { ...x, layout: e.target.value } : x)))}>
              {LAYOUTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={t.turns} onChange={(e) => void setTabs(tabs.map((x, j) => (j === i ? { ...x, turns: e.target.checked } : x)))} /> Turns</label>
            <button className="small ghost" aria-label="Remove tab" disabled={tabs.length < 2} onClick={() => void setTabs(tabs.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button className="small" disabled={tabs.length >= 12} onClick={() => void setTabs([...tabs, { name: `Tab ${tabs.length + 1}`, layout: 'grid', turns: false }])}>＋ Tab</button>
        <label>Turns follow
          <select value={starting.turn_order ?? ''} onChange={(e) => void run('starting.set', { changes: { turn_order: e.target.value || null } })}>
            <option value="">The DM's order</option>
            {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
          </select>
        </label>
      </section>
      <section className="tpl-col">
        <h3>Dice rolls</h3>
        <p className="muted small">The roll types a new Dice roller starts with (each Dice roller can change its own).</p>
        <RollTypesEditor value={starting.dice_rolls ?? DEFAULT_ROLLS} onSave={(dice_rolls) => run('starting.set', { changes: { dice_rolls } })} />
      </section>
      <section className="tpl-col">
        <h3>Goes with an export</h3>
        <p className="muted small">What this Saga set up goes with an export, so a Saga made from the file starts the same:</p>
        <ul className="tpl-links">
          <li><Link to="../stages">{count(view.stages, 'Stage', 'Stages')}</Link> <span className="muted small">(their Sets: place, toolbars, who sees them, settings)</span></li>
          <li><Link to="../efx/environments">{count(view.environments, 'EFX environment', 'EFX environments')}</Link></li>
          <li><Link to="../characters/groups">{count(view.groups, 'character group', 'character groups')}</Link> <span className="muted small">(without their characters)</span></li>
          <li><Link to="?sub=displays">{count(view.display_templates, 'display template', 'display templates')}</Link> <span className="muted small">(how characters and items look)</span></li>
          <li><Link to="../efx/fog">{count(view.fog_presets, 'fog preset', 'fog presets')}</Link></li>
        </ul>
        <p className="muted small">Never its content: characters, items, documents, locations, relationships, events, pictures, nor what was put on
          its Sets (cards, Desktop pieces, map tokens, rolls). Its actions (rests and other rules) are in the Actions tab, and go too.</p>
      </section>
    </div>
  )
}

/** What an import added, in words: "Added 2 Stages, 1 EFX environment." */
export function addedNote(added: Record<string, number>): string {
  const words: [string, string, string][] = [['stages', 'Stage', 'Stages'], ['environments', 'EFX environment', 'EFX environments'],
    ['groups', 'character group', 'character groups'], ['display_templates', 'display template', 'display templates'], ['fog_presets', 'fog preset', 'fog presets'], ['pictures', 'picture', 'pictures']]
  const parts = words.filter(([key]) => (added[key] ?? 0) > 0).map(([key, one, many]) => `${added[key]} ${added[key] === 1 ? one : many}`)
  return parts.length ? `Added ${parts.join(', ')}.` : 'Nothing new to add: this Saga had all of it.'
}

export default function SagaTemplatePage() {
  const { sagaId, refreshSaga } = useSaga()
  const [view, setView] = useState<SagaTemplateView | null>(null)
  // The tab is in the address (?tab=, and Characters' and Items' sub-tab: &sub=variables | displays | categories),
  // so a link can open one. Before plan 38 display templates were a tab of their own: ?tab=displays[&kind=item]
  const [params, setParams] = useSearchParams()
  const legacy = params.get('tab') === 'displays'
  const kind = legacy ? (params.get('kind') === 'item' ? 'item' : 'character') : params.get('tab') || 'character'
  const subs = SUBS[kind] ?? []
  // (item types were "categories": an older link still opens them)
  // (item types and character categories, merged into types in plan 40: an older link still opens them)
  const asked = (kind === 'item' || kind === 'character') && params.get('sub') === 'categories' ? 'types' : params.get('sub')
  const sub = legacy ? 'displays' : subs.some(([k]) => k === asked) ? asked! : 'variables'
  const setKind = (next: string) => setParams(next === 'character' ? {} : { tab: next })
  const setSub = (next: string) => setParams({ ...(kind === 'character' ? {} : { tab: kind }), ...(next === 'variables' ? {} : { sub: next }) })
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => { api.sagaTemplate(sagaId).then(setView).catch((e: Error) => setError(e.message)) }, [sagaId])

  const run: Run = async (name, args) => {
    setError('')
    try {
      setView(await api.templateCommand(sagaId, name, args))
      void refreshSaga() // forms and sheets read the new variables
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }

  // A picked file opens the import window: what each of its parts does is chosen there
  const [importing, setImporting] = useState<TemplateSource | null>(null)
  // Plan 104: the built-in templates, to import from one
  const [builtins, setBuiltins] = useState<{ key: string; name: string; version: string }[]>([])
  useEffect(() => { api.builtinTemplates(sagaId).then(setBuiltins).catch(() => setBuiltins([])) }, [sagaId])
  const [exporting, setExporting] = useState(false)
  const pickFile = async (picked: File | undefined) => {
    if (!picked) return
    setError('')
    setNote('')
    try {
      setImporting({ file: JSON.parse(await picked.text()) })
    } catch {
      setError('That file is not JSON.')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  if (!view) return <div className="page-message">{error || 'Loading the template…'}</div>
  const doc = view.template
  return (
    <div className="page page-full tpl-page">
      <header className="location-header"><h1>Saga template</h1></header>
      <header className="tpl-header">
        <div className="tpl-title">
          <input className="tpl-name" key={doc.name} defaultValue={doc.name} aria-label="Template name"
            onBlur={(e) => e.target.value.trim() && e.target.value !== doc.name && void run('info.set', { changes: { name: e.target.value } })} />
          <input className="tpl-description" key={doc.description} defaultValue={doc.description ?? ''} placeholder="What it's for (system, style)" aria-label="Description"
            onBlur={(e) => e.target.value !== (doc.description ?? '') && void run('info.set', { changes: { description: e.target.value } })} />
          <span className="muted small">This Saga's own template: changes apply to this Saga at once, and to no other.</span>
        </div>
        <div className="button-row">
          <button onClick={() => setExporting(true)}>⇩ Export…</button>
          <button onClick={() => file.current?.click()}>⇧ Import…</button>
          {builtins.length > 0 && (
            <select className="tpl-builtin" value="" aria-label="Import from a built-in template" title="Take parts of a built-in template into this Saga's"
              onChange={(e) => { if (e.target.value) { setError(''); setNote(''); setImporting({ builtin: e.target.value }) } }}>
              <option value="">⇧ Import a built-in…</option>
              {builtins.map((b) => <option key={b.key} value={b.key}>{b.name} {b.version}</option>)}
            </select>
          )}
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void pickFile(e.target.files?.[0])} />
        </div>
      </header>
      {importing !== null && (
        <ImportWindow sagaId={sagaId} source={importing} onClose={() => setImporting(null)}
          onDone={(result, replaced) => {
            setImporting(null); setView(result); void refreshSaga()
            setNote(`Imported. ${replaced.length ? `Replaced: ${replaced.join(', ')}. ` : ''}${replaced.length && !Object.values(result.added).some((n) => n > 0) ? '' : addedNote(result.added)}${skippedNote(result.skipped_pictures)}${result.modules_on?.length ? ` Modules turned on (this Saga's characters use them): ${result.modules_on.join(', ')}.` : ''}`)
          }} />
      )}
      {exporting && <ExportWindow sagaId={sagaId} pictures={view?.pictures} onClose={() => setExporting(false)} />}
      {error && kind !== 'creation' && kind !== 'guidance' && <div className="error" onClick={() => setError('')}>{error}</div>}
      {note && <div className="notice" onClick={() => setNote('')}>{note}</div>}
      <div className="tool-tabs section-tabs tpl-parts" role="tablist">
        {TAB_GROUPS.map(([part, tabs]) => (
          <span key={part} className="tpl-part-group">
            <span className="tpl-part-name" title={PART_HINTS[part]}>{part}</span>
            {tabs.filter((k) => (k === 'modules' ? Boolean(doc.modules?.length) : !(k in KIND_LABELS) || view.kinds.includes(k))).map((k) => (
              <button key={k} role="tab" aria-selected={kind === k} className={`tool-tab ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{KIND_LABELS[k]?.title ?? TAB_NAMES[k] ?? k}</button>
            ))}
          </span>
        ))}
      </div>
      {subs.length > 0 && (
        <div className="tool-tabs tpl-subtabs" role="tablist" aria-label={`${KIND_LABELS[kind]?.title ?? kind}: what to edit`}>
          {subs.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={sub === key} className={`tool-tab ${sub === key ? 'on' : ''}`} onClick={() => setSub(key)}>{label}</button>
          ))}
        </div>
      )}
      {(kind === 'character' || kind === 'item') && sub === 'displays' ? <TemplatesPage kind={kind} />
        : kind === 'character' && sub === 'families'
          ? <CategoriesEditor doc={doc} run={run} rollTypes={doc.starting?.dice_rolls ?? DEFAULT_ROLLS} Roles={RoleChips} />
        : sub === 'types' ? <TypesEditor kind={kind} words={KIND_LABELS[kind]} view={view} run={run} />
        : kind === 'location' && (sub === 'world_map' || sub === 'local_map')
          ? <MovementRulesEditor key={sub} map={sub === 'world_map' ? 'world' : 'local'} rules={view.movement?.[sub === 'world_map' ? 'world' : 'local']}
              onSave={(map, rules) => run('movement.set', { map, rules })} />
        : kind === 'location' && sub === 'new_maps' ? <NewMapsEditor looks={view.maps} onSave={(changes) => void run('maps.set', { changes })} />
        : kind === 'modules' ? <ModulesTab modules={doc.modules ?? []} run={run} />
        : kind === 'creation' ? <CreationTab doc={doc} run={run} error={error} />
        : kind === 'guidance' ? <GuidanceTab doc={doc} run={run} error={error} />
        : kind === 'starting' ? <StartingContent view={view} run={run} />
        : kind === 'actions' ? <ActionsTab view={view} run={run} error={error} />
        : kind === 'conditions' ? <ConditionsTab view={view} run={run} error={error} />
        : kind === 'archetypes' ? <ArchetypesTab view={view} run={run} error={error} />
        : kind === 'group' ? <GroupVariables view={view} run={run} />
          : <KindEditor key={kind} kind={view.kinds.includes(kind) ? kind : 'character'} view={view} run={run} />}
    </div>
  )
}
