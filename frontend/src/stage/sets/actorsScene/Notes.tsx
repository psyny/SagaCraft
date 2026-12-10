/**
 * Plan 96: the Notes toolbar's content: the take's notes, the DM's only (players never get them). Their titles in a
 * list; a click opens one in place (the whole text, line breaks kept), with ✎ ▲ ▼ ✕. ＋ adds one. Editing: a title and
 * a text, Save (Ctrl+Enter) or Cancel (Esc).
 */
import { useState, type KeyboardEvent } from 'react'
import type { SceneCommands } from './commands'
import type { SceneTake } from './types'

const TITLE_MAX = 80
const TEXT_MAX = 5000

interface Draft { id: number | null; title: string; text: string }

function NoteForm({ draft, onChange, onSave, onCancel }: {
  draft: Draft
  onChange: (draft: Draft) => void
  onSave: () => void
  onCancel: () => void
}) {
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onCancel() }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSave() }
  }
  return (
    <div className="scene-note-form" onKeyDown={keys}>
      <input autoFocus aria-label="Title" placeholder="Title" maxLength={TITLE_MAX} value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })} />
      <textarea aria-label="Text" placeholder="What only you need to know…" rows={6} maxLength={TEXT_MAX} value={draft.text}
        onChange={(e) => onChange({ ...draft, text: e.target.value })} />
      <div className="button-row end">
        <button className="small ghost" onClick={onCancel}>Cancel</button>
        <button className="small primary" onClick={onSave} title="Ctrl+Enter">Save</button>
      </div>
    </div>
  )
}

export default function Notes({ take, commands }: { take: SceneTake; commands: SceneCommands }) {
  const [open, setOpen] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const notes = take.notes
  const save = () => {
    if (!draft) return
    const { id, title, text } = draft
    setDraft(null)
    if (id === null) void commands.addNote(title, text)
    else {
      setOpen(id)
      const note = notes.find((n) => n.id === id)
      if (note && (note.title !== title || note.text !== text)) void commands.updateNote(id, { title, text })
    }
  }
  const form = draft && <NoteForm draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} />
  return (
    <div className="scene-notes">
      <div className="scene-notes-head">
        <span className="scene-notes-name" title="Only you see these notes">Notes · {take.name}</span>
        <button className="small ghost" aria-label="Add a note" title="Add a note" onClick={() => { setDraft({ id: null, title: '', text: '' }); setOpen(null) }}>＋</button>
      </div>
      {draft?.id === null && form}
      {notes.length === 0 && !draft && <p className="muted small scene-notes-empty">No notes for this take.</p>}
      {notes.length > 0 && (
        <ul className="scene-note-list">
          {notes.map((n, i) => (
            <li key={n.id} className={open === n.id ? 'open' : ''}>
              {draft?.id === n.id ? form : (
                <>
                  <button className="scene-note-title" aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}>
                    {n.title}
                  </button>
                  {open === n.id && (
                    <div className="scene-note-body">
                      {n.text ? <p className="scene-note-text">{n.text}</p> : <p className="muted small">No text.</p>}
                      <div className="scene-note-actions">
                        <button className="small ghost" aria-label={`Edit ${n.title}`} title="Edit" onClick={() => setDraft({ id: n.id, title: n.title, text: n.text })}>✎</button>
                        <button className="small ghost" aria-label={`Move ${n.title} up`} disabled={i === 0} onClick={() => void commands.moveNote(n.id, -1)}>▲</button>
                        <button className="small ghost" aria-label={`Move ${n.title} down`} disabled={i === notes.length - 1} onClick={() => void commands.moveNote(n.id, 1)}>▼</button>
                        <button className="small ghost danger" aria-label={`Delete ${n.title}`} title="Delete"
                          onClick={() => { if (window.confirm(`Delete the note "${n.title}"?`)) void commands.deleteNote(n.id) }}>✕</button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
