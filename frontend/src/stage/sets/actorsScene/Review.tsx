/**
 * The DM's review of conditions' moments (plan 76): what the turn controls' cues made conditions do, oldest first.
 * Each line: a change (its dice already rolled; its amount editable, ½), an end (ticked), an ask (Stays / Ends), a
 * reminder. Confirm applies a moment's ticked lines at once (one undo step); Ignore drops it.
 */
import { useState } from 'react'
import { api } from '../../../api'
import type { Moment, MomentLine } from '../../../api/types'
import { useOptionalSaga } from '../../../saga/SagaContext'
import { variableName } from '../../../saga/conditions/conditions'
import type { StageEditor } from '../../types'
import type { SceneTab } from './types'

const HOW: Record<NonNullable<MomentLine['how']>, string> = { add: '+', remove: '−', set: '=' }

function Line({ line, index, moment, run }: { line: MomentLine; index: number; moment: Moment; run: (name: string, args: Record<string, unknown>) => void }) {
  const saga = useOptionalSaga()
  const edit = (args: Record<string, unknown>) => run('review.line', { moment_id: moment.id, index, ...args })
  const tick = (
    <input type="checkbox" checked={Boolean(line.ticked)} onChange={(e) => edit({ ticked: e.target.checked })} aria-label="Apply this line" />
  )
  if (line.kind === 'change') {
    const amount = Number(line.amount)
    const rolls = (line.rolls ?? []).flatMap((r) => r.results).join(' + ') // the dice already rolled: "1d4 → 2"
    return (
      <li className={`review-line change ${line.ticked ? '' : 'off'}`}>
        {tick}
        <span className="review-text">
          <strong>{line.target_name ?? line.name}</strong> {variableName(saga?.ruleset, line.variable)}{' '}
          {line.amount === 'max' ? (line.how === 'set' ? 'to its max' : 'back to its max') : (
            <>
              {HOW[line.how ?? 'remove']}
              <input className="review-amount" type="number" min={0} defaultValue={Number.isFinite(amount) ? amount : 0} key={String(line.amount)}
                onBlur={(e) => Number(e.target.value) !== amount && edit({ amount: Math.max(0, Number(e.target.value) || 0) })} />
              {line.half && <span className="muted small"> (half: {Math.floor(amount / 2)})</span>}
            </>
          )}
          <span className="muted small"> · {line.condition}{line.formula ? ` (${line.formula}${rolls ? ` → ${rolls}` : ''})` : ''}</span>
        </span>
        {line.amount !== 'max' && (
          <button type="button" className={`small ${line.half ? 'on' : ''}`} title="Half of it (a save)" onClick={() => edit({ half: !line.half })}>½</button>
        )}
      </li>
    )
  }
  if (line.kind === 'end') {
    return (
      <li className={`review-line end ${line.ticked ? '' : 'off'}`}>
        {tick}
        <span className="review-text"><strong>{line.condition}</strong> ends on {line.name} <span className="muted small">· {line.why}</span></span>
      </li>
    )
  }
  if (line.kind === 'ask') {
    return (
      <li className="review-line ask">
        <span className="review-text">{line.name}: {line.text} <span className="muted small">· {line.condition}</span></span>
        <span className="segmented small">
          <button type="button" className={line.choice !== 'ends' ? 'on' : ''} onClick={() => edit({ choice: 'stays' })}>Stays</button>
          <button type="button" className={line.choice === 'ends' ? 'on' : ''} onClick={() => edit({ choice: 'ends' })}>Ends</button>
        </span>
      </li>
    )
  }
  return (
    <li className="review-line reminder">
      <span className="review-text">🔔 <strong>{line.condition}</strong> · {line.name}: {line.text}</span>
    </li>
  )
}

export default function Review({ tab, editor, setId, takeId = null, onDone }: { tab: SceneTab; editor: StageEditor; setId: number; takeId?: number | null; onDone: () => void }) {
  const moments = tab.moments ?? []
  const [busy, setBusy] = useState(false)
  const run = (name: string, args: Record<string, unknown>) => {
    setBusy(true)
    void editor.run(() => api.setCommand(editor.sagaId, setId, name, { tab_id: tab.id, ...(takeId !== null ? { take_id: takeId } : {}), ...args })).finally(() => setBusy(false))
  }
  const close = (name: string, momentId: string) => {
    run(name, { moment_id: momentId })
    if (momentId === 'all' || moments.length <= 1) onDone()
  }
  if (!moments.length) return <div className="review"><p className="muted small">Nothing to review.</p></div>
  return (
    <div className="review" onPointerDown={(e) => e.stopPropagation()}>
      <div className="review-head">
        <span className="menu-title">Conditions’ effects</span>
        {moments.length > 1 && (
          <span className="row-actions">
            <button type="button" className="small" disabled={busy} onClick={() => close('review.ignore', 'all')}>Ignore all</button>
            <button type="button" className="small primary" disabled={busy} onClick={() => close('review.confirm', 'all')}>Confirm all</button>
          </span>
        )}
      </div>
      {moments.map((moment) => (
        <section key={moment.id} className="review-moment">
          <div className="review-label">{moment.label}</div>
          <ul className="review-lines">
            {moment.lines.map((line, i) => <Line key={i} line={line} index={i} moment={moment} run={run} />)}
          </ul>
          <div className="row-actions">
            <button type="button" className="small" disabled={busy} onClick={() => close('review.ignore', moment.id)}>Ignore</button>
            <button type="button" className="small primary" disabled={busy} onClick={() => close('review.confirm', moment.id)}>Confirm</button>
          </div>
        </section>
      ))}
    </div>
  )
}
