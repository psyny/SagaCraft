/**
 * The Spellbook tool (plan 122, /tools/spellbook): an account's spellbooks, each one a whole spellbook for one of
 * the person's characters (spells by class and book, the character's sheet, slots, casting with sigils). The spellbook
 * itself is the server's page (backend services/spellbook_page.py) in a sandboxed frame; what it keeps is saved to
 * the account as it changes (`spellbook/frame.ts`).
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Spellbook, Spellbooks } from '../api/types'
import Modal from '../components/Modal'
import { timeAgo } from '../components/timeAgo'
import { bookPage, listen, tell, type BookState } from '../spellbook/frame'

/** The account's spellbooks: open, new (declaring the books are owned), rename, duplicate, delete. */
export function SpellbooksPage() {
  const navigate = useNavigate()
  const [list, setList] = useState<Spellbooks | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [declared, setDeclared] = useState(false)
  const [renaming, setRenaming] = useState<Spellbook | null>(null)
  const [newName, setNewName] = useState('')
  const [deleting, setDeleting] = useState<Spellbook | null>(null)
  const load = () => api.spellbooks().then(setList).catch((e: Error) => setError(e.message))
  useEffect(() => { void load() }, [])
  // Declared once, when the account made its first spellbook
  const owned = Boolean(list?.spellbooks.length)
  const run = (action: () => Promise<unknown>) => { setError(''); return action().then(load).catch((e: Error) => setError(e.message)) }
  const create = () => {
    setError('')
    api.createSpellbook({ name: name.trim(), declared: declared || owned })
      .then((book) => navigate(`/tools/spellbook/${book.id}`)).catch((e: Error) => setError(e.message))
  }

  if (!list) return <div className="page-message">{error || 'Loading…'}</div>
  return (
    <div className="page spellbooks-page">
      <header className="page-header">
        <div className="row">
          <Link to="/" className="ghost">← Home</Link>
          <h1>Spellbooks</h1>
        </div>
      </header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <form className="panel spellbook-new" onSubmit={(e) => { e.preventDefault(); create() }}>
        <label>New spellbook
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Its name (your character's, say)" maxLength={80} />
        </label>
        {!owned && (
          <label className="check">
            <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} /> {list.declaration}
          </label>
        )}
        <button className="primary" disabled={!name.trim() || !(declared || owned)}>Create</button>
      </form>
      {list.spellbooks.length === 0
        ? <p className="muted">No spellbooks yet. A spellbook holds one character's spells: what it knows and prepares, its slots, and its sigils.</p>
        : (
          <ul className="spellbook-list">
            {list.spellbooks.map((book) => (
              <li key={book.id} className="panel spellbook-row">
                <Link to={`/tools/spellbook/${book.id}`} className="spellbook-open">
                  <strong>{book.name}</strong>
                  <span className="muted small">{[book.character, `changed ${timeAgo(book.updated_at)}`].filter(Boolean).join(' · ')}</span>
                </Link>
                <button className="small" onClick={() => { setRenaming(book); setNewName(book.name) }}>Rename</button>
                <button className="small" title="A copy, to change freely"
                  onClick={() => run(() => api.createSpellbook({ name: `${book.name} (copy)`.slice(0, 80), declared: true, copy_of: book.id }))}>Duplicate</button>
                <button className="small danger" onClick={() => setDeleting(book)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      <Modal open={Boolean(renaming)} title="Rename the spellbook" onClose={() => setRenaming(null)}>
        <form className="form" onSubmit={(e) => {
          e.preventDefault()
          const book = renaming!
          setRenaming(null)
          void run(() => api.updateSpellbook(book.id, { name: newName.trim() }))
        }}>
          <label>Name <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} /></label>
          <button className="primary" disabled={!newName.trim()}>Save</button>
        </form>
      </Modal>
      <Modal open={Boolean(deleting)} title={`Delete ${deleting?.name ?? ''}?`} onClose={() => setDeleting(null)}>
        <p>The spellbook and everything set up in it are deleted. This can't be undone.</p>
        <div className="row">
          <button className="danger" onClick={() => { const book = deleting!; setDeleting(null); void run(() => api.deleteSpellbook(book.id)) }}>Delete</button>
          <button className="ghost" onClick={() => setDeleting(null)}>Cancel</button>
        </div>
      </Modal>
    </div>
  )
}

const SAVE_AFTER = 900

/** One spellbook, open: the spellbook's page filling the window, saved as it changes. */
export function SpellbookPage() {
  const id = Number(useParams().bookId)
  const [book, setBook] = useState<Spellbook | null>(null)
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState<'saved' | 'saving' | 'failed'>('saved')
  const frame = useRef<HTMLIFrameElement>(null)
  const state = useRef<BookState>({})
  const dirty = useRef(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    let live = true
    let url = ''
    Promise.all([api.spellbook(id), api.spellbooks()])
      .then(async ([found, list]) => {
        const page = await bookPage(list.page)
        if (!live) return
        state.current = found.data ?? {}
        url = URL.createObjectURL(page)
        setBook(found)
        setSrc(url)
      })
      .catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [id])

  useEffect(() => {
    const save = () => {
      timer.current = null
      if (!dirty.current) return
      dirty.current = false
      setSaving('saving')
      api.updateSpellbook(id, { data: state.current })
        .then(() => setSaving(dirty.current ? 'saving' : 'saved'))
        .catch((e: Error) => { setSaving('failed'); setError(e.message) })
    }
    const stop = listen(() => frame.current?.contentWindow, (message) => {
      // (the page starts again when a saved state is loaded into it: it gets what it just kept)
      if (message.type === 'sc.ready') tell(frame.current?.contentWindow, { type: 'sc.boot', mode: 'book', state: state.current })
      if (message.type === 'sc.state') {
        state.current = message.state
        dirty.current = true
        setSaving('saving')
        if (timer.current !== null) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(save, SAVE_AFTER)
      }
    })
    return () => {
      stop()
      if (timer.current !== null) window.clearTimeout(timer.current)
      save() // leaving: what wasn't saved yet
    }
  }, [id])

  if (!book || !src) return <div className="page-message">{error || 'Opening the spellbook…'}</div>
  return (
    <div className="spellbook-page">
      <header className="spellbook-bar">
        <Link to="/tools/spellbook" className="ghost">← Spellbooks</Link>
        <strong>{book.name}</strong>
        <span className={`muted small spellbook-saving ${saving}`} role="status">
          {{ saved: 'Saved', saving: 'Saving…', failed: 'Not saved' }[saving]}
        </span>
        {error && <span className="error small" onClick={() => setError('')}>{error}</span>}
      </header>
      <iframe ref={frame} className="spellbook-frame" title={book.name} src={src} sandbox="allow-scripts allow-downloads allow-modals" />
    </div>
  )
}
