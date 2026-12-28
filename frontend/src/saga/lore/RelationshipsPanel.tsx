/**
 * A resource's relationships, one line each (plan 89): its ends with their icons and the relationship between them
 * ("[icon] Aldric — killed → [icon] Bram"), with who knows it (its group), the creator's mark and, on the right of the
 * same line, edit and delete; dates and note under it. Add one in a few clicks. The DM reveals one to a group.
 * Shown on resource pages (the Relationships button: a wide window) and the Lore tab.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import type { Relationship } from '../../api/types'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import { useSaga } from '../SagaContext'
import { formatSpan } from './dates'
import RelationshipForm from './RelationshipForm'
import { groupLabel, resourcePath, writableGroups } from './relationships'

type Subject = { id: number; name: string; kind: string }

/** One end of a relationship: its icon and name (a link to it; hidden: "someone unknown"); the subject's own end is
 *  plain. */
export function RelationshipEnd({ end, subjectId }: { end: Relationship['from']; subjectId?: number }) {
  const { sagaId } = useSaga()
  const path = end.id !== subjectId ? resourcePath(sagaId, end.kind, end.id) : null
  const name = end.name ?? 'someone unknown'
  return (
    <span className={`rel-end ${end.hidden ? 'hidden' : ''} ${end.id === subjectId ? 'self' : ''}`}>
      {end.icon
        ? <Picture url={end.icon} mode={end.face ? 'face' : 'full'} face={end.face} fill={end.fill} className="rel-end-icon round" />
        : <span className="rel-end-icon round picture-empty" aria-hidden>{end.hidden ? '?' : (end.name || '?').slice(0, 1)}</span>}
      {path ? <Link to={path}>{name}</Link> : <span>{name}</span>}
    </span>
  )
}

/** A small mark for who added it: the DM (◆) or a player (●, with their name). */
export function CreatorMark({ rel }: { rel: Relationship }) {
  const { saga } = useSaga()
  const who = saga.members.find((m) => m.id === rel.created_by.member_id)?.display_name
  return rel.created_by.role === 'admin'
    ? <span className="creator-mark dm" title={`Added by the DM${who ? ` (${who})` : ''}`}>◆</span>
    : <span className="creator-mark player" title={`Added by ${who ?? 'a player'}`}>● {who}</span>
}

export function RevealMenu({ rel, onDone }: { rel: Relationship; onDone: () => void }) {
  const { sagaId, saga } = useSaga()
  const targets = saga.groups.filter((g) => g.id !== rel.group_id && g.key !== 'admins')
  if (!targets.length) return null
  return (
    <select className="small" value="" aria-label="Reveal to" title="Reveal: copy it into a group (what they now know)"
      onChange={(e) => e.target.value && void api.revealRelationship(sagaId, rel.id, Number(e.target.value)).then(onDone)}>
      <option value="">Reveal to…</option>
      {targets.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  )
}

export default function RelationshipsPanel({ subject }: { subject: Subject }) {
  const { sagaId, saga, isAdmin } = useSaga()
  const [list, setList] = useState<Relationship[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Relationship | null>(null)
  const [error, setError] = useState('')
  const canWrite = writableGroups(saga).length > 0
  const groupCount = new Set((list || []).map((r) => r.group_id)).size

  const load = useCallback(() => {
    api.relationships(sagaId, { resource_id: subject.id }).then(setList).catch((e: Error) => setError(e.message))
  }, [sagaId, subject.id])
  useEffect(load, [load])

  const remove = (rel: Relationship) => window.confirm('Delete this relationship?')
    && void api.deleteRelationship(sagaId, rel.id).then(load).catch((e: Error) => setError(e.message))

  return (
    <div className="rel-panel">
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      {list && list.length === 0 && !adding && <p className="muted small">No relationships yet.</p>}
      <ul className="rel-list">
        {(list || []).map((rel) => {
          const span = formatSpan(saga.calendar, rel.start, rel.end)
          return (
            <li key={rel.id} className="rel-row">
              <div className="rel-line">
                <RelationshipEnd end={rel.from} subjectId={subject.id} />
                <span className="rel-verb">— {rel.type.label} <span className="rel-arrow" aria-hidden>{rel.type.directed ? '→' : '↔'}</span></span>
                <RelationshipEnd end={rel.to} subjectId={subject.id} />
                <span className="spacer" />
                {rel.system
                  ? <span className="chip small" title="Made by the document: whoever reads it knows it">its document's</span>
                  : <>
                    {(isAdmin || groupCount > 1) && <span className="chip small" title="Who knows it">{groupLabel(saga, rel.group_id, rel.group_name)}</span>}
                    <CreatorMark rel={rel} />
                  </>}
                {isAdmin && rel.editable && <RevealMenu rel={rel} onDone={load} />}
                {rel.editable && <button className="small ghost" onClick={() => setEditing(rel)} aria-label="Edit" title="Edit">✎</button>}
                {rel.editable && <button className="small ghost danger" onClick={() => remove(rel)} aria-label="Delete" title="Delete">✕</button>}
              </div>
              {(span || rel.note) && (
                <div className="rel-sub muted small">
                  {span && <span>{span}</span>}
                  {rel.note && <span className="rel-note">“{rel.note}”</span>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {canWrite && (adding
        ? <RelationshipForm from={{ id: subject.id, name: subject.name, kind: subject.kind }} onDone={(made) => { setAdding(false); if (made) load() }} />
        : <button className="small" onClick={() => setAdding(true)}>＋ Relationship</button>)}
      <Modal open={editing !== null} title="Relationship" onClose={() => setEditing(null)}>
        {editing && <RelationshipForm existing={editing} onDone={(saved) => { setEditing(null); if (saved) load() }} />}
      </Modal>
    </div>
  )
}

/** A header button opening the resource's relationships (`compact`: its icon alone, plan 89). */
export function RelationshipsButton({ subject, compact = false }: { subject: Subject; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className={`small ${compact ? 'icon-tool' : ''}`} onClick={() => setOpen(true)} title="Relationships: who and what it's linked to"
        aria-label="Relationships"><span aria-hidden>⟷</span>{!compact && ' Relationships'}</button>
      <Modal open={open} wide title={`${subject.name}: relationships`} onClose={() => setOpen(false)}>
        {open && <RelationshipsPanel subject={subject} />}
      </Modal>
    </>
  )
}
