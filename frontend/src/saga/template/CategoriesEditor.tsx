/** Template › Characters › Categories (plan 112): the lists of members (Skills: Perception on Wisdom...) and the
 *  variable categories on them: one variable per member (`skill.perception`), a calculated category's formula written
 *  once, and the named rolls whoever rolls picks from. Edited in place: a text saves when left, a pick at once; the
 *  server checks the whole (and gives new things their keys). */
import { useState, type ComponentType } from 'react'
import type { NamedRoll, SagaTemplateDoc, VariableCategory, VariableList } from '../../api/types'
import type { RollType } from '../../stage/sets/dice/types'
import { docVariables } from './RulesEditors'

type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>
type Roles = ComponentType<{ value: string[]; kind: string; onChange: (v: string[]) => void }>
/** A list, a member, a category or a named roll being added: the server gives it its key. */
type New<T> = Omit<T, 'key'> & { key?: string }

/** Pure: a category's variable for a member, as its sheet names it ("{member} save" -> "Wisdom save"). */
export const variableName = (label: string, member: string) => label.replace('{member}', member)

/** Pure: a calculated category's formula for one member: `base` and its list's other categories written out (the
 *  server's own reading: domain/variable_categories.formula_for). */
export function formulaFor(formula: string, member: { key: string; base: string | null }, siblings: string[]): string {
  // (whole runs of letters, digits, _ and dots: a name already written with its member stays as it is)
  return formula.replace(/[\w.]+/g, (word) => (
    word === 'base' ? member.base ?? 'base' : siblings.includes(word) ? `${word}.${member.key}` : word))
}

/** A text saved when it's left (or on Enter), if it changed. */
function Text({ value, onSave, label, placeholder, className }: { value: string; onSave: (next: string) => void; label: string; placeholder?: string; className?: string }) {
  return (
    <input key={value} defaultValue={value} aria-label={label} placeholder={placeholder} className={className}
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  )
}

/** Something new, by its name: typed, then Enter or the button. */
function Add({ label, onAdd }: { label: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState('')
  const add = () => { if (name.trim()) { onAdd(name.trim()); setName('') } }
  return (
    <span className="cat-add">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label} maxLength={60}
        onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button type="button" className="small" disabled={!name.trim()} onClick={add}>＋ Add</button>
    </span>
  )
}

