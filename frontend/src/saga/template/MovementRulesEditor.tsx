/**
 * The Saga template's movement rules (plan 62): Locations → World map, Local map. How map Sets' planned moves count:
 * diagonals and corners, difficult terrain, sizes (tiles, height, the elevation each ignores), other creatures (allies
 * and enemies), squeezing, height, and the movement modes (allowed, their own speed's variable, their cost without it,
 * terrain). Each change is saved at once (`movement.set`). See domain/movement.py.
 */
import { useState } from 'react'
import type { Diagonals, MapKind, ModeRule, MovementRules, PassageRule, SizeCategory, TacticalStyle, VerticalDistance } from '../../api/types'
import Segmented from '../../components/Segmented'
import { DEFAULT_RULES, MODE_NAMES } from '../../maps/movement'
import { useSaga } from '../SagaContext'

type Save = (changes: Partial<MovementRules> | Record<string, unknown>) => void

/** A number field saved when it's left (or Enter). */
function NumberField({ label, value, min, max, step = 1, onSave, unit }: {
  label: string; value: number; min: number; max: number; step?: number; onSave: (v: number) => void; unit?: string
}) {
  return (
    <label className="inline move-rule-number">
      {label}
      <input type="number" min={min} max={max} step={step} defaultValue={value} key={`${label}-${value}`} aria-label={label}
        onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && v !== value) onSave(v) }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      {unit && <span className="muted small">{unit}</span>}
    </label>
  )
}

/** The character variables a speed (numbers) or the size (texts, choices) may be. */
function useCharacterVariables() {
  const { ruleset } = useSaga()
  const seen = new Map<string, { key: string; name: string; type: string }>()
  for (const t of Object.values(ruleset.kinds.character?.types ?? {})) for (const a of t.attributes) if (!seen.has(a.key)) seen.set(a.key, a)
  for (const a of ruleset.archetypes ?? []) for (const v of a.variables ?? []) if (!seen.has(v.key)) seen.set(v.key, v)
  const all = [...seen.values()]
  return { numbers: all.filter((a) => a.type === 'number' || a.type === 'calculated'), texts: all.filter((a) => a.type === 'text' || a.type === 'choice') }
}

