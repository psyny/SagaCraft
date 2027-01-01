/** The Actors Scene's named commands (UX-6: buttons, shortcuts and later voice/AI send the same). */
import { api } from '../../../api'
import type { StageEditor } from '../../types'
import type { CardStyle, Shape, Flow, TurnAction } from './types'

export interface TabChanges {
  name?: string
  shape?: Shape
  flow?: Flow
  scatter?: number
  neutral?: number
  seed?: number
  order_seed?: number
  float_distance?: number
  float_speed?: number
  standee_height?: number
  standee_max?: number
  standee_bar?: number
  standee_negative?: number
  standee_gap?: number
  standee_group_gap?: number
  standee_center?: boolean
  spacing?: number
  spacing_y?: number
  margin_top?: number
  margin_sides?: number
  card_size?: number
  current_size?: number
  card_style?: CardStyle
  evidence_card_style?: CardStyle
  turn_controls?: boolean
  order_by?: string
}

/**
 * `takeId`: the take the card, tab, order and turn commands act on (plan 96; the one shown: in Build the one being
 * prepared); null: the live take.
 */
export function sceneCommands(editor: StageEditor, setId: number, takeId: number | null = null) {
  const run = (name: string, args: Record<string, unknown> = {}) =>
    editor.run(() => api.setCommand(editor.sagaId, setId, name, takeId !== null && !('take_id' in args) ? { ...args, take_id: takeId } : args))
  return {
    // Plan 96: takes (switching the live one isn't an undo step) and their notes (the DM's)
    switchTake: (id: number) => run('take.switch', { take_id: id }),
    addTake: (options: { name?: string; copy?: boolean; live?: boolean }) =>
      run('take.add', { name: options.name ?? '', copy: Boolean(options.copy), live: Boolean(options.live), ...(takeId !== null ? { from: takeId } : {}) }),
    renameTake: (id: number, name: string) => run('take.rename', { take_id: id, name }),
    moveTake: (id: number, to: number) => run('take.move', { take_id: id, to }),
    deleteTake: (id: number) => run('take.delete', { take_id: id }),
    addNote: (title: string, text: string) => run('note.add', { title, text }),
    updateNote: (noteId: number, changes: { title?: string; text?: string }) => run('note.update', { note_id: noteId, ...changes }),
    moveNote: (noteId: number, by: number) => run('note.move', { note_id: noteId, by }),
    deleteNote: (noteId: number) => run('note.delete', { note_id: noteId }),
    switchTab: (tabId: number) => run('tab.switch', { tab_id: tabId }),
    addTab: (name = '') => run('tab.add', { name }),
    renameTab: (tabId: number, name: string) => run('tab.rename', { tab_id: tabId, name }),
    moveTab: (tabId: number, to: number) => run('tab.move', { tab_id: tabId, to }),
    deleteTab: (tabId: number) => run('tab.delete', { tab_id: tabId }),
    setTab: (tabId: number, changes: TabChanges) => run('tab.set', { tab_id: tabId, changes }),
    ownTab: (tabId: number, key: 'layout' | 'order_by', own: boolean) => run('tab.own', { tab_id: tabId, key, own }),
    showCard: (tabId: number, actorId: number, shown: boolean) => run('card.show', { tab_id: tabId, actor_id: actorId, shown }),
    showAll: (tabId: number, shown: boolean) => run('cards.show_all', { tab_id: tabId, shown }),
    placeCard: (tabId: number, actorId: number, x: number, y: number) => run('card.position', { tab_id: tabId, actor_id: actorId, x, y }),
    orderBy: (tabId: number, by: string) => run('order.set', { tab_id: tabId, by }),
    setOrder: (tabId: number, actorIds: number[]) => run('order.set', { tab_id: tabId, actor_ids: actorIds }),
    moveCard: (tabId: number, actorId: number, by: number) => run('order.move', { tab_id: tabId, actor_id: actorId, by }),
    turn: (tabId: number, action: TurnAction) => run('turn', { tab_id: tabId, action }),
    highlight: (tabId: number, actorId: number | null, spotlight = false) => run('highlight', { tab_id: tabId, actor_id: actorId, spotlight }),
  }
}

export type SceneCommands = ReturnType<typeof sceneCommands>