export default function CategoriesEditor({ doc, run, rollTypes, Roles }: { doc: SagaTemplateDoc; run: Run; rollTypes: RollType[]; Roles: Roles }) {
  const lists: New<VariableList>[] = doc.kinds.character?.lists ?? []
  // (a template file may leave out what has a usual value: filled here as the server reads it)
  const categories: New<VariableCategory>[] = (doc.kinds.character?.categories ?? []).map((c) => ({
    ...c, type: c.type ?? 'number', label: c.label || `{member} (${c.name})`, view: c.view ?? ['admins'], edit: c.edit ?? ['admins'],
    rolls: (c.rolls ?? []).map((r) => ({ ...r, add: r.add ?? true })) }))
  const numbers = docVariables(doc, 'character').filter((v) => v.type === 'number' || v.type === 'counter')
  const saveLists = (next: New<VariableList>[]) => void run('categories.set', { changes: { lists: next } })
  const saveCategories = (next: New<VariableCategory>[]) => void run('categories.set', { changes: { categories: next } })
  const setList = (i: number, change: Partial<VariableList>) => saveLists(lists.map((l, j) => (j === i ? { ...l, ...change } : l)))
  const setCategory = (i: number, change: Partial<VariableCategory>) => saveCategories(categories.map((c, j) => (j === i ? { ...c, ...change } : c)))
  const used = (key?: string) => categories.filter((c) => c.list === key).length

  return (
    <div className="cat-editor">
      <section className="tool-panel">
        <div className="tool-head"><strong>Lists of members</strong></div>
        <p className="muted small">What a category has one variable of, written once: the skills, the abilities. A member's base is the
          variable its category's formula reads as <code>base</code> (Perception: Wisdom).</p>
        {lists.map((list, i) => (
          <div key={list.key ?? i} className="cat-card">
            <div className="cat-row">
              <Text value={list.name} label="List name" onSave={(name) => name && setList(i, { name })} className="cat-name" />
              <span className="muted small">{list.members.length} members</span>
              <span className="spacer" />
              <button type="button" className="small ghost danger" disabled={used(list.key) > 0}
                title={used(list.key) ? 'A category is on this list' : 'Delete this list'}
                onClick={() => window.confirm(`Delete the list "${list.name}"?`) && saveLists(lists.filter((_, j) => j !== i))}>Delete</button>
            </div>
            <div className="cat-members">
              {list.members.map((m, n) => {
                const setMember = (change: Partial<VariableList['members'][number]>) =>
                  setList(i, { members: list.members.map((x, k) => (k === n ? { ...x, ...change } : x)) as VariableList['members'] })
                return (
                  <span key={m.key ?? n} className="cat-member">
                    <Text value={m.name} label="Member name" onSave={(name) => name && setMember({ name })} />
                    <select value={m.base ?? ''} aria-label={`${m.name}: base`} onChange={(e) => setMember({ base: e.target.value || null })}>
                      <option value="">No base</option>
                      {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
                    </select>
                    <button type="button" className="small ghost" aria-label={`Remove ${m.name}`}
                      onClick={() => setList(i, { members: list.members.filter((_, k) => k !== n) as VariableList['members'] })}>✕</button>
                  </span>
                )
              })}
              <Add label="New member…" onAdd={(name) => setList(i, { members: [...list.members, { name, base: null }] as VariableList['members'] })} />
            </div>
          </div>
        ))}
        <Add label="New list (Skills…)" onAdd={(name) => saveLists([...lists, { name, members: [] }])} />
      </section>

      <section className="tool-panel">
        <div className="tool-head"><strong>Categories</strong></div>
        <p className="muted small">A category gives every member of its list a variable, keyed <code>category.member</code>: used like any
          other variable in sheets, formulas, bonuses and roll requests.</p>
        {categories.map((c, i) => {
          const list = lists.find((l) => l.key === c.list)
          const first = list?.members[0]
          const siblings = categories.filter((x) => x.list === c.list && x.key).map((x) => x.key!)
          const setRolls = (rolls: New<NamedRoll>[]) => setCategory(i, { rolls: rolls as NamedRoll[] })
          return (
            <div key={c.key ?? i} className="cat-card">
              <div className="cat-row">
                <Text value={c.name} label="Category name" onSave={(name) => name && setCategory(i, { name })} className="cat-name" />
                <code className="muted small">{c.key}.{first?.key ?? 'member'}</code>
                <span className="spacer" />
                <button type="button" className="small ghost danger"
                  onClick={() => window.confirm(`Delete the category "${c.name}"? Its variables go from every sheet.`) && saveCategories(categories.filter((_, j) => j !== i))}>Delete</button>
              </div>
              <div className="cat-row">
                <label className="inline">On
                  <select value={c.list} onChange={(e) => setCategory(i, { list: e.target.value })}>
                    {lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
                  </select>
                </label>
                <label className="inline">Each is
                  <select value={c.type} onChange={(e) => setCategory(i, e.target.value === 'calculated'
                    ? { type: 'calculated', formula: c.formula || '0' } : { type: 'number', default: c.default ?? 0 })}>
                    <option value="number">a number</option>
                    <option value="calculated">calculated</option>
                  </select>
                </label>
                <label className="inline" title="What each variable is called: {member} is the member's name">Called
                  <Text value={c.label} label="Variables' name" placeholder="{member} save" onSave={(label) => setCategory(i, { label })} />
                </label>
                {c.type === 'number' && (
                  <label className="inline">Starts at
                    <input key={c.default ?? 0} type="number" defaultValue={c.default ?? 0} aria-label="Starts at" className="cat-number"
                      onBlur={(e) => Number(e.target.value) !== (c.default ?? 0) && setCategory(i, { default: Number(e.target.value) })} />
                  </label>
                )}
              </div>
              {c.type === 'calculated' && (
                <label>Formula, written once for every member
                  <Text value={c.formula ?? ''} label="Formula" placeholder="floor((base - 10) / 2) + skill * 2" onSave={(formula) => formula && setCategory(i, { formula })} />
                  <span className="muted small"><code>base</code>: the member's base variable.
                    {siblings.filter((k) => k !== c.key).map((k) => <span key={k}> <code>{k}</code>: its {categories.find((x) => x.key === k)?.name}.</span>)}
                    {first && c.formula && <> {variableName(c.label, first.name)}: <code>{formulaFor(c.formula, first as { key: string; base: string | null }, siblings)}</code></>}
                  </span>
                </label>
              )}
              <div className="cat-row">
                <div className="field"><span className="field-label">Who sees them</span>
                  <Roles value={c.view} kind="character" onChange={(view) => setCategory(i, { view })} /></div>
                {c.type === 'number' && (
                  <div className="field"><span className="field-label">Who edits them</span>
                    <Roles value={c.edit} kind="character" onChange={(edit) => setCategory(i, { edit })} /></div>
                )}
              </div>
              <div className="field"><span className="field-label">Named rolls <span className="muted small">(whoever rolls picks one; each is one of the dice roller's rolls)</span></span>
                <div className="cat-rolls">
                  {(c.rolls as New<NamedRoll>[]).map((r, n) => {
                    const setRoll = (change: Partial<NamedRoll>) => setRolls(c.rolls.map((x, k) => (k === n ? { ...x, ...change } : x)))
                    return (
                      <span key={r.key ?? n} className="cat-member">
                        <Text value={r.name} label="Roll name" onSave={(name) => name && setRoll({ name })} />
                        <select value={r.roll} aria-label={`${r.name}: roll`} onChange={(e) => setRoll({ roll: e.target.value })}>
                          {!rollTypes.some((t) => t.id === r.roll) && <option value={r.roll}>{r.roll} (not a starting roll)</option>}
                          {rollTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                        <label className="check" title="The variable's value is added to the dice"><input type="checkbox" checked={r.add}
                          onChange={(e) => setRoll({ add: e.target.checked })} /> + value</label>
                        <button type="button" className="small ghost" aria-label={`Remove ${r.name}`} onClick={() => setRolls(c.rolls.filter((_, k) => k !== n))}>✕</button>
                      </span>
                    )
                  })}
                  {rollTypes.length > 0 && <Add label="New roll (Advantage…)" onAdd={(name) => setRolls([...c.rolls, { name, roll: rollTypes[0].id, add: true }])} />}
                </div>
              </div>
            </div>
          )
        })}
        {lists.some((l) => l.key)
          ? <Add label="New category (Skill…)" onAdd={(name) => saveCategories([...categories, { name, list: lists.find((l) => l.key)!.key!, type: 'number', label: `{member} (${name})`, default: 0, view: ['admins', 'players'], edit: ['admins'], rolls: [] }])} />
          : <p className="muted small">Add a list of members first.</p>}
      </section>
    </div>
  )
}
