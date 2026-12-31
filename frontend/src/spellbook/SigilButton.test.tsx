import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SigilButton from './SigilButton'
import { sigilSpell } from './SigilView'

const sigil = { school: 'Evocation', essence_top: ['Fire'], intent_top: ['Burst'], reach: 'far', flow: 'burst', style: {} }
const spell = (level: number) => ({ id: 191, name: 'Fireball', level, school: 'Evocation', sigil_params: sigil })

describe('a sigil opened large (plan 130)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ sigil: 'v9' }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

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
