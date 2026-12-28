/**
 * Plan 113: the desktop the DM is preparing in Build, per Desktop Set (players don't follow; the Play view shows the
 * one players see). Shared by the Set's view and its settings.
 */
import { useSyncExternalStore } from 'react'
import type { DesktopContent } from './types'

const prepared = new Map<number, number>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setPreparedDesk(setId: number, deskId: number): void {
  prepared.set(setId, deskId)
  listeners.forEach((l) => l())
}

export function usePreparedDesk(setId: number): number | null {
  return useSyncExternalStore(subscribe, () => prepared.get(setId) ?? null, () => null)
}

/**
 * The desktop shown and its content. Players get one desktop; the DM gets the one players see at the top and the
 * others in the list: in Build the one prepared is shown, in Play the players'.
 */
export function deskShown(full: DesktopContent, preparedId: number | null, build: boolean): { id: number | null; content: DesktopContent } {
  const other = build && preparedId !== null && preparedId !== full.desk ? full.desks?.find((d) => d.id === preparedId)?.view : undefined
  if (!other) return { id: full.desk ?? null, content: full }
  return { id: preparedId, content: { ...other, desk: full.desk, desks: full.desks, templates: full.templates } }
}
