/**
 * Which tab the DM is building, per scene (Build view only: the tab strip and the side panel share it).
 * Building another tab never changes what players see; in the Play view the strip switches the active tab.
 */
import { useSyncExternalStore } from 'react'
import { setShown } from '../../../api/client'

const viewed = new Map<number, number>()
const listeners = new Set<() => void>()

export function setViewedTab(setId: number, tabId: number): void {
  viewed.set(setId, tabId)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The tab being built, or null (then the active tab is shown). */
export function useViewedTab(setId: number): number | null {
  return useSyncExternalStore(subscribe, () => viewed.get(setId) ?? null, () => null)
}

// "Add creatures" for a scene: opened from popups and the side panel, drawn by the scene's view (which stays
// mounted when the popup that opened it closes).
const adding = new Set<number>()

export function openAddCreatures(setId: number, open = true): void {
  if (open) adding.add(setId)
  else adding.delete(setId)
  listeners.forEach((l) => l())
}

export function useAddCreatures(setId: number): boolean {
  return useSyncExternalStore(subscribe, () => adding.has(setId), () => false)
}

// Plan 96: the take being prepared in Build, per scene (players don't follow; the Play view shows the live take)
const prepared = new Map<number, number>()

export function setPreparedTake(setId: number, takeId: number): void {
  prepared.set(setId, takeId)
  setShown(setId, 'take', takeId) // plan 115: the server's answers then hold this take's scene
  listeners.forEach((l) => l())
}

/** The take being prepared, or null (then the live take is shown). */
export function usePreparedTake(setId: number): number | null {
  return useSyncExternalStore(subscribe, () => prepared.get(setId) ?? null, () => null)
}

// Plan 96: the Notes toolbar shown or hidden, per scene and per person, kept in this browser (a view choice: no undo
// step). Shown unless hidden here.
const NOTES_KEY = 'sagacraft.sceneNotesHidden'

function readHiddenNotes(): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(NOTES_KEY) || '[]') as number[])
  } catch {
    return new Set()
  }
}

let notesHidden = readHiddenNotes()

export function setNotesShown(setId: number, shown: boolean): void {
  notesHidden = new Set(notesHidden)
  if (shown) notesHidden.delete(setId)
  else notesHidden.add(setId)
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify([...notesHidden]))
  } catch {
    // private mode: kept for this visit only
  }
  listeners.forEach((l) => l())
}

export function useNotesShown(setId: number): boolean {
  return useSyncExternalStore(subscribe, () => !notesHidden.has(setId), () => true)
}
