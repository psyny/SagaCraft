import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AbilityWays, Sheet } from '../../api/types'
import CharacterSheetModal from './CharacterSheet'

const entry = (id: string, name: string, level: number) => ({ id, name, group: 'Spells', note: '', activation: 'Action', text: `${name} does things.`, use: { key: id, category: 'spell', level } })
const base: Sheet = {
  resource_id: 4, name: 'Elara', type: 'pc', type_name: 'Player', picture: null, template: { id: 1, name: 'PC' },
  informative: [
    { key: 'level', label: 'Level', type: 'number', style: 'number', region: 'body', value: 5 },
    { key: '@archetypes:spell', label: 'Spells', type: 'list', style: 'list', region: 'body', value: { entries: [entry('sp1', 'Fireball', 3), entry('sp2', 'Fire Bolt', 0)] } },
  ],
  editable: [], rolls: true,
} as unknown as Sheet
let sheet = base
let ways: AbilityWays = { name: 'Fireball', level: 3, free: false, actions: [] }
const useAbility = vi.fn(() => Promise.resolve({ used: true }))
const abilityWays = vi.fn(() => Promise.resolve(ways))
vi.mock('../../api', () => ({ api: {
  sheet: () => Promise.resolve(sheet),
  abilityWays: (...a: unknown[]) => abilityWays(...(a as [])),
  useAbility: (...a: unknown[]) => useAbility(...(a as [])),
  resource: () => Promise.resolve({ id: 4, name: 'Elara', type: 'pc', editable: [], attributes: {} }),
} }))
vi.mock('../SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 1, isAdmin: false, ruleset: { kinds: {} } }) }))
vi.mock('../lore/RelationshipsPanel', () => ({ RelationshipsButton: () => null }))
vi.mock('../ActionsPanel', () => ({ ActionsButton: () => null }))
vi.mock('../documents/DocumentsPanel', () => ({ DocumentsButton: () => null }))

/** The button across the end of an entry's card (the page is also drawn once to be measured). */
const useButton = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('.sheet-entry .entry-go')].find((b) => !b.closest('.measure') && b.closest('.sheet-entry')!.textContent!.includes(name))!

describe('using what a sheet lists (plan 122)', () => {
  beforeEach(() => { sheet = base; useAbility.mockClear(); abilityWays.mockClear() })

  it('casts through one of the ways the server gives; a way that cannot be paid is off', async () => {
    ways = { name: 'Fireball', level: 3, free: false, actions: [
      { key: 'slot_3', name: 'With a 3rd-level slot', level: 3, can: true }, { key: 'slot_4', name: 'With a 4th-level slot', level: 4, can: false }] }
    const onClose = vi.fn()
    render(<CharacterSheetModal sagaId={1} resourceId={4} setId={7} onClose={onClose} />)
    await screen.findAllByText('Fireball')
    fireEvent.click(useButton('Fireball'))
    expect(abilityWays).toHaveBeenCalledWith(1, 4, 'sp1')
    expect(await screen.findByRole('button', { name: 'With a 4th-level slot' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Use it' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'With a 3rd-level slot' }))
    await waitFor(() => expect(useAbility).toHaveBeenCalledWith(1, 4, 'sp1', 'slot_3'))
    await waitFor(() => expect(onClose).toHaveBeenCalled()) // on a Stage: the Stage shows it
  })

  it('uses freely what needs nothing; not theirs: no button', async () => {
    ways = { name: 'Fire Bolt', level: 0, free: true, actions: [] }
    const { unmount } = render(<CharacterSheetModal sagaId={1} resourceId={4} onClose={() => undefined} />)
    await screen.findAllByText('Fire Bolt')
    fireEvent.click(useButton('Fire Bolt'))
    fireEvent.click(await screen.findByRole('button', { name: 'Use it' }))
    await waitFor(() => expect(useAbility).toHaveBeenCalledWith(1, 4, 'sp2', undefined))
    unmount()
    sheet = { ...base, rolls: false }
    render(<CharacterSheetModal sagaId={1} resourceId={4} onClose={() => undefined} />)
    await screen.findAllByText('Fire Bolt')
    expect(document.querySelector('.entry-go')).toBeNull()
  })
})
