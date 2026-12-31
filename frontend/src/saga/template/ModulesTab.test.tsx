import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ruleset, TemplateModule } from '../../api/types'
import ModulesTab from './ModulesTab'

const request = vi.hoisted(() => vi.fn())
vi.mock('../../api/client', () => ({ request }))

const module = (key: string, more: Partial<TemplateModule> = {}): TemplateModule => (
  { key, name: key, description: '', group: 'Rules', on: false, requires: [], declaration: null, declared: false, ...more })
const MODULES = [
  module('classes', { name: 'Classes', on: true }),
  module('twilight', { name: 'Twilight' }),
  module('tome', { name: 'Tome of Storms', group: 'Spell books', requires: ['classes'], declaration: 'I own Tome of Storms.' }),
  module('grimoire', { name: 'Grimoire', group: 'Spell books', requires: ['twilight'], declaration: 'I own the Grimoire.' }),
]

describe('Template › Modules (plan 121)', () => {
  beforeEach(() => request.mockReset())

  it('turns modules on and off, a declaration first where one is asked', () => {
    const run = vi.fn(() => Promise.resolve(true))
    render(<ModulesTab modules={MODULES} run={run} />)
    expect(screen.getByText('1 of 2 on')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Twilight'))
    expect(run).toHaveBeenLastCalledWith('module.set', { key: 'twilight', on: true })
    fireEvent.click(screen.getByLabelText('Classes'))
    expect(run).toHaveBeenLastCalledWith('module.set', { key: 'classes', on: false })
    // A book: nothing is sent until its declaration is made
    run.mockClear()
    fireEvent.click(screen.getByLabelText('Tome of Storms'))
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByText('I own Tome of Storms.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'I declare it: turn on' }))
    expect(run).toHaveBeenLastCalledWith('module.set', { key: 'tome', on: true, declared: true })
    // One whose module isn't on can't go on
    expect((screen.getByLabelText('Grimoire') as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText('Needs Twilight on.')).toBeTruthy()
  })

  it("fills a ruleset's pack archetypes in, read once per version", async () => {
    const { withPacks } = await import('../../api/packs')
    request.mockResolvedValue({ entries: [{ key: 'sp1', name: 'Spark', category: 'spell', description: '', max_level: 1, variables: [], pack: 'tomes' }] })
    const ruleset = {
      key: 'x', name: 'X', version: '1', kinds: {}, packs: [{ key: 'tomes', name: 'Tomes', version: '3', count: 1 }],
      archetypes: [{ key: 'fighter', name: 'Fighter', category: 'class', description: '', max_level: 20, variables: [] }, { key: 'sp1', pack: 'tomes' }],
    } as unknown as Ruleset
    const first = await withPacks(ruleset)
    expect(first.archetypes?.map((a) => a.name)).toEqual(['Fighter', 'Spark'])
    await withPacks(ruleset)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('/api/packs/tomes?v=3')
    // No pack in use: the ruleset as it came
    const plain = { ...ruleset, packs: [] } as Ruleset
    expect(await withPacks(plain)).toBe(plain)
  })
})
