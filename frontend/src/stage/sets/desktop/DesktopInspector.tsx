/** Desktop Set's settings (Build, or a window in Play): name, who sees it, Auto, Free or Focus, the space between pieces (not in Focus: its own), the
 * background's opacity, and the pieces. */
import { useEffect, useState } from 'react'
import { api } from '../../../api'
import { useEchoSlider } from '../../../components/echo'
import EyeIcon from '../../../components/EyeIcon'
import Segmented from '../../../components/Segmented'
import VisibilityPicker from '../../../components/VisibilityPicker'
import { useSaga } from '../../../saga/SagaContext'
import { useShownPart } from '../../shownPart'
import type { SetInspectorProps } from '../../types'
import { deskShown, setPreparedDesk, usePreparedDesk } from './shownDesk'
import type { DeskEntry, DeskLayout, DesktopContent, Piece } from './types'

const label = (p: Piece) => p.kind === 'image' ? (p.caption || 'Picture') : p.kind === 'document' ? (p.title ?? '???')
  : p.kind === 'item' ? (p.sheet.name ?? '???') : (p.card?.name ?? p.sheet?.name ?? '???')

/** The desk's background opacity: the Stage follows while dragging, saved when released. */
function BackgroundSlider({ set, editor, content, deskId }: Pick<SetInspectorProps, 'set' | 'editor'> & { content: DesktopContent; deskId: number | null }) {
  const [draft, setDraft] = useState<number | null>(null)
  const shown = draft ?? content.background ?? 78
  const preview = (background: number) => editor.apply({
    ...editor.stage, sets: editor.stage.sets.map((s) => {
      if (s.id !== set.id) return s
      const all = s.content as DesktopContent
      if (deskId === null || deskId === all.desk) return { ...s, content: { ...all, background } }
      return { ...s, content: { ...all, desks: all.desks?.map((d) => (d.id === deskId && d.view ? { ...d, view: { ...d.view, background } } : d)) } }
    }),
  })
  const commit = () => {
    if (draft === null) return
    void editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { background: draft, desk_id: deskId } }))
    setDraft(null)
  }
  return (
    <label className="inline-slider">Background
      <input type="range" min={0} max={100} step={1} value={shown} aria-label="Background opacity"
        onChange={(e) => { const v = Number(e.target.value); setDraft(v); preview(v) }} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <span className="muted small">{shown}%</span>
    </label>
  )
}

/** One desktop of the list: pick it (to prepare it), show it to the players, rename, move, delete. */
function DeskRow({ desk, shown, live, first, last, only, onPick, onShow, onRename, onMove, onDelete }: {
  desk: DeskEntry; shown: boolean; live: boolean; first: boolean; last: boolean; only: boolean
  onPick: () => void; onShow: () => void; onRename: (name: string) => void; onMove: (by: number) => void; onDelete: () => void
}) {
  const [name, setName] = useState(desk.name)
  useEffect(() => setName(desk.name), [desk.name])
  return (
    <div className={`path-row desk-row ${shown ? 'on' : ''}`} onClick={onPick}>
      <button className="small ghost" disabled={live} aria-label={live ? `Players see ${desk.name}` : `Show ${desk.name} to the players`}
        title={live ? 'Players see this one' : 'Show it to the players'} onClick={(e) => { e.stopPropagation(); onShow() }}>{live ? '●' : '○'}</button>
      <input className="small" value={name} aria-label="Desktop name" onChange={(e) => setName(e.target.value)}
        onBlur={() => (name.trim() && name !== desk.name ? onRename(name) : setName(desk.name))}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      <span className="muted small">{desk.count}</span>
      <span className="spacer" />
      <button className="small ghost" aria-label={`Move ${desk.name} up`} disabled={first} onClick={(e) => { e.stopPropagation(); onMove(-1) }}>▲</button>
      <button className="small ghost" aria-label={`Move ${desk.name} down`} disabled={last} onClick={(e) => { e.stopPropagation(); onMove(1) }}>▼</button>
      <button className="small ghost danger" aria-label={`Delete ${desk.name}`} disabled={only} onClick={(e) => { e.stopPropagation(); onDelete() }}>✕</button>
    </div>
  )
}

