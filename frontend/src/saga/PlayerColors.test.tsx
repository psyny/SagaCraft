import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Member, PlayerColorRules } from '../api/types'
import { palette } from './palette'
import PlayerColors, { ColorChoice, holders, offPalette } from './PlayerColors'

const RED = '#e5484d', ORANGE = '#f28c38', YELLOW = '#e6c42c'
const rules: PlayerColorRules = { mode: 'swatches', swatches: [RED, ORANGE, YELLOW], repeat: false, dm: ['#ffffff', '#000000'] }
const member = (id: number, display_name: string, role: Member['role'], color: string): Member => ({ id, user_id: id, display_name, role, color })
const members = [member(1, 'The DM', 'admin', '#ffffff'), member(2, 'Ana', 'player', RED), member(3, 'Bob', 'player', '#123456'),
  member(4, 'Vic', 'viewer', ORANGE)]

const updatePlayerColors = vi.fn((_saga: number, _changes: unknown) => Promise.resolve({}))
vi.mock('../api', () => ({ api: { updatePlayerColors: (saga: number, changes: unknown) => updatePlayerColors(saga, changes) } }))
let saga: { members: Member[]; player_colors?: PlayerColorRules }
vi.mock('./SagaContext', () => ({ useSaga: () => ({ sagaId: 4, saga }) }))
const act = (action: () => Promise<unknown>) => action().then(() => true)

beforeEach(() => {
  updatePlayerColors.mockClear()
  saga = { members, player_colors: rules }
})

