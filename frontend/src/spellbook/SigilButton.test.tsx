import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SigilButton from './SigilButton'
import { sigilSpell } from './SigilView'
import { forgetSigilSymbols, legend } from './symbols'

const sigil = { school: 'Evocation', essence_top: ['Fire'], intent_top: ['Burst'], reach: 'far', flow: 'burst', style: {} }
const spell = (level: number) => ({ id: 191, name: 'Fireball', level, school: 'Evocation', sigil_params: sigil })

describe('a sigil opened large (plan 130)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ sigil: 'v9' }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  })
  afterEach(() => { vi.unstubAllGlobals(); forgetSigilSymbols() })

  it('opens with what it is drawn from and the levels it can be cast at', async () => {
    render(<SigilButton spell={spell(3)} />)
    expect(screen.queryByRole('group', { name: 'The level it is cast at' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: "Fireball's sigil: see it drawn" }))
    const levels = await waitFor(() => screen.getByRole('group', { name: 'The level it is cast at' }))
    const chips = [...levels.querySelectorAll('button')]
    expect(chips.map((b) => b.textContent)).toEqual(['3', '4', '5', '6', '7', '8', '9'])
    expect(chips[0].getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(chips[4])
    expect(chips[4].getAttribute('aria-pressed')).toBe('true')
    expect(chips[0].getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('.sigil-words')?.textContent).toBe('FireBurstreach: farflow: burst')
  })

  it('offers no levels for a spell cast at one level only', async () => {
    render(<SigilButton spell={spell(0)} />)
    fireEvent.click(screen.getByRole('button', { name: "Fireball's sigil: see it drawn" }))
    await waitFor(() => expect(document.querySelector('.sigil-large')).not.toBeNull())
    expect(screen.queryByRole('group', { name: 'The level it is cast at' })).toBeNull()
  })
  it('is read with what its symbols mean, once the server says (plan 138)', async () => {
    forgetSigilSymbols()
    const symbols = {
      school: [{ name: 'Evocation', description: 'Evocation channels raw energy.' }],
      essence: [{ name: 'Fire', description: 'Fire represents flames and heat.' }], intent: [{ name: 'Burst', description: 'Burst represents inflicting harm.' }],
      reach: [{ name: 'Far', description: 'Far reaches beyond 120 feet.' }], flow: [{ name: 'Burst', description: 'Burst expands outward from a point.' }],
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes('/symbols') ? symbols : { sigil: 'v9' }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    expect(legend(spell(3), symbols).map((row) => `${row.label}: ${row.name}: ${row.meaning}`)).toEqual([
      'School: Evocation: channels raw energy.', 'Made of: Fire: flames and heat.', 'For: Burst: inflicting harm.', 'Reach: Far: reaches beyond 120 feet.',
      'Flow: Burst: expands outward from a point.', 'Runes: Fireball: its name, written around it where the frame has room.'])
    // (a server that says no schools: the rest is read all the same)
    expect(legend(spell(3), { ...symbols, school: undefined }).map((row) => row.label)).toEqual(['Made of', 'For', 'Reach', 'Flow', 'Runes'])
    render(<SigilButton spell={spell(3)} />)
    fireEvent.click(screen.getByRole('button', { name: "Fireball's sigil: see it drawn" }))
    await waitFor(() => expect(document.querySelector('.sigil-legend')).not.toBeNull())
    expect([...document.querySelectorAll('.sigil-legend dt')].map((e) => e.textContent)).toEqual(['School', 'Made of', 'For', 'Reach', 'Flow', 'Runes'])
    expect(document.querySelectorAll('.sigil-legend dd')[1]?.textContent).toBe('Fire flames and heat.')
    expect(document.querySelector('.sigil-words')).toBeNull()
    forgetSigilSymbols()
  })

  it("a sigil with a level of its own is drawn at that one only (plan 137)", async () => {
    const own = sigilSpell({ key: 'spell_pyre', name: 'Pyre', data: { sigil: { ...sigil, level: 3 } } }, 'sigil')!
    expect(own).toMatchObject({ id: 'spell_pyre', level: 3, school: 'Evocation', fixed: true })
    // (a spell with levels keeps its own, and may be cast higher)
    expect(sigilSpell({ key: 'sp191', name: 'Fireball', data: { id: 191, level: 3, sigil } }, 'sigil')).toMatchObject({ level: 3 })
    expect(sigilSpell({ key: 'sp191', name: 'Fireball', data: { id: 191, level: 3, sigil } }, 'sigil')!.fixed).toBeUndefined()
    render(<SigilButton spell={own} />)
    fireEvent.click(screen.getByRole('button', { name: "Pyre's sigil: see it drawn" }))
    await waitFor(() => expect(document.querySelector('.sigil-large')).not.toBeNull())
    expect(screen.queryByRole('group', { name: 'The level it is cast at' })).toBeNull()
  })
})
