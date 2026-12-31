import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ArchetypeDef, Ruleset } from '../api/types'
import { ArchetypeDetails, factText } from '../saga/build/BuildTab'
import SigilView, { sigilSpell, sigilWords } from './SigilView'

const sigil = { school: 'Evocation', essence_top: ['Fire', 'Light'], intent_top: ['Burst'], reach: 'far', flow: 'burst', style: {} }
const fireball = {
  key: 'sp1', name: 'Fireball', category: 'spell', description: '3rd-level Evocation', max_level: 1, variables: [], text: 'A bright streak.',
  data: { id: 191, level: 3, school: 'Evocation', range: '150 feet', casting_time: 'Action', classes: ['sorcerer', 'wizard'], ritual: false, sigil },
} as unknown as ArchetypeDef

describe('a spell read with its sigil (plan 124)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ sigil: 'v9' }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('reads what draws a sigil from the data its category names', () => {
    const spell = sigilSpell(fireball, 'sigil')!
    expect(spell).toMatchObject({ id: 191, name: 'Fireball', level: 3, school: 'Evocation' })
    expect(sigilWords(spell)).toEqual({ essence: ['Fire', 'Light'], intent: ['Burst'], reach: 'far', flow: 'burst' })
    expect(sigilSpell(fireball, undefined)).toBeNull()
    expect(sigilSpell(fireball, 'range')).toBeNull()
    expect(sigilSpell({ ...fireball, data: { sigil: { essence_top: [] } } }, 'sigil')).toBeNull()
    // Facts are plain text: lists joined, anything else left out
    expect([factText(' 150 feet '), factText(['a', 'b', 3]), factText(4), factText(false), factText({ a: 1 }), factText(undefined)])
      .toEqual(['150 feet', 'a, b, 3', '4', '', '', ''])
  })

  it('starts the player and tells it the spell', async () => {
    render(<SigilView spell={sigilSpell(fireball, 'sigil')!} />)
    const frame = await waitFor(() => screen.getByTitle("Fireball's sigil") as HTMLIFrameElement)
    expect(frame.getAttribute('src')).toContain('/api/spellbooks/sigil?v=v9')
    const told: Record<string, unknown>[] = []
    Object.defineProperty(frame, 'contentWindow', { value: { postMessage: (m: Record<string, unknown>) => told.push(m) } })
    const say = (data: unknown) => {
      const event = new MessageEvent('message', { data })
      Object.defineProperty(event, 'source', { value: frame.contentWindow })
      act(() => { window.dispatchEvent(event) })
    }
    say({ type: 'sc.ready' })
    expect(told[0]).toMatchObject({ type: 'sc.boot', mode: 'sigil' })
    say({ type: 'sc.player' })
    await waitFor(() => expect(told[1]).toMatchObject({ type: 'sc.cast', level: 3, animate: true, particles: false }))
    expect((told[1].spell as { name: string }).name).toBe('Fireball')
  })

  it("shows a spell's facts and sigil with its rules, as its category says", async () => {
    const ruleset = {
      kinds: {}, archetypes: [fireball],
      archetype_categories: [{ key: 'spell', name: 'Spell', sigil: 'sigil', facts: [{ key: 'range', name: 'Range' }, { key: 'classes', name: 'Classes' }, { key: 'missing', name: 'Missing' }] }],
    } as unknown as Ruleset
    render(<ArchetypeDetails archetype={fireball} ruleset={ruleset} />)
    expect(screen.getByText('Range').nextElementSibling?.textContent).toBe('150 feet')
    expect(screen.getByText('Classes').nextElementSibling?.textContent).toBe('sorcerer, wizard')
    expect(screen.queryByText('Missing')).toBeNull()
    expect(screen.getByText('Fire')).toBeTruthy()
    expect(screen.getByText('reach: far')).toBeTruthy()
    expect(screen.getByRole('img', { name: "Fireball's sigil" })).toBeTruthy()
    // A category that says nothing shows the rules alone
    const plain = { ...ruleset, archetype_categories: [{ key: 'spell', name: 'Spell' }] } as unknown as Ruleset
    const { container } = render(<ArchetypeDetails archetype={fireball} ruleset={plain} />)
    expect(container.querySelector('.build-facts')).toBeNull()
  })
})
