/**
 * The document viewer (plan 88): a window over nearly the whole screen. On its left a tray:
 * - **Index**: the text pages' headings (# to ###), by level; without any, the pages;
 * - **Bookmarks**: the member's and those shared with them, by page (text passages, picture regions), and who sees
 *   theirs;
 * - **Citations**: each resource the document cites, opening to every place it's cited.
 * Everything there takes you to its place (its page, scrolled to, flashed). In the middle, on top, the page controls
 * (← page n of m →, zoom, Fit); under them the page: a text page as it reads (citations open their resource; select a
 * passage to bookmark it), a picture page (Mark a region: drag on it). Its writers get Edit.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { api } from '../../api'
import { apiUrl } from '../../api/client'
import type { Bookmark, DocumentPage, Resource, Visibility } from '../../api/types'
import Modal from '../../components/Modal'
import ResourceView, { type ResourceTarget } from '../../components/ResourceView'
import VisibilityPicker from '../../components/VisibilityPicker'
import { useSaga } from '../SagaContext'
import { useCitables } from './citables'
import MarkdownPage, { CitableIcon, type Focus, type FocusTarget, type Highlight, type TextAnchor } from './MarkdownPage'
import { citations, headings, pageLabel, pageMarkdown } from './markdown'

type Tab = 'index' | 'bookmarks' | 'citations'
type Region = { x: number; y: number; w: number; h: number }

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2]

interface Props {
  document: Resource
  pages: DocumentPage[]
  open: boolean
  onClose: () => void
  /** Its writers: to the document's page. */
  onEdit?: () => void
  /** The page to open on. */
  startPage?: number
}

