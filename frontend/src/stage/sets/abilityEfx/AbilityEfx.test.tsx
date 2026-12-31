import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StageSetView } from '../../../api/types'
import AbilityEfxInspector from './AbilityEfxInspector'
import AbilityEfxView from './AbilityEfxView'
import { captionOf, detailOf, placeOf, styleOf, toPlay, type AbilityEfxContent, type AbilityUse, type ActionKind, type KindSettings } from './types'

const updateSet = vi.fn(() => Promise.resolve({}))
const setCommand = vi.fn(() => Promise.resolve({}))
const deleteSet = vi.fn(() => Promise.resolve({}))
vi.mock('../../../api', () => ({ api: {
  updateSet: (...a: unknown[]) => updateSet(...(a as [])), setCommand: (...a: unknown[]) => setCommand(...(a as [])), deleteSet: (...a: unknown[]) => deleteSet(...(a as [])),
} }))
vi.mock('../../../saga/SagaContext', () => ({ useSaga: () => ({ saga: { groups: [], members: [] } }) }))

const spell = { id: 1, name: 'Fireball', level: 3, school: 'Evocation', sigil_params: {} }
const use = (id: number, more: Partial<AbilityUse> = {}): AbilityUse => ({
  id, age: 1, kind: 'spell', by: 'Elara', player: 'Ana', resource_id: 4, actor_ids: [], color: '#e2604f', name: 'Fireball', note: '', level: 3, spell, ...more,
})
const kind = (mode: KindSettings['mode'], style: KindSettings['style'], more: Partial<KindSettings> = {}): KindSettings => ({
  mode, style, animate: true, particles: true, names: true, size: 60, film: 80, seconds: 3, draw: 5, ...more,
})
const content = (more: Partial<AbilityEfxContent> = {}, kinds: Partial<Record<ActionKind, KindSettings>> = {}): AbilityEfxContent => ({
  kinds: { spell: kind('caster', 'sigil'), ability: kind('caster', 'info'), common: kind('full', 'info'), system: kind('none', 'info'), ...kinds },
  uses: [], player: 'v1', ...more,
})
const set = (c: AbilityEfxContent): StageSetView => ({ id: 2, type: 'ability_efx', name: 'EFX', x: 0, y: 0, width: 1000, height: 600, layer: 1, content: c })
const view = (c: AbilityEfxContent, mode: 'view' | 'build' = 'view') =>
  <AbilityEfxView set={set(c)} mode={mode} selectedActorId={null} onSelectActor={() => undefined} attention={null} />

afterEach(() => { vi.useRealTimers() })

