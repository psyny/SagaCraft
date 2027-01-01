/**
 * EFX → Action effects (plan 141): the effects the "Simplified" style of EFX - Actions plays over a character when
 * something is done. Built here by hand from layers (a flame, sparks, a magic circle...), each with its colour and
 * its ranges, and attached here to what they play for: an action of the template, an archetype category (every
 * spell), or a whole kind of action. Actions know nothing of effects.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import type { ActionEffect, ActionEffectCatalog, ActionEffectPlays, ActionEffectTargets } from '../../api/types'
import ActionEffectPlayer from '../../efx/actions/ActionEffectPlayer'
import { forPlay, type ColorSource, type KeptLayer, type ParamSpec, type Range } from '../../efx/actions/resolve'
import { KINDS } from '../../stage/sets/abilityEfx/types'
import ActionPicker from '../ActionPicker'
import { ON_LABELS } from '../actions'
import { useSaga } from '../SagaContext'
import EffectImport from './EffectImport'
import { download, effectFile } from './effectFile'
import RangeField from './RangeField'

const SOURCES: Record<ColorSource, string> = { picked: 'A picked colour', player: "The player's colour", group: "The group's colour", archetype: 'The colour of what was used' }
/** The preview's stand-ins for the colours an effect takes at the table. */
const SAMPLE = { player: '#4a8fe8', group: '#3fae6a', archetype: '#8f6ff0' }

const same = (a: ActionEffectPlays, b: ActionEffectPlays) => a.type === b.type && a.key === b.key

/** Pure: a target's name ("Spells (every one)", "Long Rest"; an action that isn't a character's says what it's on). */
export function targetName(target: ActionEffectPlays, targets: ActionEffectTargets): string {
  if (target.type === 'kind') return `${KINDS.find((k) => k.key === target.key)?.name ?? target.key} (every one)`
  if (target.type === 'category') return `${targets.categories.find((c) => c.key === target.key)?.name ?? target.key} (category)`
  const action = targets.actions.find((a) => a.key === target.key)
  if (!action) return target.key
  return action.on && action.on !== 'character' ? `${action.name} (${ON_LABELS[action.on].toLowerCase()})` : action.name
}

