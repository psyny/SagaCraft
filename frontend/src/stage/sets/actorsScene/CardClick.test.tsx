import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { StageSetView, StageView } from '../../../api/types'
import type { StageEditor } from '../../types'
import ActorsSceneView from './ActorsSceneView'
import { tab } from './testTabs'
import type { ActorsSceneContent } from './types'

vi.mock('../../../api', () => ({ api: { setCommand: vi.fn(() => Promise.resolve({})) } }))
vi.mock('../../../saga/SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 5, isAdmin: true, saga: { me: { role: 'admin' } } }) }))
// The sheet: which character it shows
vi.mock('../../../saga/sheet/CharacterSheet', () => ({
  default: ({ resourceId }: { resourceId: number | null }) => (resourceId !== null ? <div role="dialog" aria-label="Sheet">Sheet of {resourceId}</div> : null),
}))
vi.mock('../../../saga/ActionsPanel', () => ({ default: () => null, InstanceActions: () => null, useResourceActions: () => ({ data: null }) }))

const scene = tab({ card_ids: [7], order: [], sequence: [7], turn_controls: false })
const content: ActorsSceneContent = {
  active_tab: 1, tab: scene, tabs: [scene], sort_keys: [], turn_order: 'initiative', config: { templates: {}, active_tab: 1 },
  cards: [{ id: 7, resource_id: 70, position: {}, name: 'Ogre', real_name: 'Ogre', player_name: 'Ogre', type: 'npc', style: 'face', picture: null,
    defeated: false, hidden: false, tabs: { 1: { shown: true, position: {} } }, sort_values: {}, attributes: [] }],
}
const set: StageSetView = { id: 1, type: 'actors_scene', name: 'Fight', x: 0, y: 0, width: 900, height: 420, layer: 1, content }
const stage: StageView = { id: 3, name: 'Bridge', is_live: true, sets: [set] }
const editor: StageEditor = { sagaId: 5, stage, apply: () => undefined, run: async (action) => { await action() } }
const view = (mode: 'play' | 'build') => render(<ActorsSceneView set={set} mode={mode} editor={editor} selectedActorId={null}
  onSelectActor={select} attention={null} />)
const select = vi.fn()
const card = () => document.querySelector('[data-card-id="7"]') as HTMLElement
const click = (pointer = 1, type = 'mouse') => {
  fireEvent.pointerDown(card(), { pointerId: pointer, pointerType: type, button: 0, clientX: 10, clientY: 10 })
  fireEvent.pointerUp(card(), { pointerId: pointer, pointerType: type, button: 0, clientX: 10, clientY: 10 })
}

describe("a card's click (plan 89)", () => {
  beforeEach(() => { select.mockClear() })

  it("opens the character's sheet in Play, for the DM too; its menu is a right click away", () => {
    view('play')
    click()
    expect(screen.getByRole('dialog', { name: 'Sheet' }).textContent).toBe('Sheet of 70')
    expect(document.querySelector('.popover')).toBeNull()
    fireEvent.contextMenu(card())
    expect(screen.getByText(/Spotlight/)).toBeInTheDocument()
  })

  it('opens the menu on a two-finger tap (touch), not the sheet', () => {
    view('play')
    fireEvent.pointerDown(card(), { pointerId: 1, pointerType: 'touch', button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerDown(card(), { pointerId: 2, pointerType: 'touch', button: 0, clientX: 40, clientY: 12 })
    fireEvent.pointerUp(card(), { pointerId: 2, pointerType: 'touch', button: 0, clientX: 40, clientY: 12 })
    fireEvent.pointerUp(card(), { pointerId: 1, pointerType: 'touch', button: 0, clientX: 10, clientY: 10 })
    expect(screen.getByText(/Spotlight/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Sheet' })).toBeNull()
  })

  it('still selects in Build', () => {
    view('build')
    click()
    expect(select).toHaveBeenCalledWith(7)
    expect(screen.queryByRole('dialog', { name: 'Sheet' })).toBeNull()
  })
})