describe('EFX - Actions (plans 122, 139)', () => {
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
    expect(placeOf({ mode: 'caster', size: 60 }, 1000, 600, card)).toEqual({ box: card, on: 'caster' })
    expect(placeOf({ mode: 'caster', size: 60 }, 1000, 600, null)).toEqual({ box: { left: 320, top: 120, width: 360, height: 360 }, on: 'center' })
    expect(placeOf({ mode: 'full', size: 100 }, 1000, 600, card)).toEqual({ box: { left: 200, top: 0, width: 600, height: 600 }, on: 'center' })
  })

  it('in words, says a short note of its own under the name, else the school', () => {
    expect(detailOf(use(1, { note: 'Bonus Action' }))).toBe('Bonus Action')
    expect(detailOf(use(1, { note: '' }))).toBe('Evocation')
    expect(detailOf(use(1, { note: 'x'.repeat(80), spell: null }))).toBe('')
  })

  it('a kind shown in words shows the name for its seconds, then goes; a new use shows next', () => {
    vi.useFakeTimers()
    const first = content({ uses: [use(1, { age: 30 })] }, { spell: kind('caster', 'info', { seconds: 2 }) })
    const { container, rerender } = render(view(first))
    const shown = () => container.querySelector('.ability-use.showing')
    expect(shown()).toBeNull() // history
    expect(container.querySelector('iframe')).toBeNull() // no kind draws sigils: no player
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
    expect(container.textContent).toContain('What is done shows here')
  })

  it('shows each use as its own kind is set up', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(view(content()))
    rerender(view(content({ uses: [use(5, { kind: 'common', name: 'Long Rest', by: null, spell: null, note: '' })] })))
    const shown = container.querySelector('.ability-use.showing')!
    expect(shown.className).toContain('as-info')
    expect(shown.className).toContain('on-center')
    expect(container.querySelector('.ability-name')!.textContent).toBe('Long Rest')
  })

  it('plan 144: what several characters did at once shows in words on each one\'s card', () => {
    vi.useFakeTimers()
    const cards = [21, 22].map((id) => { const card = document.createElement('div'); card.dataset.cardId = String(id); document.body.append(card); return card })
    const rect = (left: number) => ({ left, top: 40, width: 120, height: 160, right: left + 120, bottom: 200, x: left, y: 40, toJSON: () => ({}) })
    cards.forEach((card, i) => { card.getBoundingClientRect = () => rect(100 + i * 200) as DOMRect })
    const { container, rerender } = render(view(content({}, { common: kind('caster', 'info') })))
    rerender(view(content({ uses: [use(6, { kind: 'common', name: 'Long Rest', by: null, spell: null, note: '', actor_ids: [21, 22],
      targets: [{ resource_id: 1, actor_ids: [21], player: null, group: null }, { resource_id: 2, actor_ids: [22], player: null, group: null }] })] },
      { common: kind('caster', 'info') })))
    expect(container.querySelector('.ability-use.showing.on-caster')).toBeTruthy()
    const others = container.querySelectorAll('[data-testid="ability-use-other"]')
    expect(others).toHaveLength(1) // (the second card: the first is the Set's own box)
    expect(others[0].textContent).toBe('Long Rest')
    cards.forEach((card) => card.remove())
  })

  it('plan 145: a group\'s action with none of its characters here shows nothing; words get their colour\'s outline', () => {
    vi.useFakeTimers()
    const kinds = { common: kind('caster', 'info') }
    const rest = { kind: 'common' as const, name: 'Long Rest', by: null, spell: null, note: '', actor_ids: [], targets: [{ resource_id: 1, actor_ids: [], player: null, group: null }] }
    const { container, rerender } = render(view(content({}, kinds)))
    rerender(view(content({ uses: [use(8, { ...rest, grouped: true })] }, kinds)))
    expect(container.querySelector('.ability-use.showing')).toBeNull()
    act(() => { vi.advanceTimersByTime(500) })
    // (a character's own action still shows at the centre when it has no card)
    rerender(view(content({ uses: [use(8, { ...rest, grouped: true }), use(9, { ...rest, color: '#ffffff' })] }, kinds)))
    const shown = container.querySelector('.ability-use.showing.on-center') as HTMLElement
    expect(shown).toBeTruthy()
    expect(shown.style.getPropertyValue('--use-color')).toBe('#ffffff')
    expect(shown.style.getPropertyValue('--use-outline')).toBe('#808080')
  })

  it('plan 141: the styles cascade: a sigil, else the effect attached, else words', () => {
    const effects = { 7: { seconds: [1, 1] as [number, number], level: true, layers: [{ type: 'glow', solid: false, start: 0, length: 1,
      color: { source: 'player' as const, color: '#ffffff', light: [0, 0] as [number, number], hue: [0, 0] as [number, number] }, params: {} }] } }
    expect(styleOf(kind('caster', 'sigil'), use(1, { effect: 7 }), effects)).toBe('sigil')
    expect(styleOf(kind('caster', 'sigil'), use(1, { effect: 7, spell: null }), effects)).toBe('simple')
    expect(styleOf(kind('caster', 'sigil'), use(1, { spell: null }), effects)).toBe('info')
    expect(styleOf(kind('caster', 'simple'), use(1, { effect: 7 }), effects)).toBe('simple') // (never up to the sigil)
    expect(styleOf(kind('caster', 'simple'), use(1, { effect: 9 }), effects)).toBe('info')
    expect(styleOf(kind('caster', 'info'), use(1, { effect: 7 }), effects)).toBe('info')
    // Played on every character it was done by that has a card here, with the level at its centre; then it goes
    vi.useFakeTimers()
    const cards = [11, 12].map((id) => { const card = document.createElement('div'); card.dataset.cardId = String(id); document.body.append(card); return card })
    const rect = (left: number) => ({ left, top: 40, width: 120, height: 160, right: left + 120, bottom: 200, x: left, y: 40, toJSON: () => ({}) })
    cards.forEach((card, i) => { card.getBoundingClientRect = () => rect(100 + i * 200) as DOMRect })
    const first = content({ effects }, { common: kind('caster', 'simple', { film: 40 }) })
    const { container, rerender } = render(view(first))
    const root = container.querySelector('.ability-efx') as HTMLElement
    Object.defineProperty(root, 'offsetWidth', { value: 1000 })
    root.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
    rerender(view({ ...first, uses: [use(3, { kind: 'common', name: 'Long Rest', spell: null, effect: 7, level: 2, tint: '#22aa66', targets: [
      { resource_id: 4, actor_ids: [11], player: '#4a8fe8', group: '#3fae6a' }, { resource_id: 5, actor_ids: [12], player: null, group: '#3fae6a' },
      { resource_id: 6, actor_ids: [], player: null, group: null }] })] }))
    const played = [...container.querySelectorAll<HTMLElement>('.ability-simple.showing')]
    expect(played.map((p) => p.style.left)).toEqual(['100px', '300px'])
    expect(played[0].querySelector('.ability-simple-level')!.textContent).toBe('2')
    expect(played[0].style.getPropertyValue('--film')).toBe('0.4') // the film behind is the kind's, set on the Stage
    expect(played[0].querySelector('.ability-simple-name')!.textContent).toBe('Long Rest')
    expect(container.querySelector('canvas.action-effect-canvas')).not.toBeNull()
    expect(container.querySelector('.ability-use.showing')).toBeNull()
    act(() => { vi.advanceTimersByTime(2500) })
    expect(container.querySelector('.ability-simple')).toBeNull()
    cards.forEach((card) => card.remove())
  })

  it('its settings: each kind of action its own, Test, Clear and Delete', () => {
    const editor = { sagaId: 1, run: (action: () => Promise<unknown>) => action() }
    render(<MemoryRouter><AbilityEfxInspector set={set(content())} editor={editor as never} selectedActorId={null} onSelectActor={() => undefined} /></MemoryRouter>)
    const section = (name: string) => within(screen.getByRole('region', { name }))
    fireEvent.click(section('Spells').getByLabelText(/Animated/))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { kinds: { spell: { animate: false } } } })
    fireEvent.click(section('Spells').getByRole('button', { name: 'Info only' }))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { kinds: { spell: { style: 'info' } } } })
    // What has no sigil is Simplified or in words; a kind that isn't shown has nothing else to set
    expect(section('Abilities').queryByRole('button', { name: 'Sigil' })).toBeNull()
    fireEvent.click(section('Abilities').getByRole('button', { name: 'Simplified' }))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { kinds: { ability: { style: 'simple' } } } })
    expect(section('System').queryByLabelText(/stays for/)).toBeNull()
    fireEvent.click(section('System').getByRole('button', { name: 'Full screen' }))
    expect(updateSet).toHaveBeenLastCalledWith(1, 2, { config: { kinds: { system: { mode: 'full' } } } })
    fireEvent.click(section('Common').getByRole('button', { name: 'Test' }))
    expect(setCommand).toHaveBeenLastCalledWith(1, 2, 'test', { kind: 'common' })
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(setCommand).toHaveBeenLastCalledWith(1, 2, 'clear')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(deleteSet).toHaveBeenLastCalledWith(1, 2)
  })
})
