import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { countWords, ExportWindow, ImportWindow, pictureWords, skippedNote } from './TemplateFileWindows'

const importPreview = vi.fn()
const importTemplate = vi.fn()
const exportTemplate = vi.fn()
vi.mock('../../api', () => ({ api: {
  exportTemplate: (...args: unknown[]) => exportTemplate(...args),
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
    expect(screen.getAllByText('Not in this file')).toHaveLength(3)
    const game = screen.getByRole('radiogroup', { name: 'Game: what to do' })
    fireEvent.click(game.querySelector('button')!) // Skip
    await waitFor(() => expect(importPreview).toHaveBeenLastCalledWith(1, file, expect.objectContaining({ game: 'skip', rules: 'replace' })))
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(importTemplate).toHaveBeenCalledWith(1, file, expect.objectContaining({ game: 'skip', rules: 'replace' }))
  })

  it('lists a file\'s pictures with their count and size, added or skipped (plan 110)', async () => {
    importPreview.mockImplementation((_saga, _file, modes) => Promise.resolve({
      ...preview({ art: 'add', ...(modes ?? {}) }), parts: ['rules', 'game', 'art'],
      summary: { rules: { archetypes: 4 }, game: { actions: 2 }, art: { pictures: 9, bytes: 1240575 } },
    }))
    importTemplate.mockResolvedValue({ added: { pictures: 8 }, skipped_pictures: [{ key: 'wolf', reason: 'Over 4 MB' }] })
    const file = { file: { format_version: 3 } }
    render(<ImportWindow sagaId={1} source={file} onClose={() => {}} onDone={() => {}} />)
    expect(await screen.findByText('9 pictures, 1.2 MB')).toBeInTheDocument()
    const art = screen.getByRole('radiogroup', { name: 'Pictures: what to do' })
    expect([...art.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Skip', 'Add'])
    fireEvent.click(art.querySelector('button')!) // Skip
    await waitFor(() => expect(importPreview).toHaveBeenLastCalledWith(1, file, expect.objectContaining({ art: 'skip' })))
    expect(pictureWords(1, 2048)).toBe('1 picture, 2 KB')
    expect(skippedNote([{ key: 'wolf', reason: 'Over 4 MB' }])).toBe(' 1 picture was left out: wolf (Over 4 MB).')
    expect(skippedNote([])).toBe('')
  })

  it('exports the pictures with the rules, and says how many and how big', async () => {
    exportTemplate.mockResolvedValue({ name: 'T', parts: {} })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const { unmount } = render(<ExportWindow sagaId={1} pictures={{ count: 9, bytes: 1240575 }} onClose={() => {}} />)
    const pictures = screen.getByRole('checkbox', { name: /Pictures/ })
    expect(pictures).toBeChecked()
    expect(screen.getByText(/9 pictures, 1.2 MB/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /^Rules/ })) // without the rules: no pictures either
    expect(pictures).not.toBeChecked()
    expect(pictures).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Download/ }))
    await waitFor(() => expect(exportTemplate).toHaveBeenCalledWith(1, ['game', 'display', 'starting']))
    unmount()
    render(<ExportWindow sagaId={1} pictures={{ count: 0, bytes: 0 }} onClose={() => {}} />)
    expect(screen.getByRole('checkbox', { name: /Pictures/ })).toBeDisabled()
    expect(screen.getByText(/this template has none/)).toBeInTheDocument()
  })

  it('a choice that wouldn\'t work says why and can\'t be imported', async () => {
    importPreview.mockResolvedValue(preview({}, 'The action "Rage" needs the variable rage'))
    render(<ImportWindow sagaId={1} source={{ builtin: 'dnd_lite' }} onClose={() => {}} onDone={() => {}} />)
    expect(await screen.findByText('The action "Rage" needs the variable rage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
  })
})
