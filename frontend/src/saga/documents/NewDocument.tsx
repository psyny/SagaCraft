import { useState } from 'react'
import { api } from '../../api'
import type { Resource } from '../../api/types'
import { useSaga } from '../SagaContext'
import { citablesChanged } from './citables'

/** Plan 88: a player's new document: its title, then its page (theirs to write). */
export default function NewDocument({ subjectId, onMade, onCancel }: { subjectId?: number; onMade: (made: Resource) => void; onCancel: () => void }) {
  const { sagaId, ruleset } = useSaga()
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const type = Object.keys(ruleset.kinds.document?.types || {})[0]
  const create = async () => {
    if (!title.trim() || !type) return
    try {
      const made = await api.createResource(sagaId, { kind: 'document', type, attributes: { name: title.trim() }, ...(subjectId ? { subject_id: subjectId } : {}) })
      citablesChanged(sagaId)
      onMade(made)
    } catch (e) { setError((e as Error).message) }
  }
  return (
    <form className="form new-document" onSubmit={(e) => { e.preventDefault(); void create() }}>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <label>Title<input autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Notes, a letter, a journal…" /></label>
      <p className="muted small">Yours to write: the DM reads it; share it with the players when you like.</p>
      <div className="button-row"><button type="button" className="ghost" onClick={onCancel}>Cancel</button><button className="primary" disabled={!title.trim()}>Create</button></div>
    </form>
  )
}

