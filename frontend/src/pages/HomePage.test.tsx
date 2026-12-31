import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import type { Me } from '../api/types'
import HomePage, { sagaEntry, sagaPeople } from './HomePage'

let me: Me
vi.mock('../auth', () => ({ useAuth: () => ({ me, signOut: () => undefined, reload: () => Promise.resolve() }) }))

function Where() {
  return <span>at {useLocation().pathname}</span>
}

const saga = (live: boolean) => ({ id: 3, name: 'Test Saga', role: 'player' as const, member_id: 9, display_name: 'Ana', live })

beforeEach(() => sessionStorage.clear())

describe('Signing in (plan 44)', () => {
  it('lands on the Stage when one is live, else on the Saga tab', async () => {
    expect(sagaEntry(saga(true))).toBe('/s/3')
    expect(sagaEntry(saga(false))).toBe('/s/3/saga')
    me = { id: 1, login: 'ana', system_admin: null, sagas: [saga(false)] }
    render(<MemoryRouter initialEntries={['/']}><Routes><Route path="/" element={<HomePage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)
    expect(await screen.findByText('at /s/3/saga')).toBeTruthy()
  })

  it('goes straight to the live Stage', async () => {
    me = { id: 1, login: 'ana', system_admin: null, sagas: [saga(true)] }
    render(<MemoryRouter initialEntries={['/']}><Routes><Route path="/" element={<HomePage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)
    expect(await screen.findByText('at /s/3')).toBeTruthy()
  })
})

describe('The home page (plan 119)', () => {
  const at = () => render(<MemoryRouter initialEntries={['/']}><Routes><Route path="/" element={<HomePage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)

  it('shows each Saga as a card: its cover, who is in it, whether it is live', async () => {
    const first = { ...saga(true), dms: ['Rafa'], players: 4, viewers: 1, cover: { file_id: 7, url: '/api/files/7?e=1&s=x', fill: '#203040' } }
    const second = { ...saga(false), id: 4, name: 'Second', role: 'admin' as const, dms: ['Ana', 'Bia'], players: 1, viewers: 0 }
    me = { id: 1, login: 'ana', system_admin: null, sagas: [first, second] }
    at()
    const card = (await screen.findByText('Test Saga')).closest('a')!
    expect(card.getAttribute('href')).toBe('/s/3')
    expect(card.style.backgroundImage).toContain('/api/files/7?e=1&s=x&w=1536')
    expect(card.textContent).toContain('Live now')
    expect(card.textContent).toContain('DM: Rafa · 4 players · 1 viewer')
    expect(card.textContent).toContain('You: Ana')
    const plain = screen.getByText('Second').closest('a')!
    expect(plain.className).toContain('no-cover')
    expect(plain.textContent).not.toContain('Live now')
    expect(sagaPeople(second)).toBe('DMs: Ana, Bia · 1 player')
    // Every account's tools come first (the Spellbook), not the system admins'
    expect(screen.getByText('Spellbook').closest('a')!.getAttribute('href')).toBe('/tools/spellbook')
    expect(screen.queryByText('System administration')).toBeNull()
  })

  it('gives a system admin the System administration tool, above the Sagas', async () => {
    me = { id: 1, login: 'root', system_admin: { is_root: true, permissions: [] }, sagas: [saga(false)] }
    at()
    const card = (await screen.findByText('System administration')).closest('a')!
    expect(card.getAttribute('href')).toBe('/system')
    expect(card.querySelector('.tool-icon svg')).toBeTruthy()
    expect(card.textContent).toContain('Root')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Tools', 'Your sagas'])
  })

  it('shows the home page to a member of one Saga who comes back to it', async () => {
    me = { id: 1, login: 'ana', system_admin: null, sagas: [saga(true)] }
    const first = at()
    expect(await screen.findByText('at /s/3')).toBeTruthy()
    first.unmount()
    at()
    expect((await screen.findByText('Test Saga')).closest('a')!.getAttribute('href')).toBe('/s/3')
  })

  it('tells an account in no Saga so', async () => {
    me = { id: 1, login: 'new', system_admin: null, sagas: [] }
    at()
    expect(await screen.findByText(/not in any saga yet/)).toBeTruthy()
  })
})