describe('player colours (plan 108)', () => {
  it('knows who holds a colour (players only) and who is on a colour outside the swatches', () => {
    expect(holders(members, RED).map((m) => m.display_name)).toEqual(['Ana'])
    expect(holders(members, RED, 2)).toEqual([])
    expect(holders(members, ORANGE)).toEqual([]) // a viewer holds none
    expect(offPalette(members, rules).map((m) => m.display_name)).toEqual(['Bob'])
    expect(offPalette([member(1, 'The DM', 'admin', RED)], rules).map((m) => m.display_name)).toEqual([]) // a DM picks any colour
  })

  it('the DM\'s card: who has each swatch, remove, add, sharing, and members on a custom colour', async () => {
    render(<PlayerColors act={act} />)
    const list = screen.getByRole('list', { name: 'Player swatches' })
    expect(within(list).getByText('Ana')).toBeTruthy()
    expect(within(list).getAllByText('Free')).toHaveLength(2)
    expect(within(list).getByText(/White: DMs \(The DM\)/)).toBeTruthy()
    expect(screen.getByText(/Bob: custom colour/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `Remove ${ORANGE}` }))
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { swatches: [RED, YELLOW] }))
    const add = screen.getByRole('button', { name: '＋ Add this colour' })
    fireEvent.change(screen.getByLabelText('New swatch colour'), { target: { value: '#000000' } })
    expect(add).toHaveProperty('disabled', true) // the DMs'
    fireEvent.change(screen.getByLabelText('New swatch colour'), { target: { value: RED } })
    expect(add).toHaveProperty('disabled', true) // already there
    fireEvent.change(screen.getByLabelText('New swatch colour'), { target: { value: '#00aaff' } })
    fireEvent.click(add)
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { swatches: [RED, ORANGE, YELLOW, '#00aaff'] }))
    fireEvent.click(screen.getByLabelText('Players may share a colour'))
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { repeat: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { mode: 'custom' }))
  })

  it('plan 142: a palette is hues round the wheel, in layers of saturation and brightness that start at full', () => {
    expect(palette({ hues: 3, saturations: 1, values: 1 })).toEqual(['#ff0000', '#00ff00', '#0000ff'])
    // A second saturation layer: half as saturated, between the hues (one fewer); a third is on the hues again
    expect(palette({ hues: 3, saturations: 2, values: 1 })).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffff80', '#80ffff'])
    expect(palette({ hues: 3, saturations: 3, values: 1 }).slice(5)).toEqual(['#ffaaaa', '#aaffaa', '#aaaaff'])
    // A second brightness layer: half as bright, between the hues
    expect(palette({ hues: 3, saturations: 1, values: 2 })).toEqual(['#ff0000', '#00ff00', '#0000ff', '#808000', '#008080'])
    // Both: the full hues, then paler, then darker; never paler and darker at once
    expect(palette({ hues: 2, saturations: 2, values: 2 })).toEqual(['#ff0000', '#00ffff', '#bfff80', '#408000'])
    const all = palette({ hues: 10, saturations: 3, values: 2 })
    expect(all).toHaveLength(10 + 9 + 10 + 9)
    expect(all).not.toContain('#ffffff') // (never the DMs' white or black)
    expect(all).not.toContain('#000000')
  })

  it('plan 142: Create a palette shows it, then replaces the swatches', async () => {
    render(<PlayerColors act={act} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a palette…' }))
    expect(screen.getByRole('img', { name: '10 colours' })).toBeTruthy() // (it opens on ten hues at full)
    fireEvent.change(screen.getByLabelText('Hues'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Saturation layers'), { target: { value: '2' } })
    expect(screen.getByRole('img', { name: '3 colours' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Hues'), { target: { value: '60' } })
    expect(screen.getByRole('button', { name: 'Replace the colours' })).toHaveProperty('disabled', true) // 119: too many
    fireEvent.change(screen.getByLabelText('Hues'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Replace the colours' })) // (players' colours reset unless unticked)
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { swatches: ['#ff0000', '#00ffff', '#bfff80'], reset: true }))
    expect(screen.queryByRole('button', { name: 'Replace the colours' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Create a palette…' }))
    fireEvent.click(screen.getByLabelText("Reset players' colours"))
    fireEvent.click(screen.getByRole('button', { name: 'Replace the colours' }))
    await waitFor(() => expect(updatePlayerColors).toHaveBeenLastCalledWith(4, { swatches: palette({ hues: 10, saturations: 1, values: 1 }) }))
  })

  it('the DM\'s card in Custom shows no swatches, and keeps the last swatch', () => {
    saga = { members, player_colors: { ...rules, mode: 'custom' } }
    const { unmount } = render(<PlayerColors act={act} />)
    expect(screen.queryByRole('list', { name: 'Player swatches' })).toBeNull()
    expect(screen.queryByLabelText('Players may share a colour')).toBeNull()
    unmount()
    saga = { members, player_colors: { ...rules, swatches: [RED] } }
    render(<PlayerColors act={act} />)
    expect(screen.getByRole('button', { name: `Remove ${RED}` })).toHaveProperty('disabled', true)
  })

  it('a player picks a free swatch; a taken one shows whose and can\'t be picked', () => {
    const onPick = vi.fn()
    const bob = members[2]
    const { rerender } = render(<ColorChoice rules={rules} members={members} me={bob} onPick={onPick} />)
    expect(screen.queryByLabelText('Your colour: any color')).toBeNull() // no free pick
    const taken = screen.getByRole('button', { name: `Your colour ${RED}, Ana's` })
    expect(taken).toHaveProperty('disabled', true)
    expect(screen.getByText(/isn't one of this Saga's colours/)).toBeTruthy() // Bob's own, kept
    fireEvent.click(screen.getByRole('button', { name: `Your colour ${ORANGE}` })) // a viewer's: free
    expect(onPick).toHaveBeenCalledWith(ORANGE)
    // Sharing allowed: whose it is still shows, and it can be picked
    rerender(<ColorChoice rules={{ ...rules, repeat: true }} members={members} me={bob} onPick={onPick} />)
    fireEvent.click(screen.getByRole('button', { name: `Your colour ${RED}, Ana's` }))
    expect(onPick).toHaveBeenLastCalledWith(RED)
    // A viewer picks any swatch
    rerender(<ColorChoice rules={rules} members={members} me={members[3]} onPick={onPick} />)
    expect(screen.getByRole('button', { name: `Your colour ${RED}, Ana's` })).toHaveProperty('disabled', false)
  })

  it('a DM picks black, white or any colour; Custom gives the free picker', () => {
    const onPick = vi.fn()
    const { rerender } = render(<ColorChoice rules={rules} members={members} me={members[0]} onPick={onPick} />)
    expect(screen.getAllByLabelText(/or any colour/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Your colour White' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Your colour Black' }))
    expect(onPick).toHaveBeenCalledWith('#000000')
    rerender(<ColorChoice rules={{ ...rules, mode: 'custom' }} members={members} me={members[1]} onPick={onPick} />)
    expect(screen.getByLabelText('Your colour: any color')).toBeTruthy()
  })
})
