import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import type { TokensOverview } from '../api/types'
import TokensWindow from './TokensWindow'

const overview: TokensOverview = {
  levels: true, types: [{ key: 'pc', name: 'Player' }], slots: [], tokens: [],
  characters: [{ id: 7, name: 'Mira', type: 'pc', member_ids: [2], level: 5, allowed: 5, open: null, extra: {} }],
  members: [{ id: 2, name: 'Ana', color: '#c33' }],
}
const tokenReset = vi.fn((..._args: unknown[]) => Promise.resolve(overview))
vi.mock('../api', () => ({
  api: {
    tokens: () => Promise.resolve(overview),
    characterGroups: () => Promise.resolve([]),
    tokenReset: (...args: unknown[]) => tokenReset(...args),
  },
}))
vi.mock('./SagaContext', () => ({ useSaga: () => ({ sagaId: 3, tokensVersion: 0, isAdmin: true }) }))

describe('tokens window', () => {
  it('a reset says what it clears and asks its level before anything happens', async () => {
    render(<TokensWindow open onClose={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: '↺ Reset' }))
    expect(tokenReset).not.toHaveBeenCalled()
    expect(screen.getByText(/Everything but its name, pictures and players is cleared/)).toBeInTheDocument()
    const level = screen.getByLabelText("Mira: the level it's built again to") as HTMLInputElement
    expect(level.value).toBe('5') // the level it had
    // Cancel: nothing is cleared
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Reset Mira' })).not.toBeInTheDocument()
    expect(tokenReset).not.toHaveBeenCalled()
    // Another level, with new rolls
    fireEvent.click(screen.getByRole('button', { name: '↺ Reset' }))
    fireEvent.change(screen.getByLabelText("Mira: the level it's built again to"), { target: { value: '3' } })
    fireEvent.click(screen.getByLabelText('Roll new scores too'))
    fireEvent.click(screen.getByRole('button', { name: 'Reset Mira' }))
    await waitFor(() => expect(tokenReset).toHaveBeenCalledWith(3, 7, 3, true))
    expect(screen.queryByRole('button', { name: 'Reset Mira' })).not.toBeInTheDocument()
  })
})
