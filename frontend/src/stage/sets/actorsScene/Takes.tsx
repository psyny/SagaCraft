/**
 * Plan 96: the scene's take dropdown (its main toolbar). Play: picking a take makes it live (players follow). Build:
 * picking one prepares it (players keep the live one, ●). Its last option, "＋ New take…", opens a small popup: a
 * name, then Empty or a Copy of the take shown (in Play the new take goes live; in Build it's the one prepared).
 */
import { useState } from 'react'
import Popover, { anchorOf, type Anchor } from '../../../components/Popover'
import type { StageEditor } from '../../types'
import { sceneCommands } from './commands'
import type { ActorsSceneContent } from './types'
import { setPreparedTake } from './viewedTab'

const NEW = 'new'

/** The first "Take N" no take is called. */
export function freeTakeName(names: string[]): string {
  let n = names.length + 1
  while (names.includes(`Take ${n}`)) n += 1
  return `Take ${n}`
}

export default function TakePicker({ setId, content, shown, play, editor }: {
  setId: number
  /** The scene's whole content (every take). */
  content: ActorsSceneContent
  /** The take shown (Play: the live one; Build: the one prepared). */
  shown: number | null
  play: boolean
  editor: StageEditor
}) {
  const [adding, setAdding] = useState<Anchor | null>(null)
  const takes = content.takes ?? []
  const pick = (value: string, element: Element) => {
    if (value === NEW) return setAdding(anchorOf(element))
    const id = Number(value)
    setPreparedTake(setId, id)
    if (play && id !== content.take) void sceneCommands(editor, setId).switchTake(id)
  }
  const live = takes.find((t) => t.id === content.take)
  return (
    <>
      <select className="scene-take" aria-label="Take" value={shown ?? ''}
        title={play ? 'The live take: players see it. Pick another to switch them to it' : `The take you prepare (players see “${live?.name ?? ''}”, ●)`}
        onChange={(e) => pick(e.target.value, e.currentTarget)}>
        {takes.map((t) => (
          <option key={t.id} value={t.id}>{t.id === content.take ? '● ' : ''}{t.name}</option>
        ))}
        <option value={NEW}>＋ New take…</option>
      </select>
      {adding && (
        <Popover anchor={adding} onClose={() => setAdding(null)} className="take-pop">
          <NewTake setId={setId} content={content} shown={shown} play={play} editor={editor} close={() => setAdding(null)} />
        </Popover>
      )}
    </>
  )
}

function NewTake({ setId, content, shown, play, editor, close }: {
  setId: number
  content: ActorsSceneContent
  shown: number | null
  play: boolean
  editor: StageEditor
  close: () => void
}) {
  const takes = content.takes ?? []
  const source = takes.find((t) => t.id === shown)
  const live = takes.find((t) => t.id === content.take)
  const [name, setName] = useState('')
  const make = async (copy: boolean) => {
    const id = content.config?.next_take // the id the new take gets
    close()
    await sceneCommands(editor, setId, shown).addTake({ name: name.trim(), copy, live: play })
    if (id !== undefined) setPreparedTake(setId, id)
  }
  return (
    <div className="menu new-take">
      <div className="menu-title">New take</div>
      <label>
        Name
        <input autoFocus value={name} maxLength={60} placeholder={freeTakeName(takes.map((t) => t.name))}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void make(false)} />
      </label>
      <p className="muted small">{play ? 'It goes live: players see it.' : `You prepare it: players keep seeing “${live?.name ?? ''}”.`}</p>
      <div className="menu-row">
        <button className="primary" onClick={() => void make(false)}>Empty</button>
        {source && <button onClick={() => void make(true)} title="Its creatures, where they're shown, the order and the notes">Copy “{source.name}”</button>}
      </div>
    </div>
  )
}
