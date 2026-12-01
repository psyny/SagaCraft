import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RandomRow, StageView } from '../../api/types'
import { EfxControl } from '../../stage/StageControls'
import type { StageEditor } from '../../stage/types'
import RandomEnvironmentButton, { lastChoices } from './RandomEnvironment'

const NAMES = ['Setting', 'Place', 'Colours', 'Mood', 'Time of day', 'Weather', 'Magic', 'Energy']
const rows: RandomRow[] = NAMES.map((name, r) => ({
  key: `row${r}`, name,
  options: Array.from({ length: 8 }, (_, o) => ({ key: `r${r}o${o}`, name: `${name} ${o}`, icon: '★', ...(r === 2 ? { swatch: ['#ff0000', '#00ff00'] } : {}) })),
}))
const randomEnvironment = vi.fn((..._: unknown[]) => Promise.resolve({ environment: { id: 9, name: 'Random' }, choices: {}, tags: [], seed: 1, stage: null }))
const tags = [{ key: 'distant_storm', name: 'Distant storm' }, { key: 'warm_windows', name: 'Warm windows' }, { key: 'castle', name: 'A castle' }]
const described = { choices: Object.fromEntries(rows.map((row, r) => [row.key, `r${r}o5`])), language: 'en',
  inferred: { row1: { option: 'r1o5', words: ['harbour'] }, row5: { option: 'r5o5', words: ['storm offshore'] } }, tags: ['distant_storm', 'warm_windows'] }
const describeRandom = vi.fn((..._: unknown[]) => Promise.resolve(described))
vi.mock('../../api', () => ({ api: {
  randomMatrix: () => Promise.resolve({ rows, tags }),
  randomEnvironment: (...a: unknown[]) => randomEnvironment(...a),
  describeRandom: (...a: unknown[]) => describeRandom(...a),
} }))

const pickAll = (except: number[] = []) => {
  rows.forEach((row, r) => {
    if (except.includes(r)) return
    fireEvent.click(within(screen.getByRole('radiogroup', { name: row.name })).getByRole('radio', { name: `${row.name} ${r % 8}` }))
  })
}

beforeEach(() => {
  localStorage.clear()
  randomEnvironment.mockClear()
  describeRandom.mockClear()
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
})

