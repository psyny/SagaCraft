/** EFX: abilities and spells: its settings (Build, or a window in Play): what shows, where, for how long; Test, Clear. */
import { useEffect, useState } from 'react'
import { api } from '../../../api'
import { EchoCheck } from '../../../components/EchoControls'
import { useEchoSlider } from '../../../components/echo'
import Segmented from '../../../components/Segmented'
import VisibilityPicker from '../../../components/VisibilityPicker'
import { useSaga } from '../../../saga/SagaContext'
import type { SetInspectorProps } from '../../types'
import type { AbilityEfxContent } from './types'

export default function AbilityEfxInspector({ set, editor }: SetInspectorProps) {
  const { saga } = useSaga()
  const content = set.content as AbilityEfxContent
  const config = (changes: Record<string, unknown>) => void editor.run(() => api.updateSet(editor.sagaId, set.id, { config: changes }))
  const [size, moveSize, saveSize] = useEchoSlider(content.size ?? 60, (v) => config({ size: v }))
  const [film, moveFilm, saveFilm] = useEchoSlider(content.film ?? 80, (v) => config({ film: v }))
  const [seconds, moveSeconds, saveSeconds] = useEchoSlider(content.seconds ?? 3, (v) => config({ seconds: v }))
  const [name, setName] = useState(set.name)
  useEffect(() => setName(set.name), [set.id, set.name])
  const check = (key: 'sigil' | 'animate' | 'particles' | 'names', label: string, disabled = false) => (
    <label className={`check ${disabled ? 'muted' : ''}`}>
      <EchoCheck checked={Boolean(content[key])} disabled={disabled} onChange={(on) => config({ [key]: on })} /> {label}
    </label>
  )
  return (
    <div className="inspector">
      <section className="inspector-section">
        <div className="inspector-kind">EFX: abilities and spells</div>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== set.name && editor.run(() => api.updateSet(editor.sagaId, set.id, { name }))}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </label>
        <div className="field">
          <span className="field-label">Who sees it</span>
          <VisibilityPicker value={set.visibility || { groups: [], members: [] }} groups={saga.groups} members={saga.members}
            emptyLabel="Hidden (admins only)" onChange={(visibility) => editor.run(() => api.updateSet(editor.sagaId, set.id, { visibility }))} />
          <span className="muted small">When a character uses an ability from its sheet (casts a spell), it shows here for a moment.</span>
        </div>
        <div className="field">
          <span className="field-label">What shows</span>
          {check('sigil', "The spell's sigil (off: its name only)")}
          {check('animate', 'Animated: the sigil is drawn, stroke by stroke', !content.sigil)}
          {check('particles', 'Lights drifting around it', !content.sigil || !content.animate)}
          {check('names', 'Who used it and what, in words')}
        </div>
        <div className="field">
          <span className="field-label">Where</span>
          <Segmented value={content.place ?? 'caster'} options={[['caster', "On the caster's card"], ['center', 'Centre of the screen']]}
            onChange={(place) => config({ place })} />
          <span className="muted small">
            {content.place === 'center'
              ? 'In the middle of this Set, for everyone.'
              : "Inside the caster's card or standee in the Actors Scene. A caster with no card on the Stage shows at the centre."}
          </span>
        </div>
        <label className="inline-slider">Size at the centre
          <input type="range" min={20} max={100} step={5} value={size} aria-label="Size at the centre"
            onChange={(e) => moveSize(Number(e.target.value))} onPointerUp={saveSize} onKeyUp={saveSize} onBlur={saveSize} />
          <span className="small">{size}%</span>
        </label>
        <label className="inline-slider">Dark film behind
          <input type="range" min={0} max={95} step={5} value={film} aria-label="Dark film behind"
            onChange={(e) => moveFilm(Number(e.target.value))} onPointerUp={saveFilm} onKeyUp={saveFilm} onBlur={saveFilm} />
          <span className="small">{film}%</span>
        </label>
        <label className="inline-slider">Stays for
          <input type="range" min={1} max={15} step={1} value={seconds} aria-label="Stays for"
            onChange={(e) => moveSeconds(Number(e.target.value))} onPointerUp={saveSeconds} onKeyUp={saveSeconds} onBlur={saveSeconds} />
          <span className="small">{seconds} s</span>
        </label>
        <div className="row">
          <button className="small" onClick={() => editor.run(() => api.setCommand(editor.sagaId, set.id, 'test'))} title="Show one now, with these settings">Test</button>
          <button className="small ghost" onClick={() => editor.run(() => api.setCommand(editor.sagaId, set.id, 'clear'))} title="Take away what is showing">Clear</button>
        </div>
      </section>
    </div>
  )
}
