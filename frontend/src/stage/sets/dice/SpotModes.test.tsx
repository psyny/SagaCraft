import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { StageSetView } from '../../../api/types'
import type { SetViewProps } from '../../types'
import DiceSetView from './DiceSetView'
import type { DiceContent } from './types'

const act = vi.fn(() => Promise.resolve({ ok: true }))
vi.mock('../../../api', () => ({ api: { act: (...a: unknown[]) => act(...(a as [])) } }))
vi.mock('../../../dice/DiceScene', () => ({ default: () => null }))
vi.mock('../../../saga/SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 4, saga: { me: { role: 'admin', member_id: 1 } } }) }))

const content: DiceContent = { roll_types: [{ id: 'd20', name: 'd20', dice: [{ count: 1, sides: 20 }], read: 'sum', x: 0, modifier: 0, label: '1d20' }],
  can_roll: true, tray: [], rolls: [], spotlight: 'ring' }
const set: StageSetView = { id: 2, type: 'dice', name: 'Dice', x: 0, y: 0, width: 900, height: 520, layer: 1, content }
const editor = { sagaId: 4 } as unknown as SetViewProps['editor']

describe('the dice spotlight’s modes (plan 146)', () => {
  it('opens its four modes from the tray’s button and keeps the one picked, with no dice rolled too', () => {
    render(<DiceSetView set={set} mode="play" editor={editor} selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spotlight: SpotRing' }))
    const menu = within(screen.getByRole('menu', { name: 'Spotlight' }))
    expect(menu.getAllByRole('menuitemradio').map((b) => b.textContent)).toEqual(['FullSpot', 'SpotRing', 'Names', 'Disabled'])
    expect(menu.getByRole('menuitemradio', { name: 'SpotRing' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(menu.getByRole('menuitemradio', { name: 'Names' }))
    expect(act).toHaveBeenCalledWith(4, 2, 'spotlight', { mode: 'names' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
