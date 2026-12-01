import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ConditionChip, ConditionDef, SagaTemplateView } from '../../api/types'
import { TokenConditions } from '../../maps/MapTokens'
import ConditionsTab from '../template/ConditionsTab'
import { ChipIcon } from './ConditionChips'
import { backgroundOf, letterColor } from './conditions'
import ShapePicker from './ShapePicker'
import { searchShapes, shapeOf, SHAPES, suggestShape } from './shapes'

vi.mock('../../api', () => ({ api: {} }))

const chip = (over: Partial<ConditionChip>): ConditionChip => ({
  id: 'a1', key: 'burning', name: 'Burning', icon: 'B', color: '#ff9a3c', level: 1, levels: 1, rounds: null, turns: null,
  until: null, fight: false, source: null, params: [], description: '', ad_hoc: false, ...over,
})

describe('The shape library (plan 91)', () => {
  it('has 50 shapes: 5 modern, 5 futuristic, each named, tagged and drawn; keys the server takes', () => {
    expect(SHAPES).toHaveLength(50)
    expect(new Set(SHAPES.map((s) => s.key)).size).toBe(50)
    expect(SHAPES.filter((s) => s.era === 'modern')).toHaveLength(5)
    expect(SHAPES.filter((s) => s.era === 'future')).toHaveLength(5)
    for (const shape of SHAPES) {
      expect(shape.key).toMatch(/^[a-z0-9_]{1,40}$/) // domain/conditions.py's
      expect(shape.tags.length).toBeGreaterThan(2)
      expect(shape.parts.length).toBeGreaterThan(0)
      for (const part of shape.parts) expect(part.d).toMatch(/^[MmLlHhVvCcQqAaZz0-9.\s-]+$/)
    }
  })

  it('searches names first, then tags and eras; suggests one for a name', () => {
    expect(searchShapes('fire')[0].key).toBe('burning')
    expect(searchShapes('blind')[0].key).toBe('blinded')
    expect(searchShapes('fear').map((s) => s.key)).toContain('frightened')
    expect(searchShapes('sci-fi').map((s) => s.key)).toEqual(['hacked', 'irradiated', 'drained', 'zero_g', 'jammed'])
    expect(searchShapes('modern')).toHaveLength(5)
    expect(searchShapes('modern poli').map((s) => s.key)).toEqual(['handcuffed'])
    expect(searchShapes('')).toHaveLength(50)
    expect(searchShapes('xyzzy')).toEqual([])
    expect(suggestShape('Poisoned')?.key).toBe('poisoned')
    expect(suggestShape("Hunter's Mark")?.key).toBe('marked')
    expect(suggestShape('On fire')?.key).toBe('burning')
    expect(suggestShape('Qq')).toBeUndefined()
    expect(shapeOf('nope')).toBeUndefined()
  })

  it('keeps the old look by default: the colour, dark, under a light letter', () => {
    expect(backgroundOf('#9b7bd8')).toBe('#362b48') // as the server's
    expect(letterColor('#362b48')).toBe('#ece6da')
    expect(letterColor('#f5e9b8')).toBe('#15121a') // a light background: a dark letter
  })
})

