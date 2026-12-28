/** Plan 96: the scene's takes (the take dropdown, the take shown) and the DM's notes. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import type { StageSetView, StageView } from '../../../api/types'
import type { StageEditor } from '../../types'
import ActorsSceneView from './ActorsSceneView'
import { tab } from './testTabs'
import { freeTakeName } from './Takes'
import { sceneOf, type ActorsSceneContent, type Card } from './types'
import { setNotesShown, setPreparedTake } from './viewedTab'

const setCommand = vi.fn(() => Promise.resolve({}))
vi.mock('../../../api', () => ({
  api: { setCommand: (...args: unknown[]) => setCommand(...(args as [])) },
}))

const card = (id: number, name: string): Card => ({
  id, resource_id: id * 10, position: {}, name, real_name: name, player_name: name, type: 'npc', style: 'face', picture: null,
  defeated: false, hidden: false, tabs: { 1: { shown: true, position: {} } }, attributes: [],
})
const tavernTab = tab({ card_ids: [7], order: [], sequence: [7] })
const ambushTab = tab({ card_ids: [9], order: [], sequence: [9], highlight_actor_id: 9 })
const content: ActorsSceneContent = {
  active_tab: 1,
  tab: tavernTab,
  tabs: [tavernTab],
  config: { templates: {}, active_tab: 1, next_take: 3 },
  cards: [card(7, 'Thorin')],
  take: 1,
  takes: [
    { id: 1, name: 'Tavern', notes: [{ id: 1, title: 'Barkeep', text: 'Knows the\nsecret door' }] },
    { id: 2, name: 'Ambush', notes: [], scene: { active_tab: 1, tab: ambushTab, tabs: [ambushTab], cards: [card(9, 'Goblin 1')] } },
  ],
}
const set: StageSetView = { id: 41, type: 'actors_scene', name: 'Road', x: 0, y: 0, width: 900, height: 420, layer: 1, content }
const stage: StageView = { id: 3, name: 'Bridge', is_live: true, sets: [set] }
const editor: StageEditor = { sagaId: 5, stage, apply: () => undefined, run: async (action) => { await action() } }
const view = (mode: 'play' | 'build') =>
  render(<ActorsSceneView set={set} mode={mode} editor={editor} selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
const sent = () => setCommand.mock.calls.map((call) => (call as unknown[]).slice(2))

describe('Actors Scene takes and notes', () => {
  beforeEach(() => {
    setCommand.mockClear()
    setPreparedTake(set.id, 1)
    setNotesShown(set.id, true)
  })

  it('gives a take its content in the scene shape', () => {
    expect(sceneOf(content, null)).toBe(content)
    expect(sceneOf(content, 1)).toBe(content)
    const ambush = sceneOf(content, 2)
    expect(ambush.cards.map((c) => c.name)).toEqual(['Goblin 1'])
    expect(ambush.tab.highlight_actor_id).toBe(9)
    expect(ambush.takes).toBe(content.takes)
    // Players get no takes: their content as it came
    const players = { ...content, takes: undefined, take: undefined }
    expect(sceneOf(players, 2)).toBe(players)
    // Plan 115: a take whose content isn't here yet shows no cards (never the live take's), marked pending
    const bare = { ...content, takes: content.takes!.map((t) => ({ id: t.id, name: t.name, notes: t.notes, count: 1 })) }
    const waiting = sceneOf(bare, 2)
    expect([waiting.pending, waiting.cards, waiting.tab.card_ids, waiting.tab.highlight_actor_id]).toEqual([true, [], [], null])
    expect(sceneOf(bare, 1).pending).toBeUndefined()
    expect(freeTakeName(['Take 1', 'Take 3'])).toBe('Take 4')
    expect(freeTakeName(['Tavern'])).toBe('Take 2')
  })

  it('puts ＋, the notes button and the take dropdown before the tabs', () => {
    const { container } = view('play')
    const items = [...container.querySelector('.toolbar-main .toolbar-items')!.children]
    expect(items.map((el) => el.getAttribute('aria-label') ?? el.className.split(' ')[0])).toEqual([
      'Add creatures', 'Hide the notes', 'Take', 'set-bar-sep', 'scene-tab'])
    // The live take is marked, and the last option makes a new one
    const options = [...(screen.getByLabelText('Take') as HTMLSelectElement).options].map((o) => o.textContent)
    expect(options).toEqual(['● Tavern', 'Ambush', '＋ New take…'])
  })

  it('switches the live take in Play, prepares one in Build', async () => {
    const play = view('play')
    fireEvent.change(screen.getByLabelText('Take'), { target: { value: '2' } })
    expect(sent()).toEqual([['take.switch', { take_id: 2 }]])
    play.unmount()
    setCommand.mockClear()
    // Build: the prepared take is shown (players don't follow), its commands carry its id
    setPreparedTake(set.id, 1)
    const { container } = view('build')
    fireEvent.change(screen.getByLabelText('Take'), { target: { value: '2' } })
    expect(setCommand).not.toHaveBeenCalled()
    await waitFor(() => expect(container.querySelector('[data-card-id="9"]')).not.toBeNull())
    expect(screen.getByText('Preparing “Ambush”: players see “Tavern”')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Exploration'))
    expect(setCommand).not.toHaveBeenCalled() // building a tab never switches the players
  })

  it('makes a new take from the dropdown: empty or a copy, live in Play', async () => {
    view('play')
    fireEvent.change(screen.getByLabelText('Take'), { target: { value: 'new' } })
    expect(screen.getByPlaceholderText('Take 3')).toBeInTheDocument()
    expect(screen.getByText('It goes live: players see it.')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Copy “Tavern”'))
    await waitFor(() => expect(sent()).toEqual([['take.add', { name: '', copy: true, live: true, from: 1, take_id: 1 }]]))
  })

  it('lists the take’s notes by title; a click opens one; ＋ adds one to the take shown', async () => {
    const { container } = view('build')
    const notes = container.querySelector('.toolbar-notes')!
    expect(notes.textContent).toContain('Notes · Tavern')
    expect(screen.queryByText(/secret door/)).toBeNull()
    fireEvent.click(screen.getByText('Barkeep'))
    expect(screen.getByText(/secret door/).textContent).toBe('Knows the\nsecret door')
    fireEvent.click(screen.getByLabelText('Add a note'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Ambush signal' } })
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'An owl call' } })
    fireEvent.keyDown(screen.getByLabelText('Text'), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(sent()).toEqual([['note.add', { title: 'Ambush signal', text: 'An owl call', take_id: 1 }]]))
    // The notes button hides the Notes toolbar (a view choice: nothing sent)
    fireEvent.click(screen.getByLabelText('Hide the notes'))
    expect(container.querySelector('.toolbar-notes')).toBeNull()
    expect(sent()).toHaveLength(1)
  })
})

describe('the scene\'s card shadow', () => {
  it('is a drop shadow of the scene\'s size and opacity (20 px at 50 % by default; none at 0)', async () => {
    const { cardShadowCss } = await import('./types')
    expect(cardShadowCss()).toBe('0 8px 20px rgba(0, 0, 0, 0.5)')
    expect(cardShadowCss({ size: 40, opacity: 80 })).toBe('0 16px 40px rgba(0, 0, 0, 0.8)')
    expect(cardShadowCss({ size: 0, opacity: 80 })).toBe('0 0 0 transparent')
    expect(cardShadowCss({ size: 30, opacity: 0 })).toBe('0 0 0 transparent')
  })
})
