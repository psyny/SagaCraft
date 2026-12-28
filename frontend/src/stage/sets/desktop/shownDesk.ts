/**
 * Plan 113: the desktop the DM is preparing in Build, per Desktop Set (players don't follow; the Play view shows the
 * one players see). Shared by the Set's view and its settings.
 */
import { useSyncExternalStore } from 'react'
import { setShown } from '../../../api/client'
import type { DesktopContent } from './types'

const prepared = new Map<number, number>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setPreparedDesk(setId: number, deskId: number): void {
  prepared.set(setId, deskId)
  setShown(setId, 'desk', deskId) // plan 115: the server's answers then hold this desktop's content
  listeners.forEach((l) => l())
}

export function usePreparedDesk(setId: number): number | null {
  return useSyncExternalStore(subscribe, () => prepared.get(setId) ?? null, () => null)
}

/**
 * The desktop shown and its content. Players get one desktop; the DM gets the one players see at the top and the
 * list: in Build the one prepared is shown, in Play the players'. Plan 115: the prepared one's content comes only
 * once this screen asked for it; until it's here the desktop shows empty (`pending`: the view reads the Stage again).
 */
export function deskShown(full: DesktopContent, preparedId: number | null, build: boolean): { id: number | null; content: DesktopContent; pending?: boolean } {
  const entry = build && preparedId !== null && preparedId !== full.desk ? full.desks?.find((d) => d.id === preparedId) : undefined
  if (!entry) return { id: full.desk ?? null, content: full }
  if (!entry.view) return { id: preparedId, content: { ...full, pieces: [], focus_id: null }, pending: true }
  return { id: preparedId, content: { ...entry.view, desk: full.desk, desks: full.desks, templates: full.templates } }
}
