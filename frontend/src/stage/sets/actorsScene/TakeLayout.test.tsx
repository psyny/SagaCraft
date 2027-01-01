import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { StageSetView, StageView } from '../../../api/types'
import type { StageEditor } from '../../types'
import { sceneCommands } from './commands'
import { TabLayoutSettings } from './PlayMenus'
import { tab } from './testTabs'
import type { ActorsSceneContent } from './types'

const setCommand = vi.fn(() => Promise.resolve({}))
vi.mock('../../../api', () => ({ api: { setCommand: (...args: unknown[]) => setCommand(...(args as [])) } }))

const combat = tab({ id: 2, name: 'Combat', order_by: 'initiative', shape: 'grid', own: ['layout'], card_ids: [], sequence: [], order: [] })
const content = (takes: number): ActorsSceneContent => ({
  active_tab: 2, tab: combat, tabs: [combat], sort_keys: [['initiative', 'Initiative']], turn_order: 'initiative',
  config: { templates: {}, active_tab: 2 }, cards: [],
  take: 1, takes: Array.from({ length: takes }, (_, i) => ({ id: i + 1, name: `Take ${i + 1}`, notes: [], count: 0 })),
} as unknown as ActorsSceneContent)
const show = (takes: number, takeId: number | null = 2) => {
  const set: StageSetView = { id: 1, type: 'actors_scene', name: 'Fight', x: 0, y: 0, width: 900, height: 420, layer: 1, content: content(takes) }
  const stage: StageView = { id: 3, name: 'Bridge', is_live: true, sets: [set] }
  const editor: StageEditor = { sagaId: 5, stage, apply: () => undefined, run: async (action) => { await action() } }
  return render(<TabLayoutSettings set={set} content={content(takes)} tab={combat} editor={editor} commands={sceneCommands(editor, 1, takeId)} />)
}

describe('Order by group and a take\'s own layout (plan 113)', () => {
  beforeEach(() => setCommand.mockClear())

  it('offers "By group" right under "My order"', () => {
    show(1, null)
    const options = [...screen.getByLabelText('Order').querySelectorAll('option')].map((o) => o.value)
    expect(options.slice(0, 4)).toEqual(['custom', '@group', '@group_random', 'initiative'])
    fireEvent.change(screen.getByLabelText('Order'), { target: { value: '@group' } })
    expect(setCommand).toHaveBeenCalledWith(5, 1, 'order.set', { tab_id: 2, by: '@group' })
  })

  it('a take keeps its own layout or order, or goes back to the tab\'s', () => {
    show(2)
    // "Use tab options" is right under the Layout label, unticked for a take with its own layout
    const layout = screen.getByLabelText('Use tab options') as HTMLInputElement
    const order = screen.getByLabelText('Only in this take') as HTMLInputElement
    expect([layout.checked, order.checked]).toEqual([false, false])
    expect(layout.compareDocumentPosition(screen.getByText('Grid')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(order)
    expect(setCommand).toHaveBeenCalledWith(5, 1, 'tab.own', { tab_id: 2, key: 'order_by', own: true, take_id: 2 })
    fireEvent.click(layout)
    expect(setCommand).toHaveBeenCalledWith(5, 1, 'tab.own', { tab_id: 2, key: 'layout', own: false, take_id: 2 })
  })

  it('with one take there is nothing to tell apart (but what it has of its own still shows)', () => {
    show(1, null)
    expect(screen.getByLabelText('Use tab options')).toBeTruthy()
    expect(screen.queryByLabelText('Only in this take')).toBeNull()
  })
})
