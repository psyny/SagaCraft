import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import type { Relationship } from '../../api/types'
import RelationshipsPanel from './RelationshipsPanel'

const end = (id: number, name: string, kind = 'character') => ({ id, hidden: false, kind, type: 'npc', name, icon: null, face: null })
const rel = (id: number, changes: Partial<Relationship>): Relationship => ({
  id, group_id: 1, group_name: 'Admins', from: end(1, 'Aldric'), to: end(2, 'Bram'),
  type: { ref: 'killed', id: null, group_id: null, label: 'killed', inverse: 'killed by', directed: true, from_kinds: [], to_kinds: [], predefined: true },
  note: '', start: null, end: null, event_id: null, created_by: { member_id: 1, role: 'admin' }, created_at: null, editable: true, ...changes,
} as Relationship)

vi.mock('../../api', () => ({
  api: {
    relationships: () => Promise.resolve([
      rel(1, { note: 'at the bridge' }),
      rel(2, { from: end(3, 'Cara'), to: end(1, 'Aldric'), editable: false,
        type: { ref: 'sibling', id: null, group_id: null, label: 'sibling of', inverse: '', directed: false, from_kinds: [], to_kinds: [], predefined: true } as Relationship['type'] }),
    ]),
  },
}))
vi.mock('../SagaContext', () => ({
  useSaga: () => ({ sagaId: 4, isAdmin: false, saga: { calendar: null, members: [{ id: 1, display_name: 'DM' }], groups: [{ id: 1, key: 'admins', name: 'Admins' }],
    me: { role: 'player', group_ids: [] } } }),
}))

describe("a resource's relationships, one line each (plan 89)", () => {
  it('shows both ends, the relationship and its direction; edit and delete on the same line when editable', async () => {
    render(<MemoryRouter><RelationshipsPanel subject={{ id: 1, name: 'Aldric', kind: 'character' }} /></MemoryRouter>)
    const rows = await screen.findAllByRole('listitem')
    const [first, second] = rows.map((r) => r.querySelector('.rel-line')!)
    expect(first.textContent).toMatch(/^AAldric— killed →BBram/)
    expect(within(first as HTMLElement).getByRole('link', { name: 'Bram' })).toBeInTheDocument() // the other end links to it
    expect(within(first as HTMLElement).queryByRole('link', { name: 'Aldric' })).toBeNull() // its own end doesn't
    expect(within(first as HTMLElement).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(within(first as HTMLElement).getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(rows[0].querySelector('.rel-sub')!.textContent).toContain('at the bridge')
    expect(second.textContent).toContain('— sibling of ↔')
    expect(within(second as HTMLElement).queryByRole('button', { name: 'Edit' })).toBeNull()
  })
})
