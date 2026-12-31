/**
 * Talking to the spellbook's page (plan 122, backend services/spellbook_page.py). The page runs in a sandboxed frame
 * and keeps nothing itself: its host gives it its storage when it starts and gets every change back.
 *
 * The page says `sc.ready`; the host answers `sc.boot {mode, state}`. A whole spellbook (`book`) then sends
 * `sc.state {state}` whenever it changed. The sigil player (`sigil`) says `sc.player`, takes `sc.cast` (`draw`: the seconds its drawing takes) and `sc.clear`,
 * and says `sc.done {id}` when a sigil has gone; asked for a still picture (`sc.picture {id, spell, level, size}`),
 * it answers `sc.picture {id, url}` (an image's data address, or null when it couldn't draw it).
 */
import { apiUrl, getToken } from '../api/client'

export type BookState = Record<string, string>

/** What the sigil player draws: a spell's sigil (the server's `spell_of`). */
/** `fixed`: the level is the sigil's own (a spell that isn't cast with a slot of a level): it is drawn at that one only. */
export interface SigilSpell { id: number | string; name: string; level: number; school: string; sigil_params: Record<string, unknown>; fixed?: boolean }
export interface SigilCast { id: number; spell: SigilSpell; level?: number | null; animate: boolean; particles: boolean; seconds: number }

export type FrameMessage =
  | { type: 'sc.ready' }
  | { type: 'sc.state'; state: BookState }
  | { type: 'sc.player' }
  | { type: 'sc.done'; id: number }
  | { type: 'sc.picture'; id: number; url: string | null }

/** Pure: a message of the page's (anything else: null). */
export function frameMessage(data: unknown): FrameMessage | null {
  const m = data as { type?: unknown; state?: unknown; id?: unknown; url?: unknown } | null
  if (!m || typeof m !== 'object') return null
  if (m.type === 'sc.ready' || m.type === 'sc.player') return { type: m.type }
  if (m.type === 'sc.done' && typeof m.id === 'number') return { type: 'sc.done', id: m.id }
  if (m.type === 'sc.picture' && typeof m.id === 'number') {
    return { type: 'sc.picture', id: m.id, url: typeof m.url === 'string' && m.url.startsWith('data:image/') ? m.url : null }
  }
  if (m.type === 'sc.state' && m.state && typeof m.state === 'object') {
    const state: BookState = {}
    for (const [key, value] of Object.entries(m.state as Record<string, unknown>)) if (typeof value === 'string') state[key] = value
    return { type: 'sc.state', state }
  }
  return null
}

/** Listens to one frame's page. Returns how to stop. */
export function listen(frame: () => Window | null | undefined, on: (message: FrameMessage) => void): () => void {
  const heard = (event: MessageEvent) => {
    const from = frame()
    if (!from || event.source !== from) return
    const message = frameMessage(event.data)
    if (message) on(message)
  }
  window.addEventListener('message', heard)
  return () => window.removeEventListener('message', heard)
}

/** The frames are sandboxed (no origin of their own): messages go to whatever is in them. */
export const tell = (frame: Window | null | undefined, message: Record<string, unknown>) => frame?.postMessage(message, '*')

/** The sigil player's address (no sign-in: it holds only the sigils' art). */
export const sigilUrl = (version: string) => apiUrl(`/api/spellbooks/sigil?v=${encodeURIComponent(version)}`)

/** The whole spellbook's page, read with the account's token (it holds the spells' text). */
export async function bookPage(version: string): Promise<Blob> {
  const token = getToken()
  const answer = await fetch(apiUrl(`/api/spellbooks/page?v=${encodeURIComponent(version)}`), { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!answer.ok) throw new Error("The spellbook couldn't be loaded")
  return new Blob([await answer.text()], { type: 'text/html' })
}