function Sizes({ rules, save }: { rules: MovementRules; save: Save }) {
  const sizes = rules.sizes
  const set = (i: number, changes: Partial<SizeCategory>) => save({ sizes: sizes.map((s, j) => (j === i ? { ...s, ...changes } : s)) })
  const move = (i: number, by: number) => {
    const next = [...sizes]
    const [s] = next.splice(i, 1)
    next.splice(Math.max(0, Math.min(next.length, i + by)), 0, s)
    save({ sizes: next })
  }
  return (
    <table className="move-sizes">
      <thead><tr><th>Default</th><th>Size</th><th>Tiles</th><th>Height</th><th title="So much of each climb or drop doesn't count in distances">Ignored elevation</th>
        <th title="How far it walks up or down in one step (more: it climbs or flies)">Walks up or down</th><th /></tr></thead>
      <tbody>
        {sizes.map((s, i) => (
          <tr key={s.key}>
            <td><input type="radio" name="default-size" checked={rules.default_size === s.key} aria-label={`${s.name}: the default size`}
              onChange={() => save({ default_size: s.key })} /></td>
            <td><input defaultValue={s.name} key={s.name} aria-label="Size name"
              onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && set(i, { name: e.target.value.trim() })} /></td>
            <td><input type="number" min={1} max={10} defaultValue={s.tiles} key={`t${s.tiles}`} aria-label={`${s.name}: tiles`}
              onBlur={(e) => Number(e.target.value) !== s.tiles && set(i, { tiles: Number(e.target.value) })} /></td>
            <td><input type="number" min={0.5} step={0.5} defaultValue={s.height} key={`h${s.height}`} aria-label={`${s.name}: height`}
              onBlur={(e) => Number(e.target.value) !== s.height && set(i, { height: Number(e.target.value) })} /></td>
            <td><input type="number" min={0} step={0.5} defaultValue={s.ignore} key={`i${s.ignore}`} aria-label={`${s.name}: ignored elevation`}
              onBlur={(e) => Number(e.target.value) !== s.ignore && set(i, { ignore: Number(e.target.value) })} /></td>
            <td><input type="number" min={0} step={0.5} defaultValue={s.walk ?? 5} key={`w${s.walk}`} aria-label={`${s.name}: walks up or down`}
              onBlur={(e) => Number(e.target.value) !== s.walk && set(i, { walk: Number(e.target.value) })} /></td>
            <td className="move-size-tools">
              <button type="button" className="small ghost" aria-label={`${s.name}: smaller`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="small ghost" aria-label={`${s.name}: larger`} disabled={i === sizes.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="small ghost danger" aria-label={`Remove ${s.name}`} disabled={sizes.length <= 1}
                onClick={() => save({ sizes: sizes.filter((_, j) => j !== i) })}>✕</button>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><td colSpan={7}>
        <button type="button" className="small" disabled={sizes.length >= 12}
          onClick={() => save({ sizes: [...sizes, { key: '', name: `Size ${sizes.length + 1}`, tiles: 1, height: 6, ignore: 0, walk: 5 }] })}>＋ Add a size</button>
        <span className="muted small"> Smallest first. Heights and elevations are in the map's units (its grid's ft, m…).</span>
      </td></tr></tfoot>
    </table>
  )
}

function Passage({ title, hint, rule, onSave }: { title: string; hint: string; rule: PassageRule; onSave: (changes: Partial<PassageRule>) => void }) {
  const check = (key: 'smaller' | 'equal' | 'larger' | 'stop', label: string) => (
    <label className="check"><input type="checkbox" checked={rule[key]} onChange={(e) => onSave({ [key]: e.target.checked })} />{label}</label>
  )
  return (
    <div className="move-passage">
      <strong>{title}</strong>
      <span className="muted small">{hint}</span>
      {check('smaller', 'Through smaller ones')}
      {check('equal', 'Through ones of its size')}
      {check('larger', 'Through larger ones')}
      <NumberField label="At least" value={rule.min_diff} min={0} max={5} onSave={(min_diff) => onSave({ min_diff })} unit="sizes apart (smaller or larger)" />
      <NumberField label="Extra cost" value={rule.cost} min={0} max={10} step={0.5} onSave={(cost) => onSave({ cost })} unit="tiles a tile" />
      {check('stop', 'May end its move there')}
    </div>
  )
}

function Modes({ rules, save, numbers }: { rules: MovementRules; save: Save; numbers: { key: string; name: string }[] }) {
  const set = (key: ModeRule['key'], changes: Partial<ModeRule>) => save({ modes: rules.modes.map((m) => (m.key === key ? { ...m, ...changes } : m)) })
  return (
    <table className="move-modes">
      <thead><tr><th>Allowed</th><th>Mode</th><th>Its own speed</th><th>Costs, without it</th><th>Terrain costs</th></tr></thead>
      <tbody>
        {rules.modes.map((m) => (
          <tr key={m.key} className={m.on ? '' : 'off'}>
            <td><input type="checkbox" checked={m.on} aria-label={`${MODE_NAMES[m.key]} allowed`} onChange={(e) => set(m.key, { on: e.target.checked })} /></td>
            <td>{MODE_NAMES[m.key]}<span className="muted small"> {m.key === 'fly' ? '(keeps its height, over obstacles with one)' : m.key === 'climb' ? '(any height)' : '(within the walking step)'}</span></td>
            <td>
              <select value={m.speed ?? ''} aria-label={`${MODE_NAMES[m.key]}: its speed`} onChange={(e) => set(m.key, { speed: e.target.value || null })}>
                <option value="">{m.key === 'walk' ? 'None (no range)' : 'None: its walking speed'}</option>
                {numbers.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
              </select>
            </td>
            <td><NumberField label="×" value={m.cost} min={1} max={10} step={0.5} onSave={(cost) => set(m.key, { cost })} /></td>
            <td><input type="checkbox" checked={m.terrain} aria-label={`${MODE_NAMES[m.key]}: terrain costs apply`} onChange={(e) => set(m.key, { terrain: e.target.checked })} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function MovementRulesEditor({ map, rules: given, onSave, tactical, onTactical }: {
  map: MapKind
  rules: MovementRules | undefined
  onSave: (map: MapKind, rules: Record<string, unknown>) => Promise<boolean>
  /** Plan 65: the tactical map's look for this kind of map. */
  tactical?: TacticalStyle
  onTactical?: (map: MapKind, style: TacticalStyle) => void
}) {
  const rules = given ?? DEFAULT_RULES
  const { numbers, texts } = useCharacterVariables()
  const [saving, setSaving] = useState(false)
  const save: Save = (changes) => { setSaving(true); void onSave(map, changes as Record<string, unknown>).finally(() => setSaving(false)) }
  return (
    <div className={`move-rules ${saving ? 'saving' : ''}`}>
      <p className="muted small section-blurb">
        {map === 'world'
          ? 'How planned moves count on world maps (the map settings\' kind). SagaCraft works out routes, costs and reach; you still decide the game.'
          : 'Local maps come later (their art first): these rules are ready for them.'}
      </p>
      {onTactical && (
        <section className="tool-panel move-rules-wide">
          <h3>Tactical map</h3>
          <div className="field">
            <span className="field-label">Its look <span className="muted small">(a map Set's 3D board, when the DM turns it on)</span></span>
            <Segmented<TacticalStyle> value={tactical ?? 'board'} onChange={(style) => onTactical(map, style)}
              options={[['board', 'Army board'], ['radar', 'Radar']]} />
            <span className="muted small">{(tactical ?? 'board') === 'board' ? 'Shaded blocks in the painted terrain\'s colours, soft light.' : 'A sci-fi wireframe: dark blocks, glowing edges.'}</span>
          </div>
        </section>
      )}
      <section className="tool-panel">
        <h3>Grid</h3>
        <div className="field">
          <span className="field-label">Diagonal steps <span className="muted small">(square grids)</span></span>
          <Segmented<Diagonals> value={rules.diagonals} onChange={(diagonals) => save({ diagonals })}
            options={[['uniform', 'Like the others (1)'], ['alternating', '1, 2, 1…'], ['multiplier', 'A multiplier'], ['forbidden', 'None']]} />
          {rules.diagonals === 'multiplier' && <NumberField label="Each costs" value={rules.diagonal_multiplier} min={1} max={3} step={0.1} unit="×" onSave={(diagonal_multiplier) => save({ diagonal_multiplier })} />}
          {rules.diagonals === 'alternating' && <span className="muted small">Counted along the whole move, across its points.</span>}
        </div>
        <label className="check"><input type="checkbox" checked={rules.corners} onChange={(e) => save({ corners: e.target.checked })} />
          Diagonals may cut past a corner <span className="muted small">(a blocked tile or a wall on one side)</span></label>
      </section>
      <section className="tool-panel">
        <h3>Difficult terrain</h3>
        <div className="field">
          <span className="field-label">A tile's cost and temporary effects on it</span>
          <Segmented value={rules.stacking} onChange={(stacking) => save({ stacking })}
            options={[['highest', 'The highest'], ['add', 'Added'], ['multiply', 'Multiplied']]} />
        </div>
        <div className="field">
          <span className="field-label">A big token's tiles</span>
          <Segmented value={rules.footprint} onChange={(footprint) => save({ footprint })} options={[['highest', 'The highest cost'], ['average', 'The average']]} />
        </div>
      </section>
      <section className="tool-panel move-rules-wide">
        <h3>Sizes</h3>
        <label>A character's size
          <select value={rules.size_variable ?? ''} onChange={(e) => save({ size_variable: e.target.value || null })}>
            <option value="">None: by its token's tiles</option>
            {texts.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
          </select>
          <span className="muted small">A text or choice variable naming a size below.</span>
        </label>
        <Sizes rules={rules} save={save} />
      </section>
      <section className="tool-panel move-rules-wide">
        <h3>Other creatures</h3>
        <p className="muted small">Who is an ally or an enemy: the groups' alliances (Characters → Groups). Neutral ones count as allies.</p>
        <div className="move-passages">
          <Passage title="Allies" hint="and neutral creatures" rule={rules.passage.ally} onSave={(changes) => save({ passage: { ally: changes } })} />
          <Passage title="Enemies" hint="" rule={rules.passage.enemy} onSave={(changes) => save({ passage: { enemy: changes } })} />
        </div>
      </section>
      <section className="tool-panel">
        <h3>Squeezing</h3>
        <label className="check"><input type="checkbox" checked={rules.squeeze.allowed} onChange={(e) => save({ squeeze: { allowed: e.target.checked } })} />
          A big token may squeeze through a narrower space</label>
        {rules.squeeze.allowed && (
          <>
            <NumberField label="Up to" value={rules.squeeze.sizes} min={1} max={3} unit="tiles narrower" onSave={(sizes) => save({ squeeze: { sizes } })} />
            <NumberField label="Extra cost" value={rules.squeeze.cost} min={0} max={10} step={0.5} unit="tiles a tile" onSave={(cost) => save({ squeeze: { cost } })} />
            <label className="check"><input type="checkbox" checked={rules.squeeze.stop} onChange={(e) => save({ squeeze: { stop: e.target.checked } })} />May end its move squeezed</label>
          </>
        )}
      </section>
      <section className="tool-panel">
        <h3>Height</h3>
        <div className="field">
          <span className="field-label">Vertical distance in a step</span>
          <Segmented<VerticalDistance> value={rules.vertical.distance} onChange={(distance) => save({ vertical: { distance } })}
            options={[['ignore', 'Ignored'], ['uniform', 'The larger'], ['additive', 'Added'], ['euclidean', 'Straight line']]} />
        </div>
        <NumberField label="Elevations change by" value={rules.vertical.step} min={0.5} max={1000} step={0.5} unit="(the token menu's steps)" onSave={(step) => save({ vertical: { step } })} />
      </section>
      <section className="tool-panel move-rules-wide">
        <h3>Movement modes</h3>
        <p className="muted small">The planner offers the allowed ones. A mode's own speed is its range; without one it uses walking's, each step costing its multiplier.</p>
        <Modes rules={rules} save={save} numbers={numbers} />
      </section>
    </div>
  )
}
