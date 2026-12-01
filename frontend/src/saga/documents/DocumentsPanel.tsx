/**
 * A resource's documents (plan 88): those about it (their main subject: new, open, write, delete) and those citing it
 * (open). The Documents tab of a character's or item's editor; a location's Documents window.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import type { DocumentPage, Resource } from '../../api/types'
import Modal from '../../components/Modal'
import ResourceIcon from '../../components/ResourceIcon'
import { pagesKey } from '../lore/DocumentPage'
import NewDocument from './NewDocument'
import { useSaga } from '../SagaContext'
import { citablesChanged } from './citables'
import DocumentViewer from './DocumentViewer'
import { citations } from './markdown'

type Subject = { id: number; name: string; kind: string }

/** Pure: a subject's documents: about it, and (the others) citing it. */
export function documentsOf(docs: Resource[], subjectId: number, pagesOf: (r: Resource) => DocumentPage[]): { about: Resource[]; citing: Resource[] } {
  const about = docs.filter((d) => d.subject_id === subjectId)
  const citing = docs.filter((d) => d.subject_id !== subjectId && citations(pagesOf(d)).some((c) => c.id === subjectId))
  return { about, citing }
}

export default function DocumentsPanel({ subject }: { subject: Subject }) {
  const { sagaId, ruleset, saga, isAdmin } = useSaga()
  const navigate = useNavigate()
  const [docs, setDocs] = useState<Resource[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<Resource | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    api.resources(sagaId, 'document').then(setDocs).catch((e: Error) => setError(e.message))
  }, [sagaId])
  useEffect(load, [load])
  const keyOf = (r: Resource) => pagesKey(ruleset.kinds.document?.types[r.type]?.attributes || [])
  const pagesOf = (r: Resource) => { const key = keyOf(r); return ((key && r.attributes[key]) as DocumentPage[] | undefined) || [] }
  const writes = (r: Resource) => { const key = keyOf(r); return key !== null && r.editable.includes(key) }
  const { about, citing } = useMemo(() => documentsOf(docs || [], subject.id, pagesOf), [docs, subject.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const canCreate = isAdmin || saga.me.role === 'player'
  const open = (r: Resource) => navigate(`/s/${sagaId}/lore/documents/${r.id}`)
  const remove = async (r: Resource) => {
    if (!window.confirm(`Delete "${r.name}"?`)) return
    try { await api.deleteResource(sagaId, r.id); citablesChanged(sagaId); load() } catch (e) { setError((e as Error).message) }
  }
  const row = (r: Resource) => (
    <li key={r.id} className="doc-row">
      <button className="doc-row-open" onClick={() => setViewing(r)} title="Read it">
        <ResourceIcon resource={r} className="mini-pic round" /><span>{r.name ?? '???'}</span>
        <span className="muted small">{pagesOf(r).length} {pagesOf(r).length === 1 ? 'page' : 'pages'}</span>
      </button>
      {writes(r) && <button className="small ghost" aria-label={`Write ${r.name}`} title="Write it" onClick={() => open(r)}>✎</button>}
      {(isAdmin || r.deletable) && <button className="small ghost danger" aria-label={`Delete ${r.name}`} title="Delete it" onClick={() => void remove(r)}>✕</button>}
    </li>
  )
  return (
    <div className="documents-panel">
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <section>
        <h4>About {subject.name}</h4>
        {docs === null ? <p className="muted small">Loading…</p> : about.length === 0 && <p className="muted small">No documents about {subject.name} yet.</p>}
        <ul className="doc-rows">{about.map(row)}</ul>
        {canCreate && <button className="small" onClick={() => setCreating(true)}>＋ New document about {subject.name}</button>}
      </section>
      {citing.length > 0 && (
        <section>
          <h4>Cited in</h4>
          <ul className="doc-rows">{citing.map(row)}</ul>
        </section>
      )}
      <Modal open={creating} title={`A document about ${subject.name}`} onClose={() => setCreating(false)}>
        {creating && <NewDocument subjectId={subject.id} onCancel={() => setCreating(false)} onMade={(made) => { setCreating(false); open(made) }} />}
      </Modal>
      {viewing && <DocumentViewer open document={viewing} pages={pagesOf(viewing)} onClose={() => setViewing(null)}
        onEdit={writes(viewing) ? () => open(viewing) : undefined} />}
    </div>
  )
}

/** A header button opening a resource's documents (a location's page; `compact`: its icon alone, a sheet's window). */
export function DocumentsButton({ subject, compact = false }: { subject: Subject; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className={`small ${compact ? 'icon-tool' : ''}`} onClick={() => setOpen(true)} title="Documents about it, and citing it"
        aria-label="Documents"><span aria-hidden>📜</span>{!compact && ' Documents'}</button>
      <Modal open={open} wide title={`${subject.name}: documents`} onClose={() => setOpen(false)}>
        {open && <DocumentsPanel subject={subject} />}
      </Modal>
    </>
  )
}
