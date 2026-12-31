import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActionActors, ActionResult } from '../api/types'
import { ActionControl, ALL_GROUPS, allGroups, groupsHere } from './StageControls'

const offer = (key: string, name: string) => ({ key, name, description: '', can: true }) as unknown as ActionActors['group'][number]['actions'][number]
const groups: ActionActors['group'] = [
  { id: 4, name: 'The party', actions: [offer('roll_initiative', 'Roll initiative'), offer('party_long_rest', 'Long rest (party)')] },
  { id: 9, name: 'Goblins', actions: [offer('roll_initiative', 'Roll initiative')] },
]
const result = (name: string, id: number): ActionResult => ({ action: 'Roll initiative', changes: [{ kind: 'character', id, name, key: 'c', variable: 'Initiative', before: 0, after: 12 }] })

const api = vi.hoisted(() => ({ actionActors: vi.fn(), runGroupAction: vi.fn(), runGroupsAction: vi.fn(), runResourceAction: vi.fn() }))
vi.mock('../api', () => ({ api }))

afterEach(() => { vi.clearAllMocks() })

describe("the Stage's Actions control: groups (plan 144)", () => {
  it('"All" has every action some group on the Stage has', () => {
    const all = allGroups(groups)
    expect(all.id).toBe(ALL_GROUPS)
    expect(all.name).toBe('All')
    expect(all.actions.map((a) => a.key)).toEqual(['roll_initiative', 'party_long_rest'])
    // Plan 145: a group with nobody on the Stage is left out of "All"
    const some = [{ ...groups[0], on_stage: false }, { ...groups[1], on_stage: true }]
    expect(groupsHere(some).map((g) => g.id)).toEqual([9])
    expect(allGroups(some).actions.map((a) => a.key)).toEqual(['roll_initiative'])
  })

  it('"All" is first, and runs the action in one go on each group that has it', async () => {
    api.actionActors.mockResolvedValue({ character: [], item: [], group: groups })
    api.runGroupsAction.mockResolvedValue(result('Elara', 4))
    render(<ActionControl sagaId={5} stageId={7} />)
    const which = await screen.findByLabelText('Which one') as HTMLSelectElement
    expect([...which.options].map((o) => o.textContent)).toEqual(['All', 'The party', 'Goblins'])
    expect(which.value).toBe(String(ALL_GROUPS))
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(api.runGroupsAction).toHaveBeenCalledTimes(1))
    expect(api.actionActors).toHaveBeenCalledWith(5, 7)
    expect(api.runGroupsAction.mock.calls[0].slice(1, 3)).toEqual([[4, 9], 'roll_initiative'])
    // An action only one group has runs on that one
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'party_long_rest' } })
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(api.runGroupsAction).toHaveBeenCalledTimes(2))
    expect(api.runGroupsAction.mock.calls[1].slice(1, 3)).toEqual([[4], 'party_long_rest'])
    expect(api.runGroupAction).not.toHaveBeenCalled()
  })

  it('"All" covers only the groups with a character on the Stage, and goes when none has', async () => {
    api.actionActors.mockResolvedValue({ character: [], item: [], group: [{ ...groups[0], on_stage: false }, { ...groups[1], on_stage: true }] })
    api.runGroupsAction.mockResolvedValue(result('Goblin', 9))
    const first = render(<ActionControl sagaId={5} stageId={7} />)
    const which = await screen.findByLabelText('Which one') as HTMLSelectElement
    expect([...which.options].map((o) => o.textContent)).toEqual(['All', 'The party', 'Goblins'])
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(api.runGroupsAction).toHaveBeenCalledTimes(1))
    expect(api.runGroupsAction.mock.calls[0][1]).toEqual([9])
    first.unmount()
    api.actionActors.mockResolvedValue({ character: [], item: [], group: groups.map((g) => ({ ...g, on_stage: false })) })
    render(<ActionControl sagaId={5} stageId={7} />)
    const now = await screen.findByLabelText('Which one') as HTMLSelectElement
    expect([...now.options].map((o) => o.textContent)).toEqual(['The party', 'Goblins'])
  })
})
