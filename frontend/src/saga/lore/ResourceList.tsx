/**
 * The Items and Documents tabs: every resource of the kind this member may see, as cards (icon, name, its
 * category, tags). Search by name, filter by category (the Saga template's types) and by the DM's tags.
 * The DM makes new ones (an item picks its type). Both are filed in folders (sidebar, ?folder=: Folders.tsx).
 * Plan 88: documents are also listed by what they're about (By entity, ?about=); a document's card opens the viewer
 * (its writers: ✎ to write it); players write documents too (their own: New document asks only its title).
 * See docs/concepts/rulesets.md.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import type { Resource } from '../../api/types'
import { DRAG_TYPE, FolderLayout, useFolders } from './Folders'
import Modal from '../../components/Modal'
import ResourceIcon from '../../components/ResourceIcon'
import CharacterForm from '../CharacterForm'
import { useSaga } from '../SagaContext'
import { citablesChanged } from '../documents/citables'
import DocumentViewer from '../documents/DocumentViewer'
import NewDocument from '../documents/NewDocument'
import { pagesKey } from './DocumentPage'
import type { DocumentPage } from '../../api/types'

const TEXT: Record<string, { title: string; one: string; blurb: string; empty: string; none: string }> = {
  item: { title: 'Items', one: 'item', blurb: 'Weapons, armor, potions, keys, treasure: each with its type\'s variables.',
    empty: 'No items yet: make the first ones, then put them in inventories or on maps.', none: 'No items shared with you yet.' },
  document: { title: 'Documents', one: 'document', blurb: 'Letters, books, handouts, maps on paper: pages of text or pictures.',
    empty: 'No documents yet: write a letter, upload a handout.', none: 'No documents shared with you yet.' },
}

/** Resources matching a search, a category and every picked tag. */
export function filterResources(list: Resource[], query: string, type: string | null, tags: string[]): Resource[] {
  const q = query.trim().toLowerCase()
  return list.filter((r) => (!q || (r.name || '').toLowerCase().includes(q))
    && (!type || r.type === type)
    && tags.every((t) => (r.tags || []).some((x) => x.toLowerCase() === t.toLowerCase())))
}

export default function ResourceList({ kind }: { kind: 'item' | 'document' }) {
  const { sagaId, isAdmin, ruleset, saga } = useSaga()
  const navigate = useNavigate()
  const text = TEXT[kind]
  const types = ruleset.kinds[kind]?.types || {}
  const [list, setList] = useState<Resource[] | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [type, setType] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<Resource | null>(null)
  const [error, setError] = useState('')
  const folderState = useFolders(kind)
  const { pick } = folderState

  const load = useCallback(() => {
    api.resources(sagaId, kind).then(setList).catch((e: Error) => setError(e.message))
  }, [sagaId, kind])
  useEffect(() => {
    load()
    api.tags(sagaId, kind).then(setTags).catch(() => undefined)
  }, [load, sagaId, kind])

  const matching = useMemo(() => filterResources(list || [], query, type, picked), [list, query, type, picked])
  const path = kind === 'item' ? 'items' : 'lore/documents'
  // Plan 88: players write documents too (their own)
  const canCreate = isAdmin || (kind === 'document' && saga.me.role === 'player')
  const pagesOf = (r: Resource) => {
    const key = pagesKey(ruleset.kinds.document?.types[r.type]?.attributes || [])
    return ((key && r.attributes[key]) as DocumentPage[] | undefined) || []
  }
  const writes = (r: Resource) => {
    const key = pagesKey(ruleset.kinds.document?.types[r.type]?.attributes || [])
    return key !== null && r.editable.includes(key)
  }
  if (!Object.keys(types).length) return <div className="page-message">This Saga's template has no {text.title.toLowerCase()}.</div>

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>{text.title}</h1>
          <p className="muted small">{text.blurb}</p>
        </div>
        {canCreate && <button className="primary" onClick={() => setCreating(true)}>＋ New {text.one}</button>}
      </header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <div className="list-filters">
        <input placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${text.title.toLowerCase()}`} />
        {Object.keys(types).length > 1 && (
          <div className="chips">
            {Object.entries(types).map(([key, t]) => (
              <button key={key} type="button" className={`chip ${type === key ? 'on' : ''}`} onClick={() => setType(type === key ? null : key)}>{t.plural || t.name}</button>
            ))}
          </div>
        )}
        {tags.length > 0 && (
          <div className="chips">
            {tags.map((t) => {
              const on = picked.includes(t)
              return <button key={t} type="button" className={`chip ${on ? 'on' : ''}`} onClick={() => setPicked(on ? picked.filter((x) => x !== t) : [...picked, t])}>#{t}</button>
            })}
          </div>
        )}
      </div>
      {list && list.length === 0 && <p className="muted">{isAdmin ? text.empty : text.none}</p>}
      {list && list.length > 0 && matching.length === 0 && <p className="muted">Nothing matches.</p>}
      <FolderLayout kind={kind} folders={folderState} matching={matching} total={list?.length ?? 0} cards={cards} onChanged={load}
        onError={setError} emptyHint={`Empty: drag ${text.title.toLowerCase()} here, or make a new one.`} byEntity={kind === 'document'} />
      <Modal open={creating} full={kind === 'item'} title={`New ${text.one}`} onClose={() => setCreating(false)}>
        {creating && (isAdmin ? (
          <CharacterForm kind={kind} tabbed={kind === 'item'} typeKey={type ?? undefined} folderId={typeof pick === 'number' ? pick : null} onDone={(made) => {
            setCreating(false)
            if (made) { citablesChanged(sagaId); navigate(`/s/${sagaId}/${path}/${made.id}`) }
          }} />
        ) : <NewDocument onCancel={() => setCreating(false)} onMade={(made) => { setCreating(false); navigate(`/s/${sagaId}/${path}/${made.id}`) }} />)}
      </Modal>
      {viewing && <DocumentViewer open document={viewing} pages={pagesOf(viewing)} onClose={() => setViewing(null)}
        onEdit={writes(viewing) ? () => navigate(`/s/${sagaId}/${path}/${viewing.id}`) : undefined} />}
    </div>
  )

  function cards(items: Resource[]) {
    return (
      <div className="location-grid">
        {items.map((r) => (
          <button key={r.id} className="location-card" onClick={() => (kind === 'document' ? setViewing(r) : navigate(`/s/${sagaId}/${path}/${r.id}`))}
            draggable={isAdmin} onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_TYPE, JSON.stringify([r.id]))
              e.dataTransfer.effectAllowed = 'move'
            }}>
            {kind === 'document' && writes(r) && (
              <span role="link" tabIndex={0} className="card-edit" title="Write it" aria-label={`Write ${r.name}`}
                onClick={(e) => { e.stopPropagation(); navigate(`/s/${sagaId}/${path}/${r.id}`) }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); navigate(`/s/${sagaId}/${path}/${r.id}`) } }}>✎</span>
            )}
            <ResourceIcon resource={r} className="location-icon round" />
            <span className="location-card-body">
              <strong>{r.name ?? '???'}</strong>
              <span className="muted small">{types[r.type]?.name ?? r.type}
                {kind === 'document' && Array.isArray(r.attributes.pages) ? ` · ${(r.attributes.pages as unknown[]).length} pages` : ''}
                {kind === 'document' && r.subject ? ` · about ${r.subject.name ?? '???'}` : ''}</span>
              {r.tags && r.tags.length > 0 && <span className="chips small">{r.tags.map((t) => <span key={t} className="chip">{t}</span>)}</span>}
            </span>
          </button>
        ))}
      </div>
    )
  }
}
