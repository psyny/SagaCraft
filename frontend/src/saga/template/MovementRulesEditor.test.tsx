import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_RULES } from '../../maps/movement'
import MovementRulesEditor from './MovementRulesEditor'

vi.mock('../SagaContext', () => ({
  useSaga: () => ({
    ruleset: {
      kinds: { character: { types: { pc: { attributes: [
        { key: 'speed', name: 'Speed', type: 'number' }, { key: 'size', name: 'Size', type: 'choice' }, { key: 'name', name: 'Name', type: 'text' },
      ] } } } },
      archetypes: [],
    },
  }),
}))

describe("the template's movement rules (plan 62)", () => {
  it('saves each change at once, for its kind of map', () => {
    const onSave = vi.fn(() => Promise.resolve(true))
    render(<MovementRulesEditor map="world" rules={DEFAULT_RULES} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: '1, 2, 1…' }))
    expect(onSave).toHaveBeenLastCalledWith('world', { diagonals: 'alternating' })
    // A mode's own speed: a character's number variable; the size: a text or choice one
    fireEvent.change(screen.getByLabelText('Climbing: its speed'), { target: { value: 'speed' } })
    expect(onSave).toHaveBeenLastCalledWith('world', { modes: DEFAULT_RULES.modes.map((m) => (m.key === 'climb' ? { ...m, speed: 'speed' } : m)) })
    expect(screen.getByRole('option', { name: 'Size' })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Flying allowed'))
    expect(onSave).toHaveBeenLastCalledWith('world', { modes: DEFAULT_RULES.modes.map((m) => (m.key === 'fly' ? { ...m, on: true } : m)) })
    // Other creatures: only what changed is sent
    fireEvent.click(screen.getAllByLabelText('Through ones of its size')[1])
    expect(onSave).toHaveBeenLastCalledWith('world', { passage: { enemy: { equal: true } } })
  })

  it('explains when the local movement rules apply', () => {
    render(<MovementRulesEditor map="local" rules={undefined} onSave={vi.fn()} />)
    expect(screen.getByText(/Map type is Local map/)).toBeTruthy()
  })
})
