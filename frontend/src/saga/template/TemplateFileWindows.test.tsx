import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { countWords, ImportWindow } from './TemplateFileWindows'

const importPreview = vi.fn()
const importTemplate = vi.fn()
vi.mock('../../api', () => ({ api: {
  importPreview: (...args: unknown[]) => importPreview(...args),
  importTemplate: (...args: unknown[]) => importTemplate(...args),
} }))

const preview = (modes: Record<string, string>, problem: string | null = null) => ({
  name: 'DnD Twinterview Lite', parts: ['rules', 'game'], summary: { rules: { variables: 77, types: 1, archetypes: 408 }, game: { actions: 94, conditions: 0 } },
  modes: { rules: 'replace', game: 'replace', display: 'skip', starting: 'skip', ...modes }, problem,
})

describe('Importing a template file by part (plan 99)', () => {
  beforeEach(() => { importPreview.mockReset(); importTemplate.mockReset() })

  it('says a part\'s numbers in words', () => {
    expect(countWords({ variables: 77, types: 1, archetypes: 0 })).toBe('77 variables, 1 type')
    expect(countWords({})).toBe('nothing to count')
  })

  it('shows what the file holds, lets each part be skipped, added or replaced, and imports with those choices', async () => {
    importPreview.mockImplementation((_saga, _file, modes) => Promise.resolve(preview(modes ?? {})))
    importTemplate.mockResolvedValue({ added: {} })
    const done = vi.fn()
    const file = { file: { format_version: 3 } }
    render(<ImportWindow sagaId={1} source={file} onClose={() => {}} onDone={done} />)
    expect(await screen.findByText('77 variables, 1 type, 408 archetypes')).toBeInTheDocument()
    expect(screen.getAllByText('Not in this file')).toHaveLength(2)
    const game = screen.getByRole('radiogroup', { name: 'Game: what to do' })
    fireEvent.click(game.querySelector('button')!) // Skip
    await waitFor(() => expect(importPreview).toHaveBeenLastCalledWith(1, file, expect.objectContaining({ game: 'skip', rules: 'replace' })))
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(importTemplate).toHaveBeenCalledWith(1, file, expect.objectContaining({ game: 'skip', rules: 'replace' }))
  })

  it('a choice that wouldn\'t work says why and can\'t be imported', async () => {
    importPreview.mockResolvedValue(preview({}, 'The action "Rage" needs the variable rage'))
    render(<ImportWindow sagaId={1} source={{ builtin: 'dnd_lite' }} onClose={() => {}} onDone={() => {}} />)
    expect(await screen.findByText('The action "Rage" needs the variable rage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
  })
})