function Preview({ effect, catalog }: { effect: ActionEffect; catalog: ActionEffectCatalog }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [run, setRun] = useState(1)
  useEffect(() => {
    if (!box.current) return
    const measure = () => box.current && setSize({ width: box.current.clientWidth, height: box.current.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const play = forPlay(effect, catalog.layers)
  // Each edit plays it again, once the hand has rested
  const text = JSON.stringify(play)
  useEffect(() => {
    const timer = window.setTimeout(() => setRun((n) => n + 1), 350)
    return () => window.clearTimeout(timer)
  }, [text])
  const tall = size.height * 0.6
  const card = { left: (size.width - tall * 0.72) / 2, top: (size.height - tall) / 2, width: tall * 0.72, height: tall }
  return (
    <div className="efx-preview-frame">
      <div className="efx-preview action-effect-preview" ref={box}>
        {size.width > 0 && <>
          <div className="action-effect-card" style={card} aria-hidden><span /></div>
          <div className="ability-simple showing" style={{ ...card, ['--use-color' as string]: SAMPLE.archetype }}>
            {effect.level && <span className="ability-simple-level">3</span>}
          </div>
          {play.layers.length > 0 && <ActionEffectPlayer effect={play} targets={[{ box: card, tints: SAMPLE, seed: run * 7919 }]} width={size.width} height={size.height}
            playId={run} onDone={() => window.setTimeout(() => setRun((n) => n + 1), 700)} />}
        </>}
        {!effect.layers.length && <div className="page-message">Add a layer to see it play.</div>}
      </div>
      <div className="efx-preview-tools">
        <button type="button" className="small ghost" onClick={() => setRun((n) => n + 1)}>Play again</button>
        <span className="muted small">Each play draws its numbers anew. Here the player is blue, the group green, what was used violet.</span>
      </div>
    </div>
  )
}

/** A colour shift as a range (one kept as a single number: that number all through). */
const pairOf = (value: unknown): Range => Array.isArray(value) ? [Number(value[0]) || 0, Number(value[1]) || 0] : [Number(value) || 0, Number(value) || 0]

function LayerEditor({ layer, spec, index, count, change, move, remove }: {
  layer: KeptLayer; spec: { name: string; hint?: string; shift?: string; params: ParamSpec[] }; index: number; count: number
  change: (layer: KeptLayer) => void; move: (by: number) => void; remove: () => void
}) {
  const color = layer.color
  const setColor = (changes: Partial<KeptLayer['color']>) => change({ ...layer, color: { ...color, ...changes } })
  return (
    <section className="efx-effect action-layer" aria-label={`Layer ${index + 1}: ${spec.name}`}>
      <div className="action-layer-head">
        <h2>{spec.name}</h2>
        <div className="button-row">
          <button type="button" className="small ghost" disabled={index === 0} onClick={() => move(-1)} aria-label={`Move ${spec.name} back`} title="Drawn earlier (under)">↑</button>
          <button type="button" className="small ghost" disabled={index === count - 1} onClick={() => move(1)} aria-label={`Move ${spec.name} forward`} title="Drawn later (over)">↓</button>
          <button type="button" className="small ghost danger" onClick={remove} aria-label={`Remove ${spec.name}`} title="Remove layer">×</button>
        </div>
      </div>
      {spec.hint && <p className="muted small">{spec.hint}</p>}
      <div className="efx-params">
        <label>Colour from
          <select value={color.source} onChange={(e) => setColor({ source: e.target.value as ColorSource })}>
            {(Object.keys(SOURCES) as ColorSource[]).map((key) => <option key={key} value={key}>{SOURCES[key]}</option>)}
          </select>
        </label>
        <label className="efx-fixed">{color.source === 'picked' ? 'Colour' : 'When there is none'}
          <input type="color" value={color.color} aria-label={`${spec.name}: colour`} onChange={(e) => setColor({ color: e.target.value })} />
        </label>
        <RangeField label="Lighter or darker" min={-50} max={50} step={5} value={pairOf(color.light)} onChange={(light) => setColor({ light })} />
        <RangeField label="Hue shift (°)" min={-180} max={180} step={5} value={pairOf(color.hue)} onChange={(hue) => setColor({ hue })} />
        {spec.shift && <p className="muted small action-layer-shift">The two colour ranges run {spec.shift}.</p>}
        {spec.params.map((param) => param.type === 'range'
          ? <RangeField key={param.key} label={param.label} min={param.min} max={param.max} value={(layer.params[param.key] as Range) ?? param.default}
              onChange={(value) => change({ ...layer, params: { ...layer.params, [param.key]: value } })} />
          : <label key={param.key}>{param.label}
              <select value={String(layer.params[param.key] ?? param.default)} onChange={(e) => change({ ...layer, params: { ...layer.params, [param.key]: e.target.value } })}>
                {param.options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>)}
        <RangeField label="Plays from, to (% of the time)" min={0} max={100} step={5} value={[layer.start, layer.start + layer.length]}
          onChange={([from, to]) => { const start = Math.min(from, 90); change({ ...layer, start, length: Math.max(10, to - start) }) }} />
        <label>Its light
          <select value={layer.blend} onChange={(e) => change({ ...layer, blend: e.target.value as KeptLayer['blend'] })}>
            <option value="light">Is added (glows)</option>
            <option value="solid">Covers what is under it</option>
          </select>
        </label>
      </div>
    </section>
  )
}

export default function ActionEffectsPage() {
  const { sagaId, isAdmin } = useSaga()
  const [params, setParams] = useSearchParams()
  const currentId = Number(params.get('edit'))
  const [catalog, setCatalog] = useState<ActionEffectCatalog | null>(null)
  const [targets, setTargets] = useState<ActionEffectTargets | null>(null)
  const [list, setList] = useState<ActionEffect[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'' | 'waiting' | 'saved' | 'failed'>('')
  const pending = useRef<{ effect: ActionEffect; timer: number } | null>(null)

  useEffect(() => {
    if (!isAdmin) return
    let live = true
    api.actionEffects(sagaId).then((found) => {
      if (!live) return
      setCatalog(found.catalog); setTargets(found.targets); setList(found.effects)
    }).catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [sagaId, isAdmin])

  const flush = useCallback(async () => {
    const edit = pending.current
    if (!edit) return
    window.clearTimeout(edit.timer)
    pending.current = null
    const { id, ...body } = edit.effect
    try {
      const all = await api.updateActionEffect(sagaId, id, body)
      // The others may have lost a target to this one; this one keeps what is on screen (typing goes on)
      setList((previous) => previous?.map((item) => (item.id === id ? item : all.find((e) => e.id === item.id) ?? item)) ?? previous)
      if (!pending.current) setStatus('saved')
    } catch (e) {
      setStatus('failed')
      setError((e as Error).message)
    }
  }, [sagaId])
  useEffect(() => () => { void flush() }, [flush])

  if (!isAdmin) return <div className="page-message">Only the Saga's admins build effects.</div>
  if (!catalog || !targets || !list) return <div className="page-message">{error || 'Loading…'}</div>

  const open = (id: number | null) => {
    void flush()
    setStatus('')
    setParams(id === null ? {} : { edit: String(id) }, { replace: true })
  }
  const change = (next: ActionEffect) => {
    setList((previous) => previous?.map((item) => {
      if (item.id === next.id) return next
      // One effect per target: what this one plays for now, the others don't
      const kept = item.plays.filter((p) => !next.plays.some((q) => same(p, q)))
      return kept.length === item.plays.length ? item : { ...item, plays: kept }
    }) ?? previous)
    setStatus('waiting')
    window.clearTimeout(pending.current?.timer)
    pending.current = { effect: next, timer: window.setTimeout(() => void flush(), 420) }
  }
  const create = async (body: { example?: string; copy_of?: number; name?: string; seconds?: unknown; level?: unknown; layers?: unknown }) => {
    setBusy(true)
    setError('')
    try {
      await flush()
      const made = await api.createActionEffect(sagaId, body)
      setList((previous) => [...(previous ?? []), made])
      open(made.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const remove = async (effect: ActionEffect) => {
    if (!window.confirm(`Delete "${effect.name}"? What it played for shows in words.`)) return
    setBusy(true)
    try {
      window.clearTimeout(pending.current?.timer)
      pending.current = null
      await api.deleteActionEffect(sagaId, effect.id)
      setList((previous) => previous?.filter((item) => item.id !== effect.id) ?? previous)
      open(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const setColor = async (key: string, color: string | null) => {
    setTargets({ ...targets, categories: targets.categories.map((c) => (c.key === key ? { ...c, color } : c)) })
    try {
      await api.templateCommand(sagaId, 'archetype_category.update', { key, changes: { color } })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const draft = list.find((effect) => effect.id === currentId)
  if (!draft) return (
    <div className="page page-full efx-page efx-library">
      <header className="location-header efx-library-head">
        <h1>Action effects</h1>
        <div className="efx-library-actions">
          <button className="primary small" disabled={busy} onClick={() => void create({})}>＋ New</button>
          <select className="small" disabled={busy} value="" aria-label="Start from an example" onChange={(e) => e.target.value && void create({ example: e.target.value })}>
            <option value="">From an example…</option>
            {catalog.examples.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          <EffectImport type="action_effect" disabled={busy} onError={setError}
            onImport={(file) => void create({ name: file.name, seconds: file.data.seconds, level: file.data.level, layers: file.data.layers })} />
        </div>
      </header>
      <p className="muted small">What plays over a character when something is done, where a Stage's EFX - Actions Set shows that kind of action as
        "Simplified". Build an effect from layers, then say what it plays for: an action, a category (every spell) or a whole kind. The most
        specific one plays; with none, what was done shows in words.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {list.length ? (
        <ul className="efx-gallery">
          {list.map((effect) => (
            <li key={effect.id}>
              <button className="efx-gallery-card action-effect-tile" disabled={busy} onClick={() => open(effect.id)}>
                <span className="action-effect-swatches" aria-hidden>
                  {effect.layers.map((layer, i) => <i key={i} style={{ background: layer.color.color }} title={catalog.layers[layer.type]?.name} />)}
                </span>
                <span>{effect.name}</span>
                <span className="muted small">{effect.layers.map((layer) => catalog.layers[layer.type]?.name ?? layer.type).join(' · ') || 'No layer yet'}</span>
                <span className="small">{effect.plays.length ? `Plays for: ${effect.plays.map((p) => targetName(p, targets)).join(', ')}` : 'Plays for nothing yet'}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="page-message">No action effects yet. Start from an example, then attach it to what it plays for.</div>}
      {targets.categories.length > 0 && (
        <section className="action-colors" aria-label="Colours of what is used">
          <h2>Colours of what is used</h2>
          <p className="muted small">A layer may take "the colour of what was used": the colour of its category, set here (an archetype may say its own).</p>
          <div className="action-color-list">
            {targets.categories.map((c) => (
              <label key={c.key} className="efx-fixed">{c.name}
                <span className="row">
                  <input type="color" value={c.color ?? '#888888'} aria-label={`${c.name}: colour`} onChange={(e) => void setColor(c.key, e.target.value)} />
                  {c.color && <button type="button" className="small ghost" aria-label={`${c.name}: no colour`} title="No colour" onClick={() => void setColor(c.key, null)}>×</button>}
                </span>
              </label>
            ))}
          </div>
        </section>
      )}
    </div>
  )

  const free = (target: ActionEffectPlays) => !draft.plays.some((p) => same(p, target))
  const owner = (target: ActionEffectPlays) => list.find((effect) => effect.id !== draft.id && effect.plays.some((p) => same(p, target)))
  const option = (target: ActionEffectPlays, name: string) => {
    const other = owner(target)
    return <option key={`${target.type}:${target.key}`} value={`${target.type}:${target.key}`}>{name}{other ? ` (now: ${other.name})` : ''}</option>
  }
  const setLayers = (layers: KeptLayer[]) => change({ ...draft, layers })
  const add = (type: string) => {
    const spec = catalog.layers[type]
    if (!spec) return
    setLayers([...draft.layers, { type, blend: 'light', start: 0, length: 100, color: { source: 'picked', color: '#ffd27a', light: [0, 0], hue: [0, 0] },
      params: Object.fromEntries(spec.params.map((p) => [p.key, p.default])) }])
  }
  return (
    <div className="page page-full efx-page efx-editing">
      <header className="efx-editor-head">
        <button type="button" className="small" onClick={() => open(null)} disabled={busy} aria-label="Back to action effects">‹ Action effects</button>
        <input className="title-input" value={draft.name} maxLength={80} aria-label="Name" onChange={(e) => change({ ...draft, name: e.target.value })} />
        <span className="muted small" role="status">{status === 'waiting' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'failed' ? 'Save failed' : ''}</span>
        <button className="small" disabled={busy} onClick={() => void create({ copy_of: draft.id })}>Duplicate</button>
        <button className="small" title="Save it as a file, to import in another Saga (what it plays for stays here)"
          onClick={() => download(effectFile('action_effect', draft.name, { seconds: draft.seconds, level: draft.level, layers: draft.layers }))}>Export</button>
        <button className="small ghost danger" disabled={busy} onClick={() => void remove(draft)}>Delete</button>
      </header>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="efx-workspace">
        <div className="efx-composition"><Preview effect={draft} catalog={catalog} /></div>
        <aside className="efx-sidebar" aria-label="Effect editor">
          <section className="efx-effect action-plays" aria-label="Plays for">
            <h2>Plays for</h2>
            {draft.plays.length > 0 ? (
              <ul className="action-play-list">
                {draft.plays.map((p) => (
                  <li key={`${p.type}:${p.key}`}>
                    <span>{targetName(p, targets)}</span>
                    <button type="button" className="small ghost" aria-label={`Stop playing for ${targetName(p, targets)}`} title="Detach"
                      onClick={() => change({ ...draft, plays: draft.plays.filter((q) => !same(p, q)) })}>×</button>
                  </li>
                ))}
              </ul>
            ) : <p className="muted small">Nothing yet: it never plays.</p>}
            <select aria-label="Attach to" value="" onChange={(e) => {
              const [type, ...rest] = e.target.value.split(':')
              if (rest.length) change({ ...draft, plays: [...draft.plays, { type: type as ActionEffectPlays['type'], key: rest.join(':') }] })
            }}>
              <option value="">＋ Attach to…</option>
              <optgroup label="Every action of a kind">
                {KINDS.filter((k) => free({ type: 'kind', key: k.key })).map((k) => option({ type: 'kind', key: k.key }, k.name))}
              </optgroup>
              <optgroup label="Everything of a category">
                {targets.categories.filter((c) => free({ type: 'category', key: c.key })).map((c) => option({ type: 'category', key: c.key }, c.name))}
              </optgroup>
            </select>
            <ActionPicker label="＋ Attach to an action…"
              choices={targets.actions.filter((a) => (a.on ?? 'character') === 'character' && free({ type: 'action', key: a.key }))
                .map((a) => ({ key: a.key, name: a.name, on: a.on ?? 'character', kind: a.kind,
                  note: [a.with?.join(', '), owner({ type: 'action', key: a.key }) && `now: ${owner({ type: 'action', key: a.key })!.name}`].filter(Boolean).join(' · ') || undefined }))}
              onPick={(key) => change({ ...draft, plays: [...draft.plays, { type: 'action', key }] })} />
            <p className="muted small">The most specific one plays: an action's own, else its category's, else its kind's. One effect per target.
              Effects play over characters, so only characters' actions are listed: a group's action shows the character actions it runs.</p>
          </section>
          <section className="efx-effect" aria-label="The whole effect">
            <h2>The whole effect</h2>
            <div className="efx-params">
              <RangeField label="Lasts (seconds)" min={catalog.seconds.min} max={catalog.seconds.max} step={0.1} value={draft.seconds}
                onChange={(seconds) => change({ ...draft, seconds })} />
              <label className="check"><input type="checkbox" checked={draft.level} onChange={(e) => change({ ...draft, level: e.target.checked })} /> The level used, written at its centre (a cantrip: none)</label>
            </div>
          </section>
          {draft.layers.map((layer, i) => catalog.layers[layer.type] && (
            <LayerEditor key={i} layer={layer} spec={catalog.layers[layer.type]} index={i} count={draft.layers.length}
              change={(next) => setLayers(draft.layers.map((item, j) => (j === i ? next : item)))}
              move={(by) => { const next = [...draft.layers]; next.splice(i + by, 0, next.splice(i, 1)[0]); setLayers(next) }}
              remove={() => setLayers(draft.layers.filter((_, j) => j !== i))} />
          ))}
          <select className="action-add-layer" aria-label="Add layer" value="" disabled={draft.layers.length >= catalog.max_layers} onChange={(e) => add(e.target.value)}>
            <option value="">{draft.layers.length >= catalog.max_layers ? 'No more layers' : '＋ Add layer…'}</option>
            {catalog.order.map((type) => <option key={type} value={type}>{catalog.layers[type].name}</option>)}
          </select>
        </aside>
      </div>
    </div>
  )
}
