import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StageSetView } from '../../../api/types'
import AbilityEfxInspector from './AbilityEfxInspector'
import AbilityEfxView from './AbilityEfxView'
import { captionOf, placeOf, toPlay, type AbilityEfxContent, type AbilityUse } from './types'

const updateSet = vi.fn(() => Promise.resolve({}))
const setCommand = vi.fn(() => Promise.resolve({}))
vi.mock('../../../api', () => ({ api: { updateSet: (...a: unknown[]) => updateSet(...(a as [])), setCommand: (...a: unknown[]) => setCommand(...(a as [])) } }))
vi.mock('../../../saga/SagaContext', () => ({ useSaga: () => ({ saga: { groups: [], members: [] } }) }))

const spell = { id: 1, name: 'Fireball', level: 3, school: 'Evocation', sigil_params: {} }
const use = (id: number, more: Partial<AbilityUse> = {}): AbilityUse => ({
  id, age: 1, by: 'Elara', player: 'Ana', resource_id: 4, actor_ids: [], color: '#e2604f', name: 'Fireball', note: '', level: 3, spell, ...more,
})
const content = (more: Partial<AbilityEfxContent> = {}): AbilityEfxContent => ({
  sigil: true, animate: true, particles: true, names: true, place: 'caster', size: 60, film: 80, seconds: 3, uses: [], player: 'v1', ...more,
})
const set = (c: AbilityEfxContent): StageSetView => ({ id: 2, type: 'ability_efx', name: 'EFX', x: 0, y: 0, width: 1000, height: 600, layer: 1, content: c })
const view = (c: AbilityEfxContent, mode: 'view' | 'build' = 'view') =>
  <AbilityEfxView set={set(c)} mode={mode} selectedActorId={null} onSelectActor={() => undefined} attention={null} />

afterEach(() => { vi.useRealTimers() })

describe('EFX: abilities and spells (plan 122)', () => {
  it('plays what just happened, once; what was there on arriving is history', () => {
    const seen = new Set<number>([1])
    expect(toPlay([use(1), use(2), use(3, { age: 40 })], seen, false).map((u) => u.id)).toEqual([2, 3])
    expect(toPlay([use(2), use(3, { age: 40 })], new Set(), true).map((u) => u.id)).toEqual([2])
  })

  it('says who and what, and the level when it is used higher', () => {
    expect(captionOf(use(1))).toEqual({ who: 'Elara', what: 'Fireball', level: '' })
    expect(captionOf(use(1, { level: 5 }))).toEqual({ who: 'Elara', what: 'Fireball', level: 'level 5' })
    expect(captionOf(use(1, { by: null, spell: null }))).toEqual({ who: '', what: 'Fireball', level: '' })
  })

  it("shows on the caster's card when it is on the Stage, else at the centre", () => {
    const card = { left: 100, top: 50, width: 150, height: 210 }
    expect(placeOf({ place: 'caster', size: 60 }, 1000, 600, card)).toEqual({ box: card, on: 'caster' })
    expect(placeOf({ place: 'caster', size: 60 }, 1000, 600, null)).toEqual({ box: { left: 320, top: 120, width: 360, height: 360 }, on: 'center' })
    expect(placeOf({ place: 'center', size: 100 }, 1000, 600, card)).toEqual({ box: { left: 200, top: 0, width: 600, height: 600 }, on: 'center' })
  })

  it('with the sigil off shows the name for its seconds, then goes; a new use shows next', () => {
    vi.useFakeTimers()
    const first = content({ sigil: false, seconds: 2, uses: [use(1, { age: 30 })] })
    const { container, rerender } = render(view(first))
    const shown = () => container.querySelector('.ability-use.showing')
    expect(shown()).toBeNull() // history
    expect(container.querySelector('iframe')).toBeNull()
    rerender(view({ ...first, uses: [use(1, { age: 31 }), use(2, { name: 'Shield', by: 'Borin' })] }))
    expect(shown()).not.toBeNull()
    expect(container.querySelector('.ability-name')!.textContent).toBe('Shield')
    expect(screen.getByRole('status').textContent).toBe('Borin')
    act(() => { vi.advanceTimersByTime(3500) })
    expect(shown()).toBeNull()
  })

  it('draws the sigil in the sigil player (a sandboxed frame, asked by its version)', () => {
    const { container } = render(view(content({ uses: [] }), 'build'))
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
    expect(frame.getAttribute('src')).toContain('/api/spellbooks/sigil?v=v1')
    expect(container.textContent).toContain('Abilities and spells show here')
  })

  it('its settings: what shows, where, Test and Clear', () => {
    const editor = { sagaId: 1, run: (action: () => Promise<unknown>) => action() }
    render(<AbilityEfxInspector set={set(content())} editor={editor as never} selectedActorId={null} onSelectActor={() => undefined} />)
    fireEvent.click(screen.getByLabelText(/Animated/))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { animate: false } })
    fireEvent.click(screen.getByRole('button', { name: 'Centre of the screen' }))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { place: 'center' } })
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    expect(setCommand).toHaveBeenLastCalledWith(1, 2, 'test')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(setCommand).toHaveBeenLastCalledWith(1, 2, 'clear')
  })
})