export default function DocumentViewer({ document: doc, pages, open, onClose, onEdit, startPage = 0 }: Props) {
  const { sagaId, saga, ruleset } = useSaga()
  const [index, setIndex] = useState(startPage)
  const [tab, setTab] = useState<Tab>('index')
  const [zoom, setZoom] = useState(1)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [marks, setMarks] = useState<Bookmark[]>([])
  const [sharing, setSharing] = useState<Visibility>({ groups: [], members: [] })
  const [selection, setSelection] = useState<{ anchor: TextAnchor; rect: DOMRect } | null>(null)
  const [marking, setMarking] = useState(false)
  const [opened, setOpened] = useState<ResourceTarget | null>(null)
  const [openCitation, setOpenCitation] = useState<number | null>(null)
  const [error, setError] = useState('')
  const citables = useCitables(sagaId, ruleset)
  const writer = saga.me.role === 'admin' || saga.me.role === 'player'
  const nonce = useRef(0)

  const load = useCallback(() => {
    api.bookmarks(sagaId, doc.id).then((r) => { setMarks(r.bookmarks); setSharing(r.sharing) }).catch(() => undefined)
  }, [sagaId, doc.id])
  useEffect(() => { if (open) load() }, [open, load])
  useEffect(() => { setIndex(Math.min(startPage, Math.max(0, pages.length - 1))) }, [doc.id, startPage]) // eslint-disable-line react-hooks/exhaustive-deps

  const page = pages[Math.min(index, Math.max(0, pages.length - 1))]
  const outline = useMemo(() => headings(pages), [pages])
  const cited = useMemo(() => citations(pages), [pages])
  const go = (to: number, then?: FocusTarget) => {
    setSelection(null)
    setMarking(false)
    setIndex(Math.max(0, Math.min(pages.length - 1, to)))
    nonce.current += 1
    setFocus(then ? { ...then, nonce: nonce.current } : null)
  }
  // ← → turn the pages (not while typing)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'ArrowRight') go(index + 1)
      if (e.key === 'ArrowLeft') go(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const add = async (body: Parameters<typeof api.addBookmark>[2]) => {
    try {
      const made = await api.addBookmark(sagaId, doc.id, body)
      setMarks((m) => [...m, made])
      setTab('bookmarks')
    } catch (e) { setError((e as Error).message) }
  }
  const remove = async (mark: Bookmark) => {
    try {
      await api.deleteBookmark(sagaId, mark.id)
      setMarks((m) => m.filter((x) => x.id !== mark.id))
    } catch (e) { setError((e as Error).message) }
  }
  const share = async (visibility: Visibility) => {
    setSharing(visibility)
    try { setSharing((await api.shareBookmarks(sagaId, doc.id, visibility)).sharing) } catch (e) { setError((e as Error).message) }
  }

  const pageMarks = marks.filter((m) => m.page_id === page?.id)
  const textMarks: Highlight[] = pageMarks.filter((m) => m.kind === 'text').map((m) => ({ ...(m.anchor as TextAnchor), id: m.id, color: m.color }))
  const regions = pageMarks.filter((m) => m.kind === 'region')
  const citable = (id: number) => citables.find((c) => c.id === id)

  return (
    <Modal open={open} full title={doc.name ?? '???'} onClose={onClose} className="doc-viewer-modal"
      actions={onEdit ? <button className="small" onClick={onEdit}>✎ Edit</button> : undefined}>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <div className="doc-viewer">
        <aside className="doc-tray" aria-label="Document tray">
          <div className="tool-tabs doc-tray-tabs" role="tablist">
            {([['index', 'Index'], ['bookmarks', `Bookmarks${marks.length ? ` ${marks.length}` : ''}`], ['citations', `Citations${cited.length ? ` ${cited.length}` : ''}`]] as [Tab, string][]).map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} className={`tool-tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{label}</button>
            ))}
          </div>
          <div className="doc-tray-body">
            {tab === 'index' && (outline.length ? (
              <ol className="doc-index">
                {outline.map((h, i) => (
                  <li key={i} className={`doc-index-item level-${h.level} ${h.page === index ? 'here' : ''}`}>
                    <button onClick={() => go(h.page, { kind: 'heading', n: h.n })}>{h.text}</button>
                    {pages.length > 1 && <span className="muted small">{h.page + 1}</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="doc-index">
                {pages.map((p, i) => (
                  <li key={p.id} className={`doc-index-item ${i === index ? 'here' : ''}`}>
                    <button onClick={() => go(i)}>{pageLabel(p)}</button><span className="muted small">{i + 1}</span>
                  </li>
                ))}
              </ol>
            ))}
            {tab === 'bookmarks' && (
              <div className="doc-bookmarks">
                {marks.length === 0 && <p className="muted small">No bookmarks yet. Select a passage of a text page to bookmark it; on a picture page, mark a region.</p>}
                {pages.map((p, i) => {
                  const mine = marks.filter((m) => m.page_id === p.id)
                  if (!mine.length) return null
                  return (
                    <section key={p.id} className="doc-bookmark-page">
                      <h4 className="muted small">Page {i + 1} · {pageLabel(p)}</h4>
                      {mine.map((m) => (
                        <div key={m.id} className="doc-bookmark" style={m.color ? { borderLeftColor: m.color } : undefined}>
                          <button className="doc-bookmark-go" onClick={() => go(i, { kind: 'bookmark', id: m.id })}>
                            {m.kind === 'text' ? `“${(m.anchor as TextAnchor).quote.slice(0, 90)}${(m.anchor as TextAnchor).quote.length > 90 ? '…' : ''}”` : '▭ A region of the picture'}
                            {m.note && <span className="muted small"> · {m.note}</span>}
                          </button>
                          {!m.mine && <span className="chip small">{m.member_name}</span>}
                          {(m.mine || saga.me.role === 'admin') && <button className="small ghost danger" aria-label="Delete the bookmark" onClick={() => void remove(m)}>✕</button>}
                        </div>
                      ))}
                    </section>
                  )
                })}
                {writer && (
                  <div className="doc-bookmark-share">
                    <span className="field-label">Who sees my bookmarks here</span>
                    <VisibilityPicker value={sharing} groups={saga.groups.filter((g) => g.key !== 'admins')} members={saga.members.filter((m) => m.id !== saga.me.member_id)}
                      onChange={(v) => void share(v)} title="Who sees my bookmarks" emptyLabel="Only me (and the DM)" />
                  </div>
                )}
              </div>
            )}
            {tab === 'citations' && (
              <ul className="doc-citations">
                {cited.length === 0 && <p className="muted small">Nothing cited. Writers cite characters, places and documents with @.</p>}
                {cited.map((c) => {
                  const known = citable(c.id)
                  const expanded = openCitation === c.id
                  return (
                    <li key={c.id} className="doc-citation">
                      <div className="doc-citation-head">
                        <button className="doc-citation-toggle" aria-expanded={expanded} onClick={() => setOpenCitation(expanded ? null : c.id)}>{expanded ? '▾' : '▸'}</button>
                        {known && <CitableIcon item={known} />}
                        <button className="doc-citation-name" disabled={!known} onClick={() => known && setOpened({ id: c.id, kind: known.kind })}>{known?.name ?? c.name}</button>
                        <span className="muted small">{c.places.length}</span>
                      </div>
                      {expanded && (
                        <ol className="doc-citation-places">
                          {c.places.map((place, k) => (
                            <li key={k}><button onClick={() => go(place.page, { kind: 'citation', id: c.id, n: place.n })}>
                              <span className="muted small">p. {place.page + 1}</span> {place.snippet}
                            </button></li>
                          ))}
                        </ol>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
        <section className="doc-stage">
          <div className="doc-controls" role="toolbar" aria-label="Page controls">
            <button className="small" disabled={index <= 0} onClick={() => go(index - 1)} aria-label="Previous page">←</button>
            <span className="muted small doc-page-of">Page {pages.length ? index + 1 : 0} of {pages.length}</span>
            <button className="small" disabled={index >= pages.length - 1} onClick={() => go(index + 1)} aria-label="Next page">→</button>
            <span className="doc-controls-sep" />
            <button className="small" aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])}>−</button>
            <span className="muted small doc-zoom">{Math.round(zoom * 100)}%</span>
            <button className="small" aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])}>＋</button>
            <button className="small" onClick={() => setZoom(1)} title="As wide as the window">Fit</button>
            {page?.kind === 'image' && writer && (
              <button className={`small ${marking ? 'primary' : ''}`} onClick={() => setMarking(!marking)} aria-pressed={marking}>▭ Mark a region</button>
            )}
          </div>
          <div className="doc-sheet-scroll">
            {!page ? <p className="muted doc-empty">No pages yet.</p> : (
              <div className={`doc-sheet kind-${page.kind}`} style={{ ['--zoom' as string]: zoom }}>
                {page.kind === 'text' ? (
                  <MarkdownPage key={page.id} markdown={pageMarkdown(page)} marks={textMarks} focus={focus} documentId={doc.id}
                    onCitation={(id) => { const c = citable(id); if (c) setOpened({ id, kind: c.kind }) }}
                    onSelect={writer ? setSelection : undefined} />
                ) : (
                  <PicturePage page={page} regions={regions} marking={marking} focusId={focus?.kind === 'bookmark' ? focus.id : null}
                    onMark={(region) => { setMarking(false); void add({ page_id: page.id, kind: 'region', anchor: region }) }} />
                )}
              </div>
            )}
          </div>
          {selection && page?.kind === 'text' && (
            <button className="primary small doc-bookmark-this" style={{ left: selection.rect.left + selection.rect.width / 2, top: selection.rect.top - 40 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { const anchor = selection.anchor; setSelection(null); window.getSelection()?.removeAllRanges(); void add({ page_id: page.id, kind: 'text', anchor }) }}>
              🔖 Bookmark
            </button>
          )}
        </section>
      </div>
      {opened && <ResourceView target={opened} onClose={() => setOpened(null)} />}
    </Modal>
  )
}

/** A picture page: the picture as wide as the zoom says, its regions' bookmarks over it; marking: drag a region. */
function PicturePage({ page, regions, marking, focusId, onMark }: {
  page: DocumentPage; regions: Bookmark[]; marking: boolean; focusId: number | null; onMark: (region: Region) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const at = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))), y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))) }
  }
  const rect = drag && { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) }
  return (
    <div ref={box} className={`doc-picture-box ${marking ? 'marking' : ''}`}
      onPointerDown={marking ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }) } : undefined}
      onPointerMove={drag ? (e) => { const p = at(e); setDrag({ ...drag, x1: p.x, y1: p.y }) } : undefined}
      onPointerUp={drag ? () => { if (rect && rect.w > 0.01 && rect.h > 0.01) onMark(rect); setDrag(null) } : undefined}>
      {page.image?.url ? <img className="doc-picture" src={apiUrl(page.image.url)} alt={page.title || 'A picture page'} draggable={false} /> : <p className="muted">No picture.</p>}
      {regions.map((m) => {
        const r = m.anchor as Region
        return <span key={m.id} className={`doc-region ${focusId === m.id ? 'flash' : ''}`} title={m.note || m.member_name || 'Bookmark'}
          style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, ...(m.color ? { borderColor: m.color } : {}) }} />
      })}
      {rect && <span className="doc-region drawing" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }} />}
    </div>
  )
}
