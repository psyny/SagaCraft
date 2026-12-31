import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Spellbook } from '../api/types'
import { SpellbooksPage } from './SpellbookTool'

let books: Spellbook[] = []
const createSpellbook = vi.fn((body: { name: string }) => Promise.resolve({ id: 9, name: body.name, character: '', updated_at: '2026-12-30T10:00:00' }))
const updateSpellbook = vi.fn(() => Promise.resolve({}))
const deleteSpellbook = vi.fn(() => Promise.resolve(undefined))
vi.mock('../api', () => ({ api: {
  spellbooks: () => Promise.resolve({ spellbooks: books, page: 'v1', declaration: 'I own the books.' }),
  createSpellbook: (...a: unknown[]) => createSpellbook(...(a as [{ name: string }])),
  updateSpellbook: (...a: unknown[]) => updateSpellbook(...(a as [])),
  deleteSpellbook: (...a: unknown[]) => deleteSpellbook(...(a as [])),
} }))

const open = () => render(
  <MemoryRouter initialEntries={['/tools/spellbook']}>
    <Routes>
      <Route path="/tools/spellbook" element={<SpellbooksPage />} />
      <Route path="/tools/spellbook/:bookId" element={<div>the open spellbook</div>} />
    </Routes>
  </MemoryRouter>,
)

describe('the Spellbook tool (plan 122)', () => {
  beforeEach(() => { books = []; createSpellbook.mockClear(); updateSpellbook.mockClear(); deleteSpellbook.mockClear() })

  it("makes the first spellbook only once the books are declared owned, then opens it", async () => {
    open()
    const name = await screen.findByPlaceholderText(/Its name/)
    fireEvent.change(name, { target: { value: 'Elara' } })
    const create = screen.getByRole('button', { name: 'Create' })
    expect(create).toBeDisabled()
    fireEvent.click(screen.getByLabelText('I own the books.'))
    expect(create).toBeEnabled()
    fireEvent.click(create)
    await waitFor(() => expect(createSpellbook).toHaveBeenCalledWith({ name: 'Elara', declared: true }))
    expect(await screen.findByText('the open spellbook')).toBeInTheDocument()
  })

  it('lists the spellbooks: open, rename, duplicate, delete', async () => {
    books = [{ id: 3, name: 'Grimoire', character: 'Elara', updated_at: '2026-12-30T10:00:00' }]
    open()
    const link = await screen.findByRole('link', { name: /Grimoire/ })
    expect(link.getAttribute('href')).toBe('/tools/spellbook/3')
    expect(link.textContent).toContain('Elara')
    expect(screen.queryByLabelText('I own the books.')).toBeNull() // declared already
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    await waitFor(() => expect(createSpellbook).toHaveBeenCalledWith({ name: 'Grimoire (copy)', declared: true, copy_of: 3 }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tome' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateSpellbook).toHaveBeenCalledWith(3, { name: 'Tome' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).slice(-1)[0])
    await waitFor(() => expect(deleteSpellbook).toHaveBeenCalledWith(3))
  })
})