describe('Random environments (plan 92)', () => {
  it('a choice per row (8 x 8, Colours as swatches); Generate once all are picked; the picks are remembered', async () => {
    const generate = vi.fn(() => Promise.resolve())
    render(<RandomEnvironmentButton sagaId={3} generate={generate} />)
    expect(screen.queryByRole('button', { name: 'Another random environment' })).toBeNull() // nothing picked yet
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    expect(screen.getAllByRole('radiogroup')).toHaveLength(8)
    expect(screen.getAllByRole('radio')).toHaveLength(64)
    expect(document.querySelectorAll('.random-swatch')).toHaveLength(8)
    pickAll([7])
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
    expect(screen.getByText('Still to pick: Energy')).toBeTruthy()
    // Picked so far: kept as they're made (the window can close and open with them)
    expect(lastChoices(3)).toMatchObject({ row0: 'r0o0', row6: 'r6o6' })
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Energy' })).getByRole('radio', { name: 'Energy 3' }))
    expect(screen.getByRole('radio', { name: 'Energy 3' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1))
    const { choices, tags: sent } = (generate.mock.calls[0] as unknown as [{ choices: Record<string, string>; tags: string[] }])[0]
    expect(Object.keys(choices)).toHaveLength(8)
    expect(sent).toEqual([])
    expect(choices.row7).toBe('r7o3')
    // Closed; ↻ makes another from the same picks in one click
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Another random environment' }))
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2))
    expect((generate.mock.calls[1] as unknown as [{ choices: Record<string, string> }])[0].choices).toEqual(choices)
    // Opened again: the last picks are there
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    expect(screen.getByRole('radio', { name: 'Energy 3' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Generate' })).not.toBeDisabled()
  })

  it('fills the rows left at random; clears', async () => {
    render(<RandomEnvironmentButton sagaId={4} generate={() => Promise.resolve()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    fireEvent.click(screen.getByRole('radio', { name: 'Place 5' }))
    fireEvent.click(screen.getByRole('button', { name: /Fill the rest/ }))
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(8)
    expect(screen.getByRole('radio', { name: 'Place 5' }).getAttribute('aria-checked')).toBe('true') // kept
    expect(screen.getByRole('button', { name: 'Generate' })).not.toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(0)
  })

  it('on a Stage: the EFX control makes it and the Stage shows it', async () => {
    const shown = { id: 2 } as StageView
    randomEnvironment.mockImplementationOnce(() => Promise.resolve({ environment: { id: 9, name: 'Random' }, choices: {}, seed: 1, stage: shown } as never))
    const applied: unknown[] = []
    const editor = { sagaId: 5, stage: { id: 2 } as StageView, apply: vi.fn(),
      run: async (action: () => Promise<unknown>) => { applied.push(await action()) } } as unknown as StageEditor
    const stage = { id: 2, sets: [], efx: { current: null, environments: [] } } as unknown as StageView
    render(<MemoryRouter><EfxControl stage={stage} editor={editor} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    pickAll()
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(randomEnvironment).toHaveBeenCalledWith(5, expect.objectContaining({ stage_id: 2 })))
    await waitFor(() => expect(applied).toEqual([shown])) // the Stage as it is now
  })

  it('plan 93: a typed description picks the rows (marked) and refinements (removable), which Generate and ↻ keep', async () => {
    const generate = vi.fn(() => Promise.resolve())
    render(<RandomEnvironmentButton sagaId={6} generate={generate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    // On top: the language, Describe in text, Describe in voice (no speech API in jsdom: off)
    expect(screen.getByRole('button', { name: /Describe in voice/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'pt' } })
    fireEvent.click(screen.getByRole('button', { name: /Describe in text/ }))
    fireEvent.change(screen.getByLabelText('Describe the scene'), { target: { value: 'um porto medieval ao anoitecer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read it' }))
    await waitFor(() => expect(describeRandom).toHaveBeenCalledWith(6, { text: 'um porto medieval ao anoitecer', language: 'pt', previous: {} }))
    await screen.findByText('Distant storm')
    expect(screen.getByRole('status').textContent).toMatch(/From your words: 2 rows, 2 refinements/)
    // What was heard is marked on its cells (they pop and glow), not on the others
    expect(document.querySelectorAll('.random-cell.on.heard')).toHaveLength(2)
    expect(screen.getByRole('radio', { name: 'Place 5' }).classList.contains('heard')).toBe(true)
    expect(screen.getByRole('radio', { name: 'Setting 5' }).classList.contains('heard')).toBe(false)
    expect(localStorage.getItem('sagacraft.describeLanguage')).toBe('pt')
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(8)
    expect(screen.getByRole('radiogroup', { name: 'Place' }).classList.contains('inferred')).toBe(true)
    expect(screen.getByRole('radiogroup', { name: 'Setting' }).classList.contains('inferred')).toBe(false)
    // Picking by hand in an inferred row: it's the DM's now
    fireEvent.click(screen.getByRole('radio', { name: 'Place 2' }))
    expect(screen.getByRole('radiogroup', { name: 'Place' }).classList.contains('inferred')).toBe(false)
    expect(document.querySelectorAll('.random-cell.heard')).toHaveLength(1)
    // Refinements: one removed, one added
    fireEvent.click(screen.getByRole('button', { name: 'Remove Warm windows' }))
    fireEvent.change(screen.getByLabelText('Add a refinement'), { target: { value: 'castle' } })
    expect(screen.getByText('A castle')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1))
    const recipe = (generate.mock.calls[0] as unknown as [{ choices: Record<string, string>; tags: string[] }])[0]
    expect(recipe.tags).toEqual(['distant_storm', 'castle'])
    expect(recipe.choices.row1).toBe('r1o2')
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Another random environment' }))
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2))
    expect((generate.mock.calls[1] as unknown as [{ tags: string[] }])[0].tags).toEqual(['distant_storm', 'castle'])
  })

  it('plan 93: Describe in voice listens at once (the browser\'s recognition, in the language picked), read when it stops', async () => {
    const made: { lang?: string; stop?: () => void }[] = []
    class FakeRecognition {
      lang = ''
      continuous = false
      interimResults = false
      onresult: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      constructor() { made.push(this) }
      start() {
        this.onresult?.({ results: [[{ transcript: 'a stormy harbour' }]] })
      }
      stop() { this.onend?.() }
      abort() { /* nothing */ }
    }
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition
    localStorage.setItem('sagacraft.describeLanguage', 'pt')
    render(<RandomEnvironmentButton sagaId={7} generate={() => Promise.resolve()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Random environment' }))
    await screen.findByRole('radiogroup', { name: 'Setting' })
    fireEvent.click(screen.getByRole('button', { name: /Describe in voice/ })) // one click: listening
    await screen.findByText(/Listening…/)
    expect(made[0].lang).toBe('pt-BR')
    expect((screen.getByLabelText('Describe the scene') as HTMLTextAreaElement).value).toBe('a stormy harbour')
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }))
    await waitFor(() => expect(describeRandom).toHaveBeenCalledWith(7, expect.objectContaining({ text: 'a stormy harbour', language: 'pt' })))
    await screen.findByText('Distant storm')
  })
})