export default function DesktopInspector({ set, editor }: SetInspectorProps) {
  const { saga } = useSaga()
  const full = set.content as DesktopContent
  const prepared = usePreparedDesk(set.id)
  // The settings are the desktop shown's: the one prepared in Build, the players' in Play (the view keeps them the same there)
  const { id: deskId, content, pending } = deskShown(full, prepared, true)
  useShownPart(editor, Boolean(pending), `desk:${deskId}`)
  const [name, setName] = useState(set.name)
  useEffect(() => setName(set.name), [set.id, set.name])
  const update = (config: Record<string, unknown>) => void editor.run(() => api.updateSet(editor.sagaId, set.id, { config: { ...config, desk_id: deskId } }))
  const [gap, moveGap, saveGap] = useEchoSlider(content.gap, (v) => update({ gap: v }))
  const desks = full.desks ?? []
  const deskCommand = (command: string, args: Record<string, unknown>) => editor.run(() => api.setCommand(editor.sagaId, set.id, command, args))
  return (
    <div className="inspector">
      <section className="inspector-section">
        <div className="inspector-kind">Desktop</div>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== set.name && editor.run(() => api.updateSet(editor.sagaId, set.id, { name }))}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </label>
        <div className="field">
          <span className="field-label">Who sees it</span>
          <VisibilityPicker value={set.visibility || { groups: [], members: [] }} groups={saga.groups} members={saga.members}
            emptyLabel="Hidden (admins only)" onChange={(visibility) => editor.run(() => api.updateSet(editor.sagaId, set.id, { visibility }))} />
        </div>
      </section>
      <section className="inspector-section">
        <span className="field-label">Desktops <span className="muted">{desks.length}</span></span>
        <p className="muted small">Each has its own pieces and arrangement. Players see one (●); pick another to prepare it.</p>
        <div className="path-list">
          {desks.map((d, i) => (
            <DeskRow key={d.id} desk={d} shown={d.id === deskId} live={d.id === full.desk} first={i === 0} last={i === desks.length - 1} only={desks.length === 1}
              onPick={() => setPreparedDesk(set.id, d.id)}
              onShow={() => void deskCommand('desk.switch', { desk_id: d.id })}
              onRename={(title) => void deskCommand('desk.rename', { desk_id: d.id, name: title })}
              onMove={(by) => void deskCommand('desk.move', { desk_id: d.id, to: i + by })}
              onDelete={() => {
                if (d.count && !window.confirm(`Delete “${d.name}” and its ${d.count} piece${d.count === 1 ? '' : 's'}?`)) return
                void deskCommand('desk.delete', { desk_id: d.id })
              }} />
          ))}
        </div>
        <button className="small" onClick={() => void deskCommand('desk.add', {})}>＋ New desktop</button>
      </section>
      <section className="inspector-section">
        <div className="inspector-kind">{desks.find((d) => d.id === deskId)?.name ?? 'Desktop'}</div>
        <div className="field">
          <span className="field-label">Arrangement</span>
          <Segmented<DeskLayout> value={content.layout} options={[['auto', 'Auto: fill the desk'], ['free', 'Free: by hand'], ['focus', 'Focus: one in the middle']]} onChange={(layout) => update({ layout })} />
        </div>
        {content.layout !== 'focus' && (
          <label className="inline-slider">Space between pieces
            <input type="range" min={0} max={80} value={gap} aria-label="Space between pieces"
              onChange={(e) => moveGap(Number(e.target.value))} onPointerUp={saveGap} onKeyUp={saveGap} onBlur={saveGap} />
            <span className="muted small">{gap}px</span>
          </label>
        )}
        <BackgroundSlider set={set} editor={editor} content={content} deskId={deskId} />
      </section>
      <section className="inspector-section">
        <span className="field-label">Pieces <span className="muted">{content.pieces.length}</span></span>
        {content.pieces.length === 0 && <p className="muted small">Add them from the desk's toolbar: characters, items, documents, pictures.</p>}
        <div className="path-list">
          {content.pieces.map((p) => (
            <div key={p.id} className="path-row">
              <button className="small ghost" title={p.shown === false ? 'Show it to the players' : 'Hide it from the players'}
                onClick={() => void editor.run(() => api.setCommand(editor.sagaId, set.id, 'piece.set', { actor_id: p.id, shown: p.shown === false }))}>
                <EyeIcon open={p.shown !== false} /></button>
              <span>{label(p)}</span>
              <span className="muted small">{p.kind}</span>
              <span className="spacer" />
              <button className="small ghost danger" aria-label={`Remove ${label(p)}`} onClick={() => void editor.run(() => api.deleteActor(editor.sagaId, p.id))}>✕</button>
            </div>
          ))}
        </div>
      </section>
      <section className="inspector-section">
        <button className="danger ghost" onClick={() => editor.run(() => api.deleteSet(editor.sagaId, set.id))}>Delete</button>
      </section>
    </div>
  )
}
