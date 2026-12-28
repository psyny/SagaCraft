/**
 * A document's page. Its writers (the DM; plan 88: a player's own documents too) write it here: the pages on the left
 * (named by their first heading), the page in the middle written in place (Markdown: headings, emphasis, lists,
 * citations with @; it saves by itself), picture pages, reordering and deleting; its main subject (About…); the DM its
 * details (title, icon, tags, who sees it) and folder; a player their own's title and sharing. **Read** opens the
 * viewer. Its readers get the viewer (plan 88: index, bookmarks, citations). See docs/concepts/rulesets.md
 * ("Documents").
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { apiUrl } from '../../api/client'
import type { DocumentPage as Page, Resource, ResourceFolder } from '../../api/types'
import ImageUploader from '../../components/imageEditor/ImageUploader'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import ResourceIcon from '../../components/ResourceIcon'
import ResourcePicker from '../../components/ResourcePicker'
import CharacterForm from '../CharacterForm'
import { citablesChanged } from '../documents/citables'
import DocumentViewer from '../documents/DocumentViewer'
import MarkdownPage from '../documents/MarkdownPage'
import { pageLabel, pageMarkdown } from '../documents/markdown'
import { RelationshipsButton } from './RelationshipsPanel'
import { FolderSelect } from './Folders'
import { useSaga } from '../SagaContext'

/** The document's pages attribute (whatever the template calls it). */
export function pagesKey(attributes: { key: string; type: string }[]): string | null {
  return attributes.find((a) => a.type === 'pages')?.key ?? null
}

const newId = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

/** Plan 88: what a document is about (its main subject: a character, a location, an item); its writers pick it. */
export function SubjectChip({ resource, editable, onChange }: { resource: Resource; editable: boolean; onChange: (r: Resource) => void }) {
  const { sagaId } = useSaga()
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const subject = resource.subject
  const set = async (id: number | null) => {
    try { onChange(await api.updateResource(sagaId, resource.id, { subject_id: id })) } catch (e) { setError((e as Error).message) }
  }
  if (!subject && !editable) return null
  return (
    <span className="subject-chip" title="Its main subject">
      {subject ? (
        <>
          <span className="muted small">About</span>
          {subject.icon ? <Picture url={subject.icon} mode={subject.face ? 'face' : 'full'} face={subject.face} fill={subject.fill} className="rel-end-icon round" />
            : <span className="rel-end-icon round picture-empty" aria-hidden>{(subject.name || '?').slice(0, 1)}</span>}
          <strong>{subject.name ?? '???'}</strong>
          {editable && <button className="small ghost" aria-label="Change what it's about" onClick={() => setPicking(true)}>✎</button>}
          {editable && <button className="small ghost" aria-label="No subject" onClick={() => void set(null)}>✕</button>}
        </>
      ) : <button className="small" onClick={() => setPicking(true)}>＋ About…</button>}
      {error && <span className="error small" onClick={() => setError('')}>{error}</span>}
      <ResourcePicker open={picking} title="What is it about?" kinds={['character', 'location', 'item']} multiple={false}
        onClose={() => setPicking(false)} onPick={([id]) => id !== undefined && void set(id)} />
    </span>
  )
}