describe('Condition icons (plan 91)', () => {
  it('draw the letter, or the shape in the details colour on the background', () => {
    const { container, rerender } = render(<ChipIcon chip={chip({})} />)
    expect(container.querySelector('.cond-glyph')!.textContent).toBe('B')
    expect((container.querySelector('.cond-icon') as HTMLElement).style.getPropertyValue('--cond-bg')).toBe(backgroundOf('#ff9a3c'))
    rerender(<ChipIcon chip={chip({ icon_kind: 'shape', shape: 'burning', background: '#2a1208' })} />)
    expect(container.querySelector('.cond-glyph')).toBeNull()
    expect(container.querySelector('svg.cond-shape path')!.getAttribute('fill')).toBe('#ff9a3c')
    expect((container.querySelector('.cond-icon') as HTMLElement).style.getPropertyValue('--cond-bg')).toBe('#2a1208')
    // A shape this browser doesn't know: the letter
    rerender(<ChipIcon chip={chip({ icon_kind: 'shape', shape: 'from_the_future' })} />)
    expect(container.querySelector('.cond-glyph')!.textContent).toBe('B')
  })

  it('on a token\'s edge too', () => {
    const shape = { box: [0, 0, 60, 60] as [number, number, number, number], cx: 30, cy: 30 }
    const { container } = render(<svg><TokenConditions shape={shape as never} value={{ creature: ['character', 1], chips: [
      chip({ icon_kind: 'shape', shape: 'frozen', color: '#6cc6ff', background: '#0e2233' }), chip({ id: 'b', name: 'Prone', icon: 'P' })] }} /></svg>)
    const dots = container.querySelectorAll('.token-cond-dot')
    expect((dots[0] as SVGElement).style.fill).toBe('#0e2233')
    expect(container.querySelector('.token-conditions path')!.getAttribute('stroke')).toBe('#6cc6ff')
    expect(container.querySelector('.token-conditions text')!.textContent).toBe('P')
  })
})

describe('Picking a condition\'s icon (plan 91)', () => {
  it('the picker searches and picks; Enter takes the first', () => {
    const onPick = vi.fn()
    render(<ShapePicker value="burning" color="#ff9a3c" background="#2a1208" onPick={onPick} />)
    expect(screen.getAllByRole('option')).toHaveLength(50)
    expect(screen.getByRole('option', { name: 'Burning' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.change(screen.getByLabelText('Search shapes'), { target: { value: 'cold' } })
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['Frozen'])
    fireEvent.click(screen.getByRole('option', { name: 'Frozen' }))
    expect(onPick).toHaveBeenLastCalledWith('frozen')
    fireEvent.change(screen.getByLabelText('Search shapes'), { target: { value: 'radiation' } })
    fireEvent.keyDown(screen.getByLabelText('Search shapes'), { key: 'Enter' })
    expect(onPick).toHaveBeenLastCalledWith('irradiated')
  })

  it('the editor: Letter or Shape (its name\'s best match first), two colours, sent with Save', async () => {
    const poisoned: ConditionDef = {
      key: 'poisoned', name: 'Poisoned', icon: 'P', color: '#52c06e', description: '', who: 'players', unique: 'character',
      levels: 1, params: [], defeated: 'paused', modifiers: [], effects: [], ends: [],
    }
    const view = { template: { kinds: {}, actions: [], conditions: [poisoned] }, own_copy: true, usage: {} } as unknown as SagaTemplateView
    const run = vi.fn(() => Promise.resolve(true))
    render(<ConditionsTab view={view} run={run} error="" />)
    fireEvent.click(screen.getByRole('button', { name: /Poisoned/ }))
    expect(screen.getByLabelText('Letter')).toHaveValue('P')
    // An old condition: its background is its colour's dark
    expect(screen.getByLabelText('Background')).toHaveValue(backgroundOf('#52c06e'))
    fireEvent.click(screen.getByRole('button', { name: 'Shape' }))
    expect(screen.getByRole('button', { name: /Poisoned ▾/ })).toBeTruthy() // its name's match
    fireEvent.click(screen.getByRole('button', { name: /Poisoned ▾/ }))
    fireEvent.change(screen.getByLabelText('Search shapes'), { target: { value: 'skull' } })
    fireEvent.click(screen.getByRole('option', { name: 'Dying' }))
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: '#10251a' } })
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: '#7ee08f' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(run).toHaveBeenCalledWith('condition.update', { key: 'poisoned', changes: expect.objectContaining({
      icon_kind: 'shape', shape: 'dying', background: '#10251a', color: '#7ee08f', icon: 'P' }) })
    await screen.findByRole('button', { name: 'Save' }) // saved
  })
})
