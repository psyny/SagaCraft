import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActionEffect, ActionEffectCatalog, ActionEffectTargets } from '../../api/types'
import ActionEffectsPage, { targetName } from './ActionEffectsPage'

const color = { source: 'picked' as const, color: '#58e08a', light: [0, 0] as [number, number], hue: [0, 0] as [number, number] }
const catalog: ActionEffectCatalog = {
  layers: {
    glow: { name: 'Glow', hint: 'A soft light', params: [{ key: 'intensity', label: 'Intensity', type: 'range', min: 0, max: 100, default: [60, 80] }] },
    sparks: { name: 'Sparks', params: [{ key: 'amount', label: 'How many', type: 'range', min: 4, max: 28, default: [14, 22] },
      { key: 'direction', label: 'They fly', type: 'choice', options: [['out', 'Outwards'], ['in', 'Inwards']], default: 'out' }] },
  },
  order: ['glow', 'sparks'], max_layers: 2, sources: ['picked', 'player', 'group', 'archetype'], seconds: { min: 0.5, max: 8 },
  examples: [{ key: 'heal', name: 'Healing light' }],
}
const targets: ActionEffectTargets = { kinds: ['spell', 'ability', 'common', 'system'],
  categories: [{ key: 'dnd_spell', name: 'Spell', color: null }], actions: [{ key: 'long_rest', name: 'Long Rest', kind: 'common', on: 'character' }, { key: 'party_long_rest', name: 'Long Rest', kind: 'common', on: 'group' },
    { key: 'short_rest', name: 'Short Rest', kind: 'common', on: 'character' }, { key: 'cast_slot_1', name: 'Cast with a 1st-level slot', kind: 'spell', on: 'character' }] }
const heal: ActionEffect = { id: 1, name: 'Healing light', seconds: [1.8, 2.6], level: false, plays: [{ type: 'action', key: 'long_rest' }],
  layers: [{ type: 'glow', blend: 'light', start: 0, length: 100, color, params: { intensity: [40, 60] } }] }
const cast: ActionEffect = { id: 2, name: 'Spell cast', seconds: [2, 2], level: true, plays: [{ type: 'category', key: 'dnd_spell' }], layers: [] }

const api = vi.hoisted(() => ({
  actionEffects: vi.fn(), createActionEffect: vi.fn(), updateActionEffect: vi.fn(), deleteActionEffect: vi.fn(), templateCommand: vi.fn(),
}))
vi.mock('../../api', () => ({ api }))
vi.mock('../SagaContext', () => ({ useSaga: () => ({ sagaId: 5, isAdmin: true }) }))

const page = (at = '/') => render(<MemoryRouter initialEntries={[at]}><ActionEffectsPage /></MemoryRouter>)

afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

