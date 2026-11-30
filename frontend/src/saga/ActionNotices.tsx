/**
 * Notices of actions someone else ran (plan 34): the DM is told of every action; everyone of those whose Notify is
 * "Everyone". Each shows what this member may see of it (the server built it for them), at the bottom right, for
 * NOTICE_MS or until clicked. Plan 75: the DM's has Undo when the action ran from a Stage (its step there, even with
 * others after it).
 */
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { ActionNotice } from '../api/types'
import { describeRoll } from './actions'

export const NOTICE_MS = 10000

export type ShownNotice = ActionNotice & { id: number }

function Notice({ notice, onDismiss, sagaId }: { notice: ShownNotice; onDismiss: () => void; sagaId?: number }) {
  const [undone, setUndone] = useState<string | null>(null)
  const undo = () => {
    const step = notice.step
    if (!step || !sagaId) return
    api.undoStage(sagaId, step.stage_id, step.stack, step.id)
      .then((r) => setUndone(r.kept.length ? `Undone (${r.kept.join('; ')})` : 'Undone'))
      .catch((e: Error) => setUndone(e.message))
  }
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [onDismiss])
  return (
    <motion.div className="action-notice" role="status" onClick={onDismiss} layout
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }}>
      {notice.lines ? (
        // Plan 76: conditions' notices: what their effects did, line by line
        <div>✦ <strong>{notice.action}</strong></div>
      ) : (
        <div><strong>{notice.by}</strong> ran <strong>{notice.action}</strong>{notice.on ? <> on <strong>{notice.on}</strong></> : null}</div>
      )}
      {(notice.lines?.length ?? 0) > 0 && <ul>{notice.lines!.map((line, i) => <li key={`l${i}`}>{line}</li>)}</ul>}
      {(notice.conditions?.length ?? 0) > 0 && <ul>{notice.conditions!.map((line, i) => <li key={`c${i}`}>✦ {line}</li>)}</ul>}
      {notice.changes.length > 0 && (
        <ul>{notice.changes.map((c, i) => <li key={i}>{c.name} · {c.variable} {c.before} → <strong>{c.after}</strong></li>)}</ul>
      )}
      {(notice.rolls?.length ?? 0) > 0 && (
        <ul className="action-rolls">{notice.rolls!.map((r, i) => <li key={i} className="muted small">🎲 {r.thing}: {describeRoll(r)}</li>)}</ul>
      )}
      {sagaId && notice.step && (undone
        ? <div className="muted small">{undone}</div>
        : <button type="button" className="small" onClick={(e) => { e.stopPropagation(); undo() }}>↶ Undo</button>)}
    </motion.div>
  )
}

export default function ActionNotices({ notices, onDismiss, sagaId }: { notices: ShownNotice[]; onDismiss: (id: number) => void; sagaId?: number }) {
  return (
    <div className="action-notices" aria-live="polite">
      <AnimatePresence>
        {notices.map((n) => <Notice key={n.id} notice={n} sagaId={sagaId} onDismiss={() => onDismiss(n.id)} />)}
      </AnimatePresence>
    </div>
  )
}
