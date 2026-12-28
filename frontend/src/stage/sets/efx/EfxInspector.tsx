/** Build: an EFX Set's settings: its name, who sees it, and the Stage's environment (shared by all its EFX Sets). */
import { EchoSelect } from '../../../components/EchoControls'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../../api'
import type { Environment } from '../../../api/types'
import VisibilityPicker from '../../../components/VisibilityPicker'
import RandomEnvironmentButton from '../../../saga/efx/RandomEnvironment'
import { useSaga } from '../../../saga/SagaContext'
import type { SetInspectorProps, StageEditor } from '../../types'

/** The Stage's environment (EFX): a select, shared by the Stage panel and the EFX Sets' panels. */
export function StageEnvironment({ editor }: { editor: StageEditor }) {
  const [list, setList] = useState<Environment[] | null>(null)
  const load = () => { api.environments(editor.sagaId).then(setList).catch(() => setList([])) }
  useEffect(load, [editor.sagaId]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = editor.stage.environment_id ?? null
  return (
    <div className="field">
      <span className="field-label">Environment (EFX)</span>
      <div className="row-tight">
        <EchoSelect value={current ?? ''} aria-label="Environment"
          onChange={(picked) => void editor.run(() => api.setStageEnvironment(editor.sagaId, editor.stage.id, picked ? Number(picked) : null))}>
          <option value="">None</option>
          {(list || []).map((env) => <option key={env.id} value={env.id}>{env.name}</option>)}
        </EchoSelect>
        <RandomEnvironmentButton sagaId={editor.sagaId} generate={({ choices, tags }) => editor.run(async () => {
          const made = await api.randomEnvironment(editor.sagaId, { choices, tags, stage_id: editor.stage.id })
          load()
          return made.stage
        })} />
      </div>
      <span className="muted small">What this Stage's EFX Sets show (far, near, foreground). <Link to={`/s/${editor.sagaId}/efx`}>Build environments</Link></span>
    </div>
  )
}

export default function EfxInspector({ set, editor }: SetInspectorProps) {
  const { saga } = useSaga()
  const [name, setName] = useState(set.name)
  useEffect(() => setName(set.name), [set.id, set.name])
  return (
    <div className="inspector">
      <section className="inspector-section">
        <div className="inspector-kind">EFX layer</div>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== set.name && editor.run(() => api.updateSet(editor.sagaId, set.id, { name }))}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </label>
        <div className="field">
          <span className="field-label">Who sees it</span>
          <VisibilityPicker value={set.visibility || { groups: [], members: [] }} groups={saga.groups} members={saga.members}
            emptyLabel="Hidden (admins only)" onChange={(visibility) => editor.run(() => api.updateSet(editor.sagaId, set.id, { visibility }))} />
        </div>
        <StageEnvironment editor={editor} />
        <p className="muted small">Layers never catch clicks: whatever is under them stays usable. Far and near go behind the other
          Sets, the foreground over them. Switch the environment at the table from the Stage's EFX control (the Set bar).</p>
      </section>
      <section className="inspector-section">
        <button className="danger ghost" onClick={() => editor.run(() => api.deleteSet(editor.sagaId, set.id))}>Delete</button>
      </section>
    </div>
  )
}
