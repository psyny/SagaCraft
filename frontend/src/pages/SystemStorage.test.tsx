import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import type { StorageOverview } from '../api/types'
import SystemStorage, { describeRun, formatSize } from './SystemStorage'

const MB = 1024 * 1024
const page = (extra: Partial<StorageOverview> = {}): StorageOverview => ({
  settings: { data_days: 30, picture_days: 14 }, defaults: { data_days: 30, picture_days: 14 }, limits: { min: 1, max: 3650 },
  can_edit: true, database_bytes: 412 * MB,
  pictures: { count: 120, bytes: 80 * MB, unused_count: 7, unused_bytes: 3 * MB, due_count: 2, due_bytes: 1 * MB },
  undo: { count: 300, bytes: 6 * MB, due_count: 40, due_bytes: 2 * MB },
  last_run: null, ...extra,
})
const run = { at: '2026-12-08T10:00:00+00:00', by: 'root', undo_steps: 40, undo_bytes: 2 * MB, pictures_deleted: 2, pictures_bytes: MB, pictures_marked: 1 }
const systemStorage = vi.fn(() => Promise.resolve(page()))
const updateCleanup = vi.fn((settings: object) => Promise.resolve(page({ settings: { data_days: 30, picture_days: 14, ...settings } })))
const runCleanup = vi.fn(() => Promise.resolve({ result: run, overview: page({ last_run: run }) }))
vi.mock('../api', () => ({
  api: { systemStorage: () => systemStorage(), updateCleanup: (s: object) => updateCleanup(s), runCleanup: () => runCleanup() },
}))

describe('System → Storage (plan 95)', () => {
  it('shows where the space goes, saves the days and cleans up after a confirmation', async () => {
    render(<SystemStorage />)
    expect(await screen.findByText('412.0 MB')).toBeTruthy()
    expect(screen.getByText('120 · 80.0 MB')).toBeTruthy()
    expect(screen.getByText('40 steps · 2.0 MB')).toBeTruthy()
    expect(screen.getByText(/none yet/)).toBeTruthy()

    // Days: Clean up now waits until they're saved
    fireEvent.change(screen.getByLabelText('Unused pictures kept for (days)'), { target: { value: '7' } })
    expect((screen.getByRole('button', { name: 'Clean up now' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateCleanup).toHaveBeenCalledWith({ data_days: 30, picture_days: 7 }))
    expect(await screen.findByText('Saved.')).toBeTruthy()

    // What's due is named before it goes
    fireEvent.click(screen.getByRole('button', { name: 'Clean up now' }))
    expect(screen.getByText('Delete 40 undo steps (2.0 MB) and 2 pictures (1.0 MB) for good?')).toBeTruthy()
    expect(runCleanup).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
    await waitFor(() => expect(runCleanup).toHaveBeenCalledTimes(1))
    expect((await screen.findAllByText(/by root\): deleted 40 undo steps \(2\.0 MB\) and 2 pictures \(1\.0 MB\)/)).length).toBeGreaterThan(0)
  })

  it('is read-only without the settings permission', async () => {
    systemStorage.mockImplementationOnce(() => Promise.resolve(page({ can_edit: false })))
    render(<SystemStorage />)
    expect(await screen.findByText('Storage')).toBeTruthy()
    expect((screen.getByLabelText('Undo history kept for (days)') as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Clean up now' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('formats sizes and runs', () => {
    expect(formatSize(0)).toBe('0 B')
    expect(formatSize(1536)).toBe('2 KB')
    expect(formatSize(3 * 1024 * MB)).toBe('3.0 GB')
    expect(describeRun({ ...run, by: null, undo_steps: 0, pictures_deleted: 0, pictures_marked: 0 })).toMatch(/\(daily\): nothing to delete\.$/)
    // Only what there is, in the singular when one
    expect(describeRun({ ...run, undo_steps: 0, pictures_deleted: 1, pictures_marked: 1 }))
      .toMatch(/\(by root\): deleted 1 picture \(1\.0 MB\); 1 picture found unused \(kept for their days from now\)\.$/)
  })
})
