/** EFX - Actions: its settings (Build, or a window in Play): for each kind of action, whether it shows, where and
 * as what; Test, Clear, Delete. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../../api'
import { EchoCheck } from '../../../components/EchoControls'
import { useEchoSlider } from '../../../components/echo'
import Segmented from '../../../components/Segmented'
import VisibilityPicker from '../../../components/VisibilityPicker'
import { useSaga } from '../../../saga/SagaContext'
import type { SetInspectorProps } from '../../types'
import { KINDS, type AbilityEfxContent, type ActionKind, type KindSettings } from './types'

/** One kind's settings. */
function KindSection({ kind, name, hint, settings, change, test, sagaId }: {
  kind: ActionKind; name: string; hint: string; settings: KindSettings; change: (changes: Partial<KindSettings>) => void; test: () => void
  sagaId: number
}) {
  const [size, moveSize, saveSize] = useEchoSlider(settings.size, (v) => change({ size: v }))
  const [film, moveFilm, saveFilm] = useEchoSlider(settings.film, (v) => change({ film: v }))
  const [seconds, moveSeconds, saveSeconds] = useEchoSlider(settings.seconds, (v) => change({ seconds: v }))
  const [draw, moveDraw, saveDraw] = useEchoSlider(settings.draw, (v) => change({ draw: v }))
  const shown = settings.mode !== 'none'
  const sigil = kind === 'spell' && settings.style === 'sigil'
  const simple = !sigil && settings.style !== 'info'
  const check = (key: 'animate' | 'particles' | 'names', label: string, disabled = false) => (
    <label className={`check ${disabled ? 'muted' : ''}`}>
      <EchoCheck checked={Boolean(settings[key])} disabled={disabled} onChange={(on) => change({ [key]: on })} /> {label}
    </label>
  )
  return (
    <section className="inspector-section efx-kind" aria-label={name}>
      <div className="efx-kind-head">
        <strong>{name}</strong>
        {shown && <button className="small" onClick={test} title="Show one now, with these settings">Test</button>}
      </div>
      <span className="muted small">{hint}</span>
      <div className="field">
        <span className="field-label">Display</span>
        <Segmented value={settings.mode} options={[['none', 'Not shown'], ['caster', 'On the character'], ['full', 'Full screen']]}
          onChange={(mode) => change({ mode })} />
        {shown && (
          <span className="muted small">
            {settings.mode === 'full'
              ? 'In the middle of this Set, for everyone.'
              : "Inside the character's card or standee in the Actors Scene. With no card on the Stage, it shows in the middle."}
          </span>
        )}
      </div>
      {shown && (
        <div className="field">
          <span className="field-label">Style</span>
          <Segmented<KindSettings['style']> value={kind !== 'spell' && settings.style === 'sigil' ? 'simple' : settings.style}
            options={[...(kind === 'spell' ? [['sigil', 'Sigil'] as [KindSettings['style'], string]] : []), ['simple', 'Simplified'], ['info', 'Info only']]}
            onChange={(style) => change({ style })} />
          <span className="muted small">
            {sigil ? "The spell's sigil. A spell with none plays its Simplified effect, or shows in words."
              : settings.style === 'info' ? 'Its name, with who did it.'
                : <>The effect attached to it in <Link to={`/s/${sagaId}/efx/actions`}>EFX → Action effects</Link>, on every character it is done by. With none attached, it shows in words.</>}
          </span>
          {simple && check('names', 'What was done, in words on the card')}
        </div>
      )}
      {shown && sigil && (
        <div className="field">
          {check('animate', 'Animated: the sigil is drawn, stroke by stroke')}
          {check('particles', 'Lights drifting around it', !settings.animate)}
          {check('names', 'Who cast it and what, in words under it')}
          <label className={`inline-slider ${settings.animate ? '' : 'muted'}`}>Drawn in
            <input type="range" min={1} max={20} step={1} value={draw} disabled={!settings.animate} aria-label={`${name}: drawn in`}
              onChange={(e) => moveDraw(Number(e.target.value))} onPointerUp={saveDraw} onKeyUp={saveDraw} onBlur={saveDraw} />
            <span className="small">{draw} s</span>
          </label>
        </div>
      )}
      {shown && (
        <>
          <label className="inline-slider" title="How dark the character's card goes behind what shows">Dark film behind
            <input type="range" min={0} max={95} step={5} value={film} aria-label={`${name}: dark film behind`}
              onChange={(e) => moveFilm(Number(e.target.value))} onPointerUp={saveFilm} onKeyUp={saveFilm} onBlur={saveFilm} />
            <span className="small">{film}%</span>
          </label>
          <label className="inline-slider">Stays for
            <input type="range" min={1} max={15} step={1} value={seconds} aria-label={`${name}: stays for`}
              onChange={(e) => moveSeconds(Number(e.target.value))} onPointerUp={saveSeconds} onKeyUp={saveSeconds} onBlur={saveSeconds} />
            <span className="small">{seconds} s</span>
          </label>
          <label className="inline-slider">Size in the middle
            <input type="range" min={20} max={100} step={5} value={size} aria-label={`${name}: size in the middle`}
              onChange={(e) => moveSize(Number(e.target.value))} onPointerUp={saveSize} onKeyUp={saveSize} onBlur={saveSize} />
            <span className="small">{size}%</span>
          </label>
        </>
      )}
    </section>
  )
}

export default function AbilityEfxInspector({ set, editor }: SetInspectorProps) {
  const { saga } = useSaga()
  const content = set.content as AbilityEfxContent
  const [name, setName] = useState(set.name)
  useEffect(() => setName(set.name), [set.id, set.name])
  return (
    <div className="inspector">
      <section className="inspector-section">
        <div className="inspector-kind">EFX - Actions</div>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== set.name && editor.run(() => api.updateSet(editor.sagaId, set.id, { name }))}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </label>
        <div className="field">
          <span className="field-label">Who sees it</span>
          <VisibilityPicker value={set.visibility || { groups: [], members: [] }} groups={saga.groups} members={saga.members}
            emptyLabel="Hidden (admins only)" onChange={(visibility) => editor.run(() => api.updateSet(editor.sagaId, set.id, { visibility }))} />
          <span className="muted small">What is done on the live Stage (a spell cast from a sheet, an action run) shows here for a moment, each kind its own way.</span>
        </div>
      </section>
      {KINDS.map((k) => content.kinds?.[k.key] && (
        <KindSection key={k.key} kind={k.key} name={k.name} hint={k.hint} settings={content.kinds[k.key]} sagaId={editor.sagaId}
          change={(changes) => void editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { kinds: { [k.key]: changes } } }))}
          test={() => void editor.run(() => api.setCommand(editor.sagaId, set.id, 'test', { kind: k.key }))} />
      ))}
      <section className="inspector-section">
        <div className="row">
          <button className="small ghost" onClick={() => editor.run(() => api.setCommand(editor.sagaId, set.id, 'clear'))} title="Take away what is showing">Clear</button>
          <button className="danger ghost" onClick={() => editor.run(() => api.deleteSet(editor.sagaId, set.id))}>Delete</button>
        </div>
      </section>
    </div>
  )
}
