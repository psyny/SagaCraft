import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ConditionChip, ConditionDef } from '../../api/types'
import { describeAction } from '../actions'
import ConditionChips from './ConditionChips'
import { badgeOf, sortedConditions, timeOf } from './conditions'

vi.mock('../../api', () => ({ api: {} }))

const chip = (over: Partial<ConditionChip>): ConditionChip => ({
  id: 'a1', key: 'poisoned', name: 'Poisoned', icon: '🤢', color: '#52c06e', level: 1, levels: 1, rounds: null, turns: null,
  until: null, fight: false, source: null, params: [], description: 'Disadvantage on attack rolls.', ad_hoc: false, ...over,
})
const def = (key: string, name: string): ConditionDef => ({
  key, name, icon: name[0], color: '#9b7bd8', description: '', who: 'players', unique: 'character', levels: 1, params: [],
  defeated: 'paused', modifiers: [], effects: [], ends: [],
})

describe('conditions', () => {
  it('badges a level, else the time left; says how long it lasts', () => {
    expect(badgeOf(chip({ levels: 6, level: 2, rounds: 3 }))).toBe('2')
    expect(badgeOf(chip({ rounds: 3 }))).toBe('3')
    expect(badgeOf(chip({}))).toBeNull()
    expect(timeOf(chip({ rounds: 1 }))).toBe('1 round left')
    expect(timeOf(chip({ until: 'start', source: 'Thorin' }))).toBe("until Thorin's next turn starts")
    expect(timeOf(chip({}))).toBe('until taken off')
  })

  it('puts the recent ones first, then by name, and searches', () => {
    const defs = [def('prone', 'Prone'), def('blinded', 'Blinded'), def('stunned', 'Stunned')]
    expect(sortedConditions(defs, ['stunned'], '').map((d) => d.key)).toEqual(['stunned', 'blinded', 'prone'])
    expect(sortedConditions(defs, [], 'pro').map((d) => d.key)).toEqual(['prone'])
  })

  it('describes an action\'s Conditions lines', () => {
    const lines = describeAction({ on: 'character', costs: [], changes: [], triggers: [],
      conditions: [{ do: 'apply', condition: 'hexed', target: 'picked', rounds: 10 }, { do: 'level_down', condition: 'exhaustion', target: 'self' }] },
    (_, k) => k, (k) => k, (k) => ({ hexed: 'Hexed', exhaustion: 'Exhaustion' } as Record<string, string>)[k] ?? k)
    expect(lines).toEqual(['Puts on Hexed, 10 rounds (on whom it asks)', 'A level less of Exhaustion'])
  })

  it('draws chips as icons with a badge; one opens its tray (players: no controls)', () => {
    render(<ConditionChips style="icons" value={{ creature: ['character', 1], chips: [chip({ rounds: 2 }), chip({ id: 'b', name: 'Prone', icon: '🛌' })] }} />)
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.getByText('2')).toBeTruthy() // the rounds left
    fireEvent.click(screen.getByLabelText('Poisoned'))
    expect(screen.getByText('Disadvantage on attack rolls.')).toBeTruthy()
    expect(screen.queryByText('✕ Take off')).toBeNull()
  })

  it('lists them on sheets', () => {
    render(<ConditionChips style="list" value={{ creature: ['instance', 4], chips: [chip({ levels: 6, level: 3, name: 'Exhaustion', source: 'The desert' })] }} />)
    expect(screen.getByText('Exhaustion 3')).toBeTruthy()
    expect(screen.getByText(/The desert/)).toBeTruthy()
  })
})
