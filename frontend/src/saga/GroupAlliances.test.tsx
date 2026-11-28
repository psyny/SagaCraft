import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterGroup } from '../api/types'
import GroupAlliances, { allianceGraph } from './GroupAlliances'

const group = (id: number, name: string, alliances: Record<string, 'ally' | 'enemy'> = {}, player_party = false): CharacterGroup =>
  ({ id, name, player_party, active: false, favorite: false, color: '#6cc9e0', sort_order: id, members: [], alliances, created_at: null })

const groups = [
  group(1, 'Party', { 2: 'enemy', 3: 'ally' }, true),
  group(2, 'Goblins', { 1: 'enemy', 4: 'ally' }),
  group(3, 'Court', { 1: 'ally' }),
  group(4, 'Wolves', { 2: 'ally' }),
]

describe("a group's alliances (plan 62)", () => {
  it('lists the other groups: allies, neutral, enemies, each change sent at once', () => {
    const onSet = vi.fn()
    render(<GroupAlliances group={groups[0]} groups={groups} onSet={onSet} />)
    expect(screen.getByText('Goblins').closest('li')!.className).toContain('state-enemy')
    expect(screen.getByText('Wolves').closest('li')!.className).toContain('state-neutral')
    fireEvent.click(screen.getAllByRole('button', { name: 'Allies' })[2]) // Wolves
    expect(onSet).toHaveBeenCalledWith(4, 'ally')
  })

  it('draws the graph around the group, so many steps out', () => {
    const one = allianceGraph(groups, 1, 1)
    expect(one.nodes.map((n) => n.name).sort()).toEqual(['Court', 'Goblins', 'Party'])
    expect(one.edges.map((e) => e.label).sort()).toEqual(['Allies', 'Enemies'])
    expect(allianceGraph(groups, 1, 2).nodes).toHaveLength(4) // the goblins' wolves
    expect(allianceGraph(groups, 4, 0).nodes).toHaveLength(4) // every group
    expect(one.nodes.find((n) => n.name === 'Party')?.start).toBe(true)
  })
})
