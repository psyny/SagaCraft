import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Sheet } from '../../api/types'
import CharacterSheetModal from './CharacterSheet'

const fireball = {
  id: 'sp1', name: 'Fireball', group: 'Spells', note: '3rd-level Evocation', activation: 'Action', text: 'A bright streak flashes.',
  use: { key: 'sp1', category: 'spell', level: 3 },
  facts: [{ name: 'Range', value: '150 feet' }, { name: 'Duration', value: 'Instantaneous' }],
}
const sheet = {
  resource_id: 4, name: 'Elara', type: 'pc', type_name: 'Player', picture: null, template: { id: 1, name: 'PC' },
  informative: [
    { key: '@archetypes:spell', label: 'Spells', type: 'list', style: 'list', region: 'body',
      value: { entries: [fireball, { id: 'f1', name: 'Arcane Recovery', group: 'Class', note: '', activation: '', text: 'Once a day.' },
        { id: 'spell_pyre', name: 'Pyre', group: 'Gifts', note: 'Dominion of Flame · rank II', activation: 'Action', text: 'A bead of fire.' }] } },
  ],
  editable: [], rolls: true, look: { list_detail: 'full' },
} as unknown as Sheet
const sigil = { school: 'Evocation', essence_top: ['Fire'], intent_top: ['Burst'], reach: 'far', flow: 'burst', style: {} }
const ruleset = {
  kinds: {}, archetype_categories: [{ key: 'spell', name: 'Spell', book: true, sigil: 'sigil' }, { key: 'class', name: 'Class' }, { key: 'gift_spell', name: 'Spell', sigil: 'sigil' }],
  archetypes: [{ key: 'sp1', name: 'Fireball', category: 'spell', max_level: 1, data: { id: 191, level: 3, school: 'Evocation', sigil } },
    { key: 'spell_pyre', name: 'Pyre', category: 'gift_spell', max_level: 1, data: { sigil: { ...sigil, level: 3 } } }],
}
vi.mock('../../api', () => ({ api: {
  sheet: () => Promise.resolve(sheet),
  abilityWays: () => Promise.resolve({ name: 'Fireball', level: 3, free: false, actions: [] }),
  resource: () => Promise.resolve({ id: 4, name: 'Elara', type: 'pc', editable: [], attributes: {} }),
} }))
vi.mock('../../api/client', async (original) => ({ ...(await original<typeof import('../../api/client')>()), request: () => Promise.resolve({ sigil: 'v1' }) }))
vi.mock('../SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 1, isAdmin: false, ruleset }) }))
vi.mock('../lore/RelationshipsPanel', () => ({ RelationshipsButton: () => null }))
vi.mock('../ActionsPanel', () => ({ ActionsButton: () => null }))
vi.mock('../documents/DocumentsPanel', () => ({ DocumentsButton: () => null }))

const shown = <T extends Element>(found: T[]) => found.filter((e) => !e.closest('.measure'))

describe('a spell on the sheet is read with its facts and its sigil (plan 128)', () => {
  it('shows what its category shows of it, and its sigil when read', async () => {
    render(<CharacterSheetModal sagaId={1} resourceId={4} onClose={() => {}} />)
    await waitFor(() => expect(shown(screen.getAllByText('Fireball')).length).toBeGreaterThan(0))
    const entry = shown([...document.querySelectorAll('.sheet-entry')]).find((e) => e.textContent?.includes('Fireball'))!
    expect(entry.querySelector('.entry-facts')?.textContent).toBe('Range 150 feetDuration Instantaneous')
    // An entry with nothing of the kind has no line of facts
    const plain = shown([...document.querySelectorAll('.sheet-entry')]).find((e) => e.textContent?.includes('Arcane Recovery'))!
    expect(plain.querySelector('.entry-facts')).toBeNull()
    // Plan 136: a spell has its sigil, small, beside its name; an entry with no sigil has none
    expect(entry.querySelector('.entry-title .sigil-thumb.entry-sigil')).not.toBeNull()
    expect(plain.querySelector('.sigil-thumb')).toBeNull()
    // A spell that isn't used from the sheet (plan 137: no action casts it) has its sigil all the same
    const pyre = shown([...document.querySelectorAll('.sheet-entry')]).find((e) => e.textContent?.includes('Pyre'))!
    expect(pyre.querySelector('.entry-title .sigil-thumb.entry-sigil')).not.toBeNull()
    expect(plain.getAttribute('role')).toBeNull()  // shown whole already: nothing more to read
    // The spell is read whole even so: its sigil is in the reader
    expect(entry.getAttribute('role')).toBe('button')
    fireEvent.click(entry)
    const reader = await waitFor(() => document.querySelector('.entry-reader')!)
    expect(reader.querySelector('.build-facts dl')?.textContent).toBe('Range150 feetDurationInstantaneous')
    // ... still (a plain picture, nothing moving), on a button that opens it large
    await waitFor(() => expect(reader.querySelector('.sigil-open .sigil-thumb.sigil-still')).not.toBeNull())
    expect(reader.querySelector('.sigil-view')).toBeNull()
  })
})
