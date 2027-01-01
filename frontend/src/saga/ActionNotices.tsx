/**
 * Notices of actions someone else ran (plan 34): the DM is told of every action; everyone of those whose Notify is
 * "Everyone". Each shows a summary of what this member may see of it (the server built it for them), at the bottom
 * right, for NOTICE_MS or until closed, with its buttons at its top right: Undo (plan 75: the DM's, when the action
 * ran from a Stage: its step there, even with others after it), More (what it did, line by line; open, it stays) and
 * Close.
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
  // Its details are opened on demand (＋); while they are open it stays
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (open) return
    const timer = window.setTimeout(onDismiss, NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [onDismiss, open])
  const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : null)
  const details = (notice.lines?.length ?? 0) + (notice.conditions?.length ?? 0) + notice.changes.length + (notice.rolls?.length ?? 0)
  const summary = [count((notice.lines?.length ?? 0) + (notice.conditions?.length ?? 0), 'effect'), count(notice.changes.length, 'change'), count(notice.rolls?.length ?? 0, 'roll')]
    .filter(Boolean).join(' · ')
  return (
    <motion.div className="action-notice" role="status" layout
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }}>
      <div className="action-notice-head">
        <div className="action-notice-text">
          {notice.lines ? (
            // Plan 76: conditions' notices: what their effects did
            <div>✦ <strong>{notice.action}</strong></div>
          ) : (
            <div><strong>{notice.by}</strong> ran <strong>{notice.action}</strong>{notice.on ? <> on <strong>{notice.on}</strong></> : null}</div>
          )}
          {(summary || undone) && <div className="muted small">{undone ?? summary}</div>}
        </div>
        <div className="action-notice-buttons">
          {sagaId && notice.step && <button type="button" aria-label="Undo" title="Undo it" disabled={Boolean(undone)} onClick={undo}>↶</button>}
          {details > 0 && <button type="button" aria-label={open ? 'Less' : 'More'} aria-expanded={open} title={open ? 'Hide the details' : 'What it did'} onClick={() => setOpen(!open)}>{open ? '－' : '＋'}</button>}
          <button type="button" aria-label="Close" title="Close" onClick={onDismiss}>✕</button>
        </div>
      </div>
      {open && (
        <>
          {(notice.lines?.length ?? 0) > 0 && <ul>{notice.lines!.map((line, i) => <li key={`l${i}`}>{line}</li>)}</ul>}
          {(notice.conditions?.length ?? 0) > 0 && <ul>{notice.conditions!.map((line, i) => <li key={`c${i}`}>✦ {line}</li>)}</ul>}
          {notice.changes.length > 0 && (
            <ul>{notice.changes.map((c, i) => <li key={i}>{c.name} · {c.variable} {c.before} → <strong>{c.after}</strong></li>)}</ul>
          )}
          {(notice.rolls?.length ?? 0) > 0 && (
            <ul className="action-rolls">{notice.rolls!.map((r, i) => <li key={i} className="muted small">🎲 {r.thing}: {describeRoll(r)}</li>)}</ul>
          )}
        </>
      )}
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
