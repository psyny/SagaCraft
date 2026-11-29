/**
 * An action's "On whom?" (plan 76): the live Stage's creatures the runner sees, picked with one click each, then Run.
 * Its Conditions lines on picked creatures go on them.
 */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import type { CreatureRef, PickableCreature } from '../../api/types'

const same = (a: CreatureRef, b: CreatureRef) => a[0] === b[0] && a[1] === b[1]

export default function PickCreatures({ sagaId, action, onRun, onCancel, busy = false }: {
  sagaId: number
  /** The action's name (the button). */
  action: string
  onRun: (targets: CreatureRef[]) => void
  onCancel: () => void
  busy?: boolean
}) {
  const [creatures, setCreatures] = useState<PickableCreature[] | null>(null)
  const [picked, setPicked] = useState<CreatureRef[]>([])
  useEffect(() => {
    api.conditionCreatures(sagaId).then(setCreatures, () => setCreatures([]))
  }, [sagaId])
  const toggle = (ref: CreatureRef) => setPicked((list) => (list.some((r) => same(r, ref)) ? list.filter((r) => !same(r, ref)) : [...list, ref]))
  return (
    <div className="pick-creatures" onPointerDown={(e) => e.stopPropagation()}>
      <div className="field-label">On whom?</div>
      {creatures === null ? <p className="muted small">Loading…</p> : creatures.length === 0 ? (
        <p className="muted small">No creatures on the live Stage to pick.</p>
      ) : (
        <div className="chips">
          {creatures.map((c) => {
            const on = picked.some((r) => same(r, c.ref))
            return <button key={c.ref.join(':')} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(c.ref)}>{c.name}</button>
          })}
        </div>
      )}
      <div className="row-actions">
        <button type="button" className="small" onClick={onCancel}>Cancel</button>
        <button type="button" className="small primary" disabled={busy || picked.length === 0} onClick={() => onRun(picked)}>{busy ? '…' : `Run ${action}`}</button>
      </div>
    </div>
  )
}
