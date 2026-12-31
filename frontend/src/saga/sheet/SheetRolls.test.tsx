import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sheet } from '../../api/types'
import { StageRollsContext } from '../../stage/StageRolls'
import CharacterSheetModal from './CharacterSheet'

const rolls = [{ key: 'check', name: 'Check', roll: 'd20', add: true }, { key: 'save', name: 'Save', roll: 'd20', add: true }]
const ruleset = { kinds: { character: { types: { pc: { attributes: [
  { key: 'str', rolls }, { key: 'dex', rolls: [rolls[0]] }, { key: 'hp', rolls: [{ key: 'die', name: 'Hit die', roll: 'd20', add: false }] }, { key: 'level' },
] } } } } }
const base: Sheet = {
  resource_id: 4, name: 'Thorin', type: 'pc', type_name: 'Player', picture: null, template: { id: 1, name: 'PC' },
  informative: [
    { key: 'hp', label: 'HP', type: 'counter', style: 'number', region: 'body', current: 12, max: 20 },
    { key: '@block:1', label: 'Abilities', type: 'text', style: 'block', block: 'table', region: 'body', value: 'Abilities' },
    { key: 'str', label: 'Strength', type: 'number', style: 'number', region: 'body', value: 3 },
    { key: 'dex', label: 'Dexterity', type: 'number', style: 'number', region: 'body', value: 1 },
    { key: '@end:1', label: '', type: 'text', style: 'end', region: 'body', value: null },
    { key: 'level', label: 'Level', type: 'number', style: 'number', region: 'body', value: 3 },
  ],
  editable: ['hp'], rolls: true,
} as unknown as Sheet
let sheet = base
const act = vi.fn(() => Promise.resolve({}))
const setCommand = vi.fn(() => Promise.resolve({}))
vi.mock('../../api', () => ({ api: {
  sheet: () => Promise.resolve(sheet),
  act: (...a: unknown[]) => act(...(a as [])),
  setCommand: (...a: unknown[]) => setCommand(...(a as [])),
  resource: () => Promise.resolve({ id: 4, name: 'Thorin', type: 'pc', editable: [], attributes: {} }),
} }))
let admin = false
vi.mock('../SagaContext', () => ({ useOptionalSaga: () => ({ sagaId: 1, isAdmin: admin, ruleset }) }))
vi.mock('../lore/RelationshipsPanel', () => ({ RelationshipsButton: () => null }))
vi.mock('../ActionsPanel', () => ({ ActionsButton: () => null }))
vi.mock('../documents/DocumentsPanel', () => ({ DocumentsButton: () => null }))

const open = (onClose = () => undefined) => render(
  <StageRollsContext.Provider value={{ setId: 7, types: ['d20'] }}>
    <CharacterSheetModal sagaId={1} resourceId={4} editable onClose={onClose} />
  </StageRollsContext.Provider>,
)
const value = (label: string) => [...document.querySelectorAll('.sheet-value.clickable')].filter((e) => !e.closest('.measure'))
  .find((e) => e.querySelector('.sheet-label')?.textContent === label) as HTMLElement

describe('rolling from a sheet (plan 120)', () => {
  beforeEach(() => { admin = false; sheet = base; act.mockClear(); setCommand.mockClear() })

  it('rolls the value clicked: its named rolls, and beside its editor when it can be changed too', async () => {
    const onClose = vi.fn()
    open(onClose)
    await screen.findAllByText('Level')
    fireEvent.click(value('Strength'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(act).toHaveBeenCalledWith(1, 7, 'variable.roll', { resource_id: 4, variable: 'str', roll: 'save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    // HP: changed or rolled
    fireEvent.click(value('HP'))
    expect(screen.getByLabelText('HP')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hit die' }))
    await waitFor(() => expect(act).toHaveBeenLastCalledWith(1, 7, 'variable.roll', { resource_id: 4, variable: 'hp', roll: 'die' }))
  })

  it('lists every roll of a block from its name', async () => {
    open()
    await screen.findAllByText('Level')
    fireEvent.click(screen.getByRole('button', { name: 'Abilities' }))
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(expect.arrayContaining(['Strength: Check', 'Strength: Save', 'Dexterity: Check']))
    fireEvent.click(screen.getByRole('button', { name: 'Dexterity: Check' }))
    await waitFor(() => expect(act).toHaveBeenCalledWith(1, 7, 'variable.roll', { resource_id: 4, variable: 'dex', roll: 'check' }))
  })

  it('gives the DM each way twice on a player\'s character: to roll, and to ask; not theirs to roll: nothing to click', async () => {
    admin = true
    sheet = { ...base, has_player: true }
    const { unmount } = open()
    await screen.findAllByText('Level')
    fireEvent.click(value('Strength'))
    const asking = screen.getByRole('group', { name: 'Ask for Strength' })
    const rolling = screen.getByRole('group', { name: 'Roll Strength' })
    expect(within(rolling).getAllByRole('button').map((b) => b.textContent)).toEqual(within(asking).getAllByRole('button').map((b) => b.textContent))
    fireEvent.click(within(asking).getByRole('button', { name: 'Check' }))
    await waitFor(() => expect(setCommand).toHaveBeenCalledWith(1, 7, 'request.create', { resource_ids: [4], variable: 'str', roll: 'check' }))
    expect(act).not.toHaveBeenCalled()
    unmount()
    // The DM rolling it themself
    open()
    await screen.findAllByText('Level')
    fireEvent.click(value('Strength'))
    fireEvent.click(within(screen.getByRole('group', { name: 'Roll Strength' })).getByRole('button', { name: 'Check' }))
    await waitFor(() => expect(act).toHaveBeenLastCalledWith(1, 7, 'variable.roll', { resource_id: 4, variable: 'str', roll: 'check' }))
    cleanup()
    admin = false
    sheet = { ...base, rolls: false, editable: [] }
    open()
    await screen.findAllByText('Level')
    expect(value('Strength')).toBeUndefined()
    expect(screen.queryByRole('button', { name: 'Abilities' })).toBeNull()
  })
})
