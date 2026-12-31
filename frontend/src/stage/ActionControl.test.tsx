import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActionActors, ActionResult } from '../api/types'
import { ActionControl, ALL_GROUPS, allGroups, together } from './StageControls'

const offer = (key: string, name: string) => ({ key, name, description: '', can: true }) as unknown as ActionActors['group'][number]['actions'][number]
const groups: ActionActors['group'] = [
  { id: 4, name: 'The party', actions: [offer('roll_initiative', 'Roll initiative'), offer('party_long_rest', 'Long rest (party)')] },
  { id: 9, name: 'Goblins', actions: [offer('roll_initiative', 'Roll initiative')] },
]
const result = (name: string, id: number): ActionResult => ({ action: 'Roll initiative', changes: [{ kind: 'character', id, name, key: 'c', variable: 'Initiative', before: 0, after: 12 }] })

const api = vi.hoisted(() => ({ actionActors: vi.fn(), runGroupAction: vi.fn(), runResourceAction: vi.fn() }))
vi.mock('../api', () => ({ api }))

afterEach(() => { vi.clearAllMocks() })

describe("the Stage's Actions control: groups (plan 144)", () => {
  it('"All" has every action some group has; several runs read as one result', () => {
    const all = allGroups(groups)
    expect(all.id).toBe(ALL_GROUPS)
    expect(all.name).toBe('All')
    expect(all.actions.map((a) => a.key)).toEqual(['roll_initiative', 'party_long_rest'])
    expect(together([])).toBeNull()
    expect(together([result('Elara', 1), result('Goblin', 2)])!.changes.map((c) => c.name)).toEqual(['Elara', 'Goblin'])
  })

  it('"All" is first, and runs the action on each group that has it', async () => {
    api.actionActors.mockResolvedValue({ character: [], item: [], group: groups })
    api.runGroupAction.mockImplementation((_saga: number, id: number) => Promise.resolve(result(id === 4 ? 'Elara' : 'Goblin', id)))
    render(<ActionControl sagaId={5} />)
    const which = await screen.findByLabelText('Which one') as HTMLSelectElement
    expect([...which.options].map((o) => o.textContent)).toEqual(['All', 'The party', 'Goblins'])
    expect(which.value).toBe(String(ALL_GROUPS))
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(api.runGroupAction).toHaveBeenCalledTimes(2))
    expect(api.runGroupAction.mock.calls.map((call) => [call[1], call[2]])).toEqual([[4, 'roll_initiative'], [9, 'roll_initiative']])
    // An action only one group has runs on that one
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'party_long_rest' } })
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(api.runGroupAction).toHaveBeenCalledTimes(3))
    expect(api.runGroupAction.mock.calls[2].slice(1, 3)).toEqual([4, 'party_long_rest'])
  })
})