describe('EFX → Action effects (plan 141)', () => {
  it('names what an effect plays for', () => {
    expect(targetName({ type: 'kind', key: 'spell' }, targets)).toBe('Spells (every one)')
    expect(targetName({ type: 'category', key: 'dnd_spell' }, targets)).toBe('Spell (category)')
    expect(targetName({ type: 'action', key: 'long_rest' }, targets)).toBe('Long Rest')
    expect(targetName({ type: 'action', key: 'party_long_rest' }, targets)).toBe('Long Rest (groups)') // two may share a name
    expect(targetName({ type: 'action', key: 'gone' }, targets)).toBe('gone')
  })

  it('lists the effects with what they play for, starts one from an example, and sets what is used its colour', async () => {
    api.actionEffects.mockResolvedValue({ effects: [heal, cast], catalog, targets })
    api.createActionEffect.mockResolvedValue({ ...heal, id: 3, plays: [] })
    api.templateCommand.mockResolvedValue({})
    page()
    expect(await screen.findByText('Plays for: Long Rest')).toBeTruthy()
    expect(screen.getByText('Plays for: Spell (category)')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Spell: colour'), { target: { value: '#8f7bff' } })
    expect(api.templateCommand).toHaveBeenLastCalledWith(5, 'archetype_category.update', { key: 'dnd_spell', changes: { color: '#8f7bff' } })
    fireEvent.change(screen.getByLabelText('Start from an example'), { target: { value: 'heal' } })
    await waitFor(() => expect(api.createActionEffect).toHaveBeenCalledWith(5, { example: 'heal' }))
    expect(await screen.findByLabelText('Name')).toBeTruthy() // opened in the editor
  })

  it('plan 143: imports an effect from a file as a new one, and refuses a file of another kind', async () => {
    api.actionEffects.mockResolvedValue({ effects: [heal], catalog, targets })
    api.createActionEffect.mockResolvedValue({ ...heal, id: 3, name: 'Borrowed', plays: [] })
    page()
    const input = await screen.findByLabelText('Effect file to import')
    const pick = (content: unknown) => fireEvent.change(input, { target: { files: [new File([JSON.stringify(content)], 'x.json', { type: 'application/json' })] } })
    pick({ sagacraft: 'effect', version: 1, type: 'fog_preset', name: 'Mist', data: {} })
    expect(await screen.findByText('This file is a fog preset, not an action effect')).toBeTruthy()
    expect(api.createActionEffect).not.toHaveBeenCalled()
    pick({ sagacraft: 'effect', version: 1, type: 'action_effect', name: 'Borrowed', data: { seconds: [1, 2], level: true, layers: heal.layers, plays: [{ type: 'kind', key: 'spell' }] } })
    // (what it played for in its Saga is not taken: only the effect itself)
    await waitFor(() => expect(api.createActionEffect).toHaveBeenCalledWith(5, { name: 'Borrowed', seconds: [1, 2], level: true, layers: heal.layers }))
    expect(await screen.findByRole('button', { name: 'Export' })).toBeTruthy() // opened in the editor, where it can be exported
  })

  it('edits layers and attaches the effect: one effect per target', async () => {
    api.actionEffects.mockResolvedValue({ effects: [heal, cast], catalog, targets })
    api.updateActionEffect.mockImplementation((_saga: number, id: number, body: Partial<ActionEffect>) =>
      Promise.resolve([{ ...heal, ...body, id }, { ...cast, plays: [] }]))
    page('/?edit=1')
    const plays = within(await screen.findByRole('region', { name: 'Plays for' }))
    expect(plays.getByText('Long Rest')).toBeTruthy()
    vi.useFakeTimers()
    // The category another effect plays for says so, and comes here
    const attach = plays.getByLabelText('Attach to') as HTMLSelectElement
    expect([...attach.options].map((o) => o.textContent)).toContain('Spell (now: Spell cast)')
    fireEvent.change(attach, { target: { value: 'category:dnd_spell' } })
    expect(plays.getByText('Spell (category)')).toBeTruthy()
    // One action: a list to search, in sections, alphabetical; characters' actions only, and not what it plays for already
    fireEvent.click(plays.getByRole('button', { name: '＋ Attach to an action…' }))
    const list = within(screen.getByRole('listbox', { name: '＋ Attach to an action…' }))
    expect(list.getAllByRole('option').map((o) => o.textContent)).toEqual(['Short RestCharacters', 'Cast with a 1st-level slotCharacters'])
    fireEvent.change(screen.getByLabelText('Search actions'), { target: { value: 'short' } })
    fireEvent.click(list.getByRole('option', { name: /Short Rest/ }))
    expect(plays.getByText('Short Rest')).toBeTruthy()
    // A layer: its colour's source, its settings; another one added (the last: no more)
    const glow = within(screen.getByRole('region', { name: 'Layer 1: Glow' }))
    fireEvent.change(glow.getByLabelText('Colour from'), { target: { value: 'player' } })
    expect(glow.getByText('When there is none')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Add layer'), { target: { value: 'sparks' } })
    expect(screen.getByRole('region', { name: 'Layer 2: Sparks' })).toBeTruthy()
    expect((screen.getByLabelText('Add layer') as HTMLSelectElement).disabled).toBe(true)
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    const [, id, body] = api.updateActionEffect.mock.calls.slice(-1)[0] as [number, number, Partial<ActionEffect>]
    expect(id).toBe(1)
    expect(body.plays).toEqual([{ type: 'action', key: 'long_rest' }, { type: 'category', key: 'dnd_spell' }, { type: 'action', key: 'short_rest' }])
    expect(body.layers!.map((l) => [l.type, l.color.source])).toEqual([['glow', 'player'], ['sparks', 'picked']])
    expect(body.layers![1].params).toEqual({ amount: [14, 22], direction: 'out' })
    // Detached: it plays for it no more
    fireEvent.click(plays.getByLabelText('Stop playing for Long Rest'))
    expect(plays.queryByLabelText('Stop playing for Long Rest')).toBeNull()
  })
})
