/** Dice roller Set's settings (Build, or a window in Play): name, who sees it, who rolls, the tray, speed and size, its
 * roll types (they start as the Saga template's). */
import { EchoCheck } from '../../../components/EchoControls'
import { useEchoSlider } from '../../../components/echo'
import { useEffect, useState } from 'react'
import { api } from '../../../api'
import Segmented from '../../../components/Segmented'
import VisibilityPicker from '../../../components/VisibilityPicker'
import { useSaga } from '../../../saga/SagaContext'
import type { SetInspectorProps } from '../../types'
import RollTypesEditor from './RollTypesEditor'
import type { DiceContent } from './types'

export default function DiceInspector({ set, editor }: SetInspectorProps) {
  const { saga } = useSaga()
  const content = set.content as DiceContent
  const config = (changes: Record<string, unknown>) => void editor.run(() => api.updateSet(editor.sagaId, set.id, { config: changes }))
  const [speed, moveSpeed, saveSpeed] = useEchoSlider(content.speed ?? 2, (v) => config({ speed: v }))
  const [diceSize, moveSize, saveSize] = useEchoSlider(content.dice_size ?? 1, (v) => config({ dice_size: v }))
  const [name, setName] = useState(set.name)
  useEffect(() => setName(set.name), [set.id, set.name])
  return (
    <div className="inspector">
      <section className="inspector-section">
        <div className="inspector-kind">Dice roller</div>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== set.name && editor.run(() => api.updateSet(editor.sagaId, set.id, { name }))}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </label>
        <div className="field">
          <span className="field-label">Who sees it</span>
          <VisibilityPicker value={set.visibility || { groups: [], members: [] }} groups={saga.groups} members={saga.members}
            emptyLabel="Hidden (admins only)" onChange={(visibility) => editor.run(() => api.updateSet(editor.sagaId, set.id, { visibility }))} />
          <span className="muted small">Viewers (and the live link) watch.</span>
        </div>
        <div className="field">
          <span className="field-label">Who rolls</span>
          <label className="check">
            <EchoCheck checked={!content.rollers} onChange={(on) => editor.run(() => api.updateSet(editor.sagaId, set.id, {
              config: { rollers: on ? null : { groups: [], members: [] } },
            }))} /> Every player who sees it
          </label>
          {content.rollers && (
            <VisibilityPicker value={content.rollers} groups={saga.groups.filter((g) => g.key !== 'viewers')} members={saga.members.filter((m) => m.role === 'player')}
              emptyLabel="Only you (the DM)" onChange={(rollers) => editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { rollers } }))} />
          )}
          <span className="muted small">You always can. The others see the rolls on it.</span>
        </div>
        <div className="field">
          <span className="field-label">The tray</span>
          <Segmented value={content.tray_edge ?? 'bottom'} options={[['bottom', 'Bottom'], ['top', 'Top'], ['left', 'Left'], ['right', 'Right']]}
            onChange={(tray_edge) => editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { tray_edge } }))} />
          <span className="muted small">Where the dice wait; they're thrown from there. The tray's buttons and results are a toolbar: place it under Controls.</span>
        </div>
        <label className="inline-slider">Speed
          <input type="range" min={0.5} max={5.5} step={0.25} value={speed} aria-label="Roll speed"
            onChange={(e) => moveSpeed(Number(e.target.value))} onPointerUp={saveSpeed} onKeyUp={saveSpeed} onBlur={saveSpeed} />
          <span className="small">{speed > 5 ? 'Instant' : `×${speed}`}</span>
        </label>
        <label className="inline-slider">Dice size
          <input type="range" min={0.6} max={1.8} step={0.1} value={diceSize} aria-label="Dice size"
            onChange={(e) => moveSize(Number(e.target.value))} onPointerUp={saveSize} onKeyUp={saveSize} onBlur={saveSize} />
          <span className="small">{Math.round(diceSize * 100)}%</span>
        </label>
        <label className="check">
          <EchoCheck checked={content.over_character ?? true} onChange={(on) => config({ over_character: on })} />
          Roll over the character (its dice land by its card in the Actors Scene)
        </label>
        <label className="check">
          <EchoCheck checked={Boolean(set.transparent)} onChange={(on) => editor.run(() => api.updateSet(editor.sagaId, set.id, { transparent: on }))} />
          Transparent (no background: the dice roll over what's under it)
        </label>
      </section>
      <section className="inspector-section">
        <span className="field-label">Roll types</span>
        <RollTypesEditor value={content.roll_types} onSave={(roll_types) => editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { roll_types } }))} />
        <span className="muted small">New dice rollers start with the Saga template's (Saga → Template → Dice rolls).</span>
      </section>
      <section className="inspector-section">
        <button className="danger ghost" onClick={() => editor.run(() => api.deleteSet(editor.sagaId, set.id))}>Delete</button>
      </section>
    </div>
  )
}