export default function DocumentPage() {
  const { sagaId, isAdmin, ruleset, saga } = useSaga()
  const { documentId } = useParams()
  const id = Number(documentId)
  const navigate = useNavigate()
  const [resource, setResource] = useState<Resource | null>(null)
  const [index, setIndex] = useState(0)
  const [tab, setTab] = useState<'pages' | 'details'>('pages')
  const [uploading, setUploading] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [folders, setFolders] = useState<ResourceFolder[]>([])
  const latest = useRef<Resource | null>(null)
  latest.current = resource

  const load = useCallback(() => {
    api.resource(sagaId, id).then(setResource).catch((e: Error) => setError(e.message))
    api.folders(sagaId).then(setFolders).catch(() => undefined)
  }, [sagaId, id])
  useEffect(load, [load])

  if (!resource) return <div className="page-message">{error || 'Loading…'}</div>
  const key = pagesKey(ruleset.kinds.document?.types[resource.type]?.attributes || [])
  const pages = ((key && resource.attributes[key]) as Page[] | undefined) || []
  const writer = key !== null && resource.editable.includes(key)
  const folder = folders.find((f) => f.id === resource.folder_id)
  const back = `/s/${sagaId}/lore/documents${folder ? `?folder=${folder.id}` : ''}`

  // Its readers: the viewer
  if (!writer) {
    return (
      <div className="page document-page">
        <DocumentViewer open document={resource} pages={pages} onClose={() => navigate(back)} />
      </div>
    )
  }

  // (from the latest pages: a save may land while another page is being written)
  const savePages = async (change: (pages: Page[]) => Page[], focus?: number) => {
    const now = latest.current
    if (!key || !now) return
    setError('')
    try {
      const current = ((now.attributes[key] as Page[] | undefined) || [])
      // Pictures go as files (the server signs their URLs again)
      const body = change(current).map((p) => (p.kind === 'image' && p.image ? { ...p, image: { file_id: p.image.file_id, face: p.image.face, fill: p.image.fill } } : p))
      const saved = await api.updateResource(sagaId, now.id, { attributes: { [key]: body } })
      latest.current = saved
      setResource(saved)
      if (focus !== undefined) setIndex(focus)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const at = Math.min(index, Math.max(0, pages.length - 1))
  const page = pages[at]
  const move = (delta: number) => {
    const to = at + delta
    if (!page || to < 0 || to >= pages.length) return
    void savePages((list) => {
      const next = list.filter((p) => p.id !== page.id)
      next.splice(to, 0, page)
      return next
    }, to)
  }
  const add = (made: Page) => void savePages((list) => [...list.slice(0, at + 1), made, ...list.slice(at + 1)], pages.length ? at + 1 : 0)
  const players = saga.groups.find((g) => g.key === 'players')
  const shared = Boolean(players && resource.sharing?.groups.includes(players.id))
  const share = async (on: boolean) => {
    if (!players) return
    try { setResource(await api.updateResource(sagaId, resource.id, { visibility: { groups: on ? [players.id] : [], members: resource.sharing?.members ?? [] } })) }
    catch (e) { setError((e as Error).message) }
  }
  const rename = async (name: string) => {
    if (!name.trim() || name === resource.name) return
    try { setResource(await api.updateResource(sagaId, resource.id, { attributes: { name: name.trim() } })); citablesChanged(sagaId) }
    catch (e) { setError((e as Error).message) }
  }
  const remove = async () => {
    if (!window.confirm(`Delete "${resource.name}"?`)) return
    try { await api.deleteResource(sagaId, resource.id); citablesChanged(sagaId); navigate(back) } catch (e) { setError((e as Error).message) }
  }

  return (
    <div className="page page-full document-page">
      <header className="location-header">
        <Link to={back} className="muted small">← {folder ? folder.name : 'Documents'}</Link>
        <h1><ResourceIcon resource={resource} className="title-icon round" />{' '}
          {isAdmin ? resource.name : <input className="title-input" defaultValue={resource.name} key={resource.name} aria-label="Title" maxLength={200}
            onBlur={(e) => void rename(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />}
        </h1>
        <SubjectChip resource={resource} editable onChange={setResource} />
        <span className="spacer" />
        <button className="small primary" onClick={() => setReading(true)} title="The viewer: index, bookmarks, citations">📖 Read</button>
        <RelationshipsButton subject={{ id: resource.id, name: resource.name, kind: 'document' }} />
        {isAdmin && <FolderSelect kind="document" resource={resource} onFiled={(r) => { setResource(r); load() }} onError={setError} />}
        {!isAdmin && resource.sharing && players && (
          <label className="check small" title="Your document: the players read it when it's shared"><input type="checkbox" checked={shared}
            onChange={(e) => void share(e.target.checked)} /> Shared with the players</label>
        )}
        {!isAdmin && resource.deletable && <button className="small ghost danger" onClick={() => void remove()}>Delete</button>}
        {isAdmin && (
          <div className="tool-tabs section-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'pages'} className={`tool-tab ${tab === 'pages' ? 'on' : ''}`} onClick={() => setTab('pages')}>Pages</button>
            <button role="tab" aria-selected={tab === 'details'} className={`tool-tab ${tab === 'details' ? 'on' : ''}`} onClick={() => setTab('details')}>Details</button>
          </div>
        )}
      </header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      {tab === 'details' && isAdmin ? (
        <div className="doc-details">
          <CharacterForm key={resource.updated_at ?? resource.id} resource={resource} kind="document" onDone={(saved) => {
            citablesChanged(sagaId)
            if (!saved) navigate(`/s/${sagaId}/lore/documents`)
            else { setResource(saved); setTab('pages') }
          }} />
        </div>
      ) : (
        <div className="doc-layout writing">
          <aside className="doc-pages">
            {pages.map((p, i) => (
              <button key={p.id} className={`path-row ${i === at ? 'on' : ''}`} onClick={() => setIndex(i)}>
                <span className="muted small">{i + 1}</span>
                <span>{pageLabel(p)}</span>
                <span className="muted small">{p.kind === 'image' ? '🖼' : '¶'}</span>
              </button>
            ))}
            <div className="button-row">
              <button className="small" onClick={() => add({ id: newId(), kind: 'text', title: '', text: '' })}>＋ Text page</button>
              <button className="small" onClick={() => setUploading(true)}>＋ Picture page</button>
            </div>
          </aside>
          <section className="doc-main">
            {!page ? <p className="muted doc-empty">No pages yet: add a text page, or a picture.</p> : (
              <>
                <div className="doc-page-tools">
                  <span className="muted small">Page {at + 1} of {pages.length}</span>
                  <span className="spacer" />
                  <button className="small ghost" disabled={at === 0} onClick={() => move(-1)} aria-label="Move the page earlier">↑ Earlier</button>
                  <button className="small ghost" disabled={at >= pages.length - 1} onClick={() => move(1)} aria-label="Move the page later">↓ Later</button>
                  <button className="small ghost danger" onClick={() => window.confirm('Delete this page?')
                    && void savePages((list) => list.filter((p) => p.id !== page.id), Math.max(0, at - 1))}>Delete page</button>
                </div>
                {page.kind === 'text' ? (
                  <article className="doc-sheet kind-text">
                    <MarkdownPage key={page.id} markdown={pageMarkdown(page)} editable documentId={resource.id}
                      onChange={(text) => void savePages((list) => list.map((p) => (p.id === page.id ? { ...p, title: '', text } : p)))} />
                  </article>
                ) : (
                  <article className="doc-sheet kind-image">
                    {page.image?.url ? <img className="doc-picture" src={apiUrl(page.image.url)} alt={page.title || 'A picture page'} /> : <p className="muted">No picture.</p>}
                    <label className="doc-picture-title">Caption
                      <input key={`${page.id}-${page.title}`} defaultValue={page.title} placeholder="(none)"
                        onBlur={(e) => e.target.value !== page.title && void savePages((list) => list.map((p) => (p.id === page.id ? { ...p, title: e.target.value } : p)))} />
                    </label>
                  </article>
                )}
              </>
            )}
          </section>
        </div>
      )}
      <Modal open={uploading} wide title="Picture page" onClose={() => setUploading(false)}>
        {uploading && (
          <ImageUploader sagaId={sagaId} category="document" onCancel={() => setUploading(false)} onUploaded={(file) => {
            setUploading(false)
            add({ id: newId(), kind: 'image', title: '', image: { file_id: file.id, url: file.url, face: { x: 0.5, y: 0.5, size: 1 } } })
          }} />
        )}
      </Modal>
      {reading && <DocumentViewer open document={resource} pages={pages} startPage={at} onClose={() => setReading(false)} />}
    </div>
  )
}
