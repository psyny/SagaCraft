import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ActionDef, SagaTemplateView } from '../../api/types'
import { ActionsTab } from './RulesEditors'

const action = (key: string, name: string, more: Partial<ActionDef> = {}): ActionDef => ({
  key, name, description: '', on: 'character', types: [], who: 'owner', costs: [], changes: [], triggers: [], ...more,
})
const trigger = (target: 'self' | 'group_characters', key: string) => ({ target, action: key, skip_costs: false, skip_changes: false, skip_triggers: false })
const actions = [
  action('long_rest', 'Long Rest'),
  action('party_long_rest', 'Long Rest', { on: 'group', who: 'admins', triggers: [trigger('group_characters', 'long_rest')] }),
  action('restore_ki', 'Ki: back to full', { kind: 'system', listed: false, after: ['long_rest'], archetypes: ['monk'] }),
  action('fireball', 'Fireball', { kind: 'spell' }),
  action('alarm', 'Alarm', { kind: 'spell' }),
]
const view = { template: { kinds: { character: { attributes: [], types: {} }, item: { attributes: [], types: {} } }, actions, conditions: [],
  archetypes: [{ key: 'monk', name: 'Monk', category: 'class' }], archetype_categories: [{ key: 'class', name: 'Class' }] } } as unknown as SagaTemplateView

describe('Template › Actions (plan 146)', () => {
  it('sections the cards by what the actions are like, alphabetical, each saying what it is on', () => {
    render(<ActionsTab view={view} run={vi.fn(() => Promise.resolve(true))} error="" />)
    expect(screen.getAllByRole('region').map((s) => s.getAttribute('aria-label'))).toEqual(['Common', 'Spells', 'System'])
    const common = within(screen.getByRole('region', { name: 'Common' }))
    expect(common.getAllByRole('button').map((b) => b.querySelector('.on-tag')?.textContent)).toEqual(['Characters', 'Groups'])
    expect(within(screen.getByRole('region', { name: 'Spells' })).getAllByRole('button').map((b) => b.querySelector('strong')?.textContent)).toEqual(['Alarm', 'Fireball'])
    expect(within(screen.getByRole('region', { name: 'System' })).getByText('Runs after Long Rest')).toBeTruthy()
  })

  it('says what makes an action run, lets it run after others, and refuses what would loop', () => {
    const run = vi.fn(() => Promise.resolve(true))
    render(<ActionsTab view={view} run={run} error="" />)
    fireEvent.click(within(screen.getByRole('region', { name: 'Common' })).getAllByRole('button')[0]) // the character's Long Rest
    // Mechanics: what runs after it is listed there, read-only
    fireEvent.click(screen.getByRole('tab', { name: 'Mechanics' }))
    expect(screen.getByText(/Also runs after it/)).toBeTruthy()
    // Triggered by: the group's rest triggers it; it may run after others, but not after what it makes run
    fireEvent.click(screen.getByRole('tab', { name: 'Triggered by' }))
    const links = screen.getAllByRole('button', { name: 'Long Rest' })
    expect(links.some((b) => b.parentElement?.querySelector('.on-tag')?.textContent === 'Groups')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '＋ Run after…' }))
    const list = within(screen.getByRole('listbox', { name: '＋ Run after…' }))
    expect(list.getAllByRole('option').map((o) => o.textContent)).toEqual(['Alarm' + 'Characters', 'Fireball' + 'Characters', 'Ki: back to full' + 'would loop' + 'Characters']) // (refused: its reason instead of "Monk")
    expect((list.getByRole('option', { name: /Ki: back to full/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(list.getByRole('option', { name: /Alarm/ }))
    expect(run).toHaveBeenCalledWith('action.update', { key: 'long_rest', changes: { after: ['alarm'] } })
    // Trigger chain: the group's rest on its left, what runs after it on its right; a box opens its action, on the same tab
    fireEvent.click(screen.getByRole('tab', { name: 'Trigger chain' }))
    const nodes = [...document.querySelectorAll('.chain-node')].map((n) => [n.querySelector('.chain-node-name')!.textContent, (n as HTMLElement).style.left])
    expect(nodes).toEqual([['Long Rest', '0px'], ['Long Rest', '336px'], ['Ki: back to full', '672px']])
    expect(document.querySelectorAll('.chain-link.trigger').length).toBe(1)
    expect(document.querySelectorAll('.chain-link.after').length).toBe(1)
    fireEvent.click(document.querySelectorAll('.chain-node')[2])
    expect(screen.getByRole('tab', { name: 'Trigger chain' }).getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('.chain-node.here .chain-node-name')!.textContent).toBe('Ki: back to full')
  })
})
