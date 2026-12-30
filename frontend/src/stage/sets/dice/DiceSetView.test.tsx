import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { StageSetView } from '../../../api/types'
import DiceSetView, { rollAs, waiting } from './DiceSetView'
import { AskForm, parseValues, Prompts } from './RollRequests'
import { placeNames, pools } from './Spotlight'
import type { DiceContent } from './types'

const act = vi.fn(() => Promise.resolve({ ok: true }))
vi.mock('../../../api', () => ({ api: { act: (...a: unknown[]) => act(...(a as [])) } }))
vi.mock('../../../dice/DiceScene', () => ({ default: () => null }))
vi.mock('../../../saga/SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 4, saga: { me: { role: 'player', member_id: 7 } } }) }))

const types = [
  { id: 'd20', name: 'd20', dice: [{ count: 1, sides: 20 }], read: 'sum' as const, x: 0, modifier: 0, label: '1d20' },
  { id: 'adv', name: 'Advantage', dice: [{ count: 2, sides: 20 }], read: 'highest' as const, x: 0, modifier: 0, label: '2d20 (highest)' },
]
const die = (id: number, type_id: string, member_id = 7) => ({ id, group: 1, type_id, sides: 20, member_id, member: 'Ana', color: '#e2604f', style: 'minimal' })
const content: DiceContent = {
  roll_types: types, can_roll: true,
  tray: [die(1, 'adv'), die(2, 'adv'), die(3, 'adv'), die(4, 'adv'), die(5, 'd20')],
  rolls: [{ id: 9, seed: 1, member_id: 8, by: 'Bob', color: '#5bb98c', at: 0, groups: [
    { group: 3, type_id: 'adv', name: 'Advantage', label: '2d20 (highest)', member: 'Bob', color: '#5bb98c', style: 'minimal',
      dice: [{ id: 6, sides: 20, value: 4, counted: false }, { id: 7, sides: 20, value: 17, counted: true }], result: 17 },
  ] }],
}
const set: StageSetView = { id: 2, type: 'dice', name: 'Dice', x: 0, y: 0, width: 900, height: 520, layer: 1, content }

describe('the dice tray', () => {
  it('counts what you are about to roll, by roll type', () => {
    expect(waiting(content, 7)).toEqual({ adv: 2, d20: 1 })
    expect(waiting(content, 8)).toEqual({})
  })

  it('puts each roll in a row (who, then each roll type\'s result over its button), the controls and badges at the bottom', async () => {
    const { container } = render(<DiceSetView set={set} mode="view" selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    const tray = container.querySelector('.dice-tray')!
    expect(tray.querySelector('.dice-tray-who')!.textContent).toContain('Bob')
    const cells = [...tray.querySelectorAll('.dice-tray-cell')].map((c) => c.textContent)
    expect(cells[0]).toBe('') // no d20 in Bob's roll
    expect(cells[1]).toContain('17') // Advantage, in its column
    // Badges: how many of each you'll roll; a click takes one back
    fireEvent.click(screen.getByRole('button', { name: 'One Advantage less (2)' }))
    expect(act).toHaveBeenCalledWith(4, 2, 'tray.take', { type_id: 'adv' })
    fireEvent.click(screen.getByRole('button', { name: 'd20' }))
    // (The die added goes with the next click on the tray, each request once the one before it is answered)
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }))
    await waitFor(() => expect(act).toHaveBeenCalledWith(4, 2, 'tray.add', { type_ids: ['d20'] }))
    await waitFor(() => expect(act).toHaveBeenCalledWith(4, 2, 'roll', {}))
    // Players don't clear every row
    expect(screen.queryByRole('button', { name: 'Clear every row' })).toBeNull()
    // Minimized: only the button that opens it again
    fireEvent.click(screen.getByRole('button', { name: 'Minimize the tray' }))
    expect(screen.queryByRole('button', { name: 'd20' })).toBeNull()
    expect(container.querySelector('.dice-tray-who')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show the dice tray' }))
    expect(screen.getByRole('button', { name: 'd20' })).toBeInTheDocument()
  })

  it('rolls as a character: the first of yours unless you picked another (plan 120)', async () => {
    expect(rollAs([{ id: 5, name: 'Thorin' }, { id: 6, name: 'Wolf' }], null, false)).toBe(5)
    expect(rollAs([{ id: 5, name: 'Thorin' }, { id: 6, name: 'Wolf' }], 6, false)).toBe(6)
    expect(rollAs([{ id: 5, name: 'Thorin' }], 9, false)).toBe(5) // no longer yours
    expect(rollAs([], null, false)).toBeNull()
    expect(rollAs([{ id: 5, name: 'Thorin' }], null, true)).toBeNull() // the DM: themself
    localStorage.clear()
    act.mockClear()
    render(<DiceSetView set={{ ...set, content: { ...content, roll_as: [{ id: 5, name: 'Thorin' }, { id: 6, name: 'Wolf' }] } }} mode="view" selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    expect((screen.getByLabelText('Roll as') as HTMLSelectElement).value).toBe('5')
    fireEvent.change(screen.getByLabelText('Roll as'), { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }))
    await waitFor(() => expect(act).toHaveBeenCalledWith(4, 2, 'roll', { as: 6 }))
  })

  it('shows only the results to whoever can\'t roll', () => {
    render(<DiceSetView set={{ ...set, content: { ...content, can_roll: false, tray: [] } }} mode="view" selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    expect(screen.queryByRole('button', { name: 'Roll' })).toBeNull()
    expect(screen.getByText('Advantage')).toBeInTheDocument() // the column's name, under its results
  })
})

describe('roll requests', () => {
  const request = { id: 20, label: 'Stealth', thing: 'Stealth', dice: '1d20', sides: [20], prompts: [{ id: 21, resource_id: 5, name: 'Thorin', bonus: 3, mine: true }] }

  it('gives a player their prompt to click, and shows the answer with its sum', () => {
    const answered = { id: 10, seed: 2, member_id: 7, by: 'Thorin', player: 'Ana', color: '#e2604f', at: 0, groups: [
      { group: 30, type_id: 'd20', name: 'Stealth', label: '1d20', member: 'Ana', color: '#e2604f', style: 'minimal',
        dice: [{ id: 31, sides: 20, value: 12, counted: true }], result: 15, request: { character: 'Thorin', thing: 'Stealth', natural: 12, bonus: 3, rolled_by: 'The DM' } },
    ] }
    // They don't roll on the tray (who rolls), and answer anyway
    const { container } = render(<DiceSetView set={{ ...set, content: { ...content, can_roll: false, tray: [], requests: [request], rolls: [answered] } }}
      mode="view" selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth for Thorin' }))
    expect(act).toHaveBeenCalledWith(4, 2, 'request.roll', { prompt_id: 21 })
    expect(container.querySelector('.dice-tray-who')!.textContent).toContain('Thorin· Stealth (rolled by The DM)')
    expect(container.querySelector('.dice-sum')!.textContent).toBe('12 +3')
    expect(screen.queryByRole('button', { name: 'Ask for a roll' })).toBeNull() // the DM's
  })

  it('gives the DM every prompt: roll it, pick its dice, call it off', () => {
    const onRoll = vi.fn(), onPreset = vi.fn(), onDismiss = vi.fn()
    const two = { ...request, prompts: [{ ...request.prompts[0], forced: [17] }, { id: 22, resource_id: 6, name: 'Lia', bonus: -1, mine: false, forced: null }] }
    render(<Prompts requests={[two]} isDm disabled={false} onRoll={onRoll} onPreset={onPreset} onDismiss={onDismiss} />)
    expect(screen.getByRole('button', { name: "What Thorin's dice land on" }).textContent).toBe('→ 17')
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth for Lia' }))
    expect(onRoll).toHaveBeenCalledWith(two.prompts[1])
    fireEvent.click(screen.getByRole('button', { name: "What Lia's dice land on" }))
    expect(onPreset).toHaveBeenCalledWith(two, two.prompts[1])
    fireEvent.click(screen.getByRole('button', { name: "Call off Lia's roll" }))
    expect(onDismiss).toHaveBeenCalledWith({ prompt_id: 22 })
    fireEvent.click(screen.getByRole('button', { name: 'Call off Stealth' }))
    expect(onDismiss).toHaveBeenCalledWith({ request_id: 20 })
  })

  it('asks the active party by default, in two clicks the next time', () => {
    const options = { variables: [{ key: 'stealth', name: 'Stealth' }], characters: [{ id: 5, name: 'Thorin', player: true }, { id: 9, name: 'Goblin', player: false }],
      groups: [{ id: 1, name: 'Heroes', color: '#6cc9e0', party: true, resource_ids: [5] }] }
    const onAsk = vi.fn()
    const { unmount } = render(<AskForm types={types} options={options} draft={null} onAsk={onAsk} onClose={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Thorin' })).toBeDisabled() // in the picked group already
    fireEvent.change(screen.getByLabelText("What's added"), { target: { value: 'stealth' } })
    fireEvent.click(screen.getByRole('button', { name: 'Goblin' }))
    fireEvent.change(screen.getByLabelText('The dice land on'), { target: { value: '17' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    const [args, draft] = onAsk.mock.calls[0]
    expect(args).toEqual({ type_id: 'd20', variable: 'stealth', label: '', group_ids: [1], resource_ids: [9], values: [17] })
    unmount()
    render(<AskForm types={types} options={options} draft={draft} onAsk={onAsk} onClose={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(onAsk.mock.calls[1][0]).toEqual({ ...args, values: null }) // the same again, the dice free
  })

  it('reads the numbers typed for the dice', () => {
    expect(parseValues('3, 5')).toEqual([3, 5])
    expect(parseValues(' 17 ')).toEqual([17])
    expect(parseValues('')).toBeNull()
  })
})

describe('dice added', () => {
  const props = { mode: 'view' as const, selectedActorId: null, onSelectActor: () => undefined, attention: null }

  it('show at once and go to the server together, with the next click on the tray', async () => {
    let answer: (v: { ok: boolean }) => void = () => undefined
    act.mockClear()
    act.mockImplementationOnce(() => new Promise((r) => { answer = r }))
    const { rerender } = render(<DiceSetView set={set} {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'd20' }))
    fireEvent.click(screen.getByRole('button', { name: 'd20' }))
    fireEvent.click(screen.getByRole('button', { name: 'Advantage' }))
    // Counted before anything is sent (one d20 and two Advantage were waiting)
    expect(screen.getByRole('button', { name: 'One d20 less (3)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'One Advantage less (3)' })).toBeInTheDocument()
    expect(act).not.toHaveBeenCalled()
    // One less of what isn't sent yet never reaches the server
    fireEvent.click(screen.getByRole('button', { name: 'One Advantage less (3)' }))
    expect(screen.getByRole('button', { name: 'One Advantage less (2)' })).toBeInTheDocument()
    expect(act).not.toHaveBeenCalled()
    // Roll: the dice in one request, then the roll once it's answered
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }))
    expect(act).toHaveBeenCalledTimes(1)
    expect(act).toHaveBeenCalledWith(4, 2, 'tray.add', { type_ids: ['d20', 'd20'] })
    answer({ ok: true })
    await waitFor(() => expect(act).toHaveBeenCalledWith(4, 2, 'roll', {}))
    // The Set comes back with them: the server's dice take their place (no die counted twice)
    rerender(<DiceSetView set={{ ...set, content: { ...content, tray: [...content.tray, die(11, 'd20'), die(12, 'd20')] } }} {...props} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'One d20 less (3)' })).toBeInTheDocument())
  })

  it('go by themselves a second after the last one', () => {
    vi.useFakeTimers()
    try {
      act.mockClear()
      render(<DiceSetView set={set} {...props} />)
      fireEvent.click(screen.getByRole('button', { name: 'd20' }))
      vi.advanceTimersByTime(700)
      fireEvent.click(screen.getByRole('button', { name: 'd20' }))
      vi.advanceTimersByTime(700)
      expect(act).not.toHaveBeenCalled() // the second die started the wait again
      vi.advanceTimersByTime(400)
      expect(act).toHaveBeenCalledWith(4, 2, 'tray.add', { type_ids: ['d20', 'd20'] })
    } finally { vi.useRealTimers() }
  })
})

describe('the spotlight', () => {
  it('lights dice close to each other in one pool', () => {
    expect(pools([[0, 0, 10], [300, 0, 10]], 12)).toEqual([[0, 0, 10], [300, 0, 10]])
    expect(pools([[0, 0, 10], [24, 0, 10], [300, 0, 10]], 12)).toEqual([[12, 0, 22], [300, 0, 10]])
    expect(pools([[0, 0, 30], [5, 0, 10]], 12)).toEqual([[0, 0, 30]]) // one inside the other
    expect(pools([], 12)).toEqual([])
  })

  it('names each roller once in a pool, by one of their dice, off the dice and the other names', () => {
    const who = new Map([[1, { name: 'Ana', color: '#e2604f' }], [2, { name: 'Ana', color: '#e2604f' }], [3, { name: 'Bob', color: '#5bb98c' }], [4, { name: 'Bob', color: '#5bb98c' }]])
    // Ana's two dice and one of Bob's share a pool; Bob's other die lies alone
    const dice: [number, number, number, number][] = [[100, 100, 30, 1], [150, 100, 30, 2], [125, 150, 30, 3], [600, 100, 30, 4]]
    const labels = placeNames(dice, pools(dice, 12), who, 900, 500)
    expect(labels.map((l) => l.name)).toEqual(['Ana', 'Bob', 'Bob'])
    const boxes = labels.map((l) => ({ x: l.x - (l.name.length * l.size * 0.6 + 8) / 2, y: l.y - l.size * 0.125, w: l.name.length * l.size * 0.6 + 8, h: l.size * 1.25 }))
    for (const b of boxes) {
      for (const [cx, cy, r] of dice) {
        expect(Math.hypot(cx - Math.max(b.x, Math.min(cx, b.x + b.w)), cy - Math.max(b.y, Math.min(cy, b.y + b.h)))).toBeGreaterThanOrEqual(r * 0.9)
      }
    }
    const [a, b] = boxes
    expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
    // A die alone: its name right under it
    expect(labels[2]).toMatchObject({ x: 600, y: expect.closeTo(100 + 30 * 0.95 + 11 * 0.125, 1) })
  })

  it('is the DM\'s: a player has no button for it', () => {
    render(<DiceSetView set={{ ...set, content: { ...content, spotlight: 5 } }} mode="view" selectedActorId={null} onSelectActor={() => undefined} attention={null} />)
    expect(screen.queryByRole('button', { name: 'Light the rolled dice' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Turn the spotlight off' })).toBeNull()
  })
})
