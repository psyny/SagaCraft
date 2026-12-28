import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Ruleset, SagaTemplateDoc } from '../../../api/types'
import CategoriesEditor, { formulaFor, variableName } from '../../../saga/template/CategoriesEditor'
import { stageRollsOf } from '../../StageRolls'
import { AskForm, byCategory, Prompts } from './RollRequests'
import type { AskOptions, RollRequest, RollType } from './types'

const types: RollType[] = [
  { id: 'd20', name: 'd20', dice: [{ count: 1, sides: 20 }], read: 'sum', x: 0, modifier: 0 },
  { id: 'advantage', name: 'Advantage', dice: [{ count: 2, sides: 20 }], read: 'highest', x: 0, modifier: 0 },
]
const options: AskOptions = {
  variables: [{ key: 'hp', name: 'HP', category: null, rolls: [] },
    { key: 'skill_modifier.perception', name: 'Perception', category: 'Skill', rolls: ['Normal', 'Advantage'] },
    { key: 'skill_modifier.stealth', name: 'Stealth', category: 'Skill', rolls: ['Normal', 'Advantage'] }],
  groups: [{ id: 1, name: 'Heroes', color: '#fff', party: true, resource_ids: [5] }],
  characters: [{ id: 5, name: 'Mira', player: true }],
}
const request: RollRequest = {
  id: 1, label: 'Perception', thing: 'Perception', dice: '1d20', sides: [20],
  choices: [{ key: 'normal', name: 'Normal', dice: '1d20', add: true }, { key: 'advantage', name: 'Advantage', dice: '2d20 (highest)', add: true }],
  prompts: [{ id: 3, resource_id: 5, name: 'Mira', bonus: 4, mine: true }],
}

describe('named rolls (plan 112)', () => {
  it('lists what is added by category', () => {
    expect(byCategory(options.variables).map(([c, list]) => [c, list.map((v) => v.name)])).toEqual([[null, ['HP']], ['Skill', ['Perception', 'Stealth']]])
  })

  it('asks for a variable with named rolls as the roller\'s pick, unless the DM names the roll', () => {
    const onAsk = vi.fn()
    render(<AskForm types={types} options={options} draft={null} onAsk={onAsk} onClose={() => undefined} />)
    expect(screen.getByRole('group', { name: 'Skill' })).toBeInTheDocument() // the select's group of the category
    fireEvent.change(screen.getByLabelText("What's added"), { target: { value: 'skill_modifier.perception' } })
    expect((screen.getByLabelText('Roll') as HTMLSelectElement).value).toBe('')
    expect(screen.getByRole('option', { name: 'Their pick (Normal, Advantage)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(onAsk.mock.calls[0][0]).toMatchObject({ type_id: null, variable: 'skill_modifier.perception', group_ids: [1] })
    fireEvent.change(screen.getByLabelText('Roll'), { target: { value: 'advantage' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(onAsk.mock.calls[1][0]).toMatchObject({ type_id: 'advantage' })
    // Back to a variable with none: a roll of the roller's
    fireEvent.change(screen.getByLabelText('Roll'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText("What's added"), { target: { value: 'hp' } })
    expect((screen.getByLabelText('Roll') as HTMLSelectElement).value).toBe('d20')
  })

  it('lets whoever rolls pick the named roll: a player, and the DM for them', () => {
    const onRoll = vi.fn()
    const props = { requests: [request], disabled: false, onRoll, onPreset: () => undefined, onDismiss: () => undefined }
    const { unmount } = render(<Prompts {...props} isDm={false} />)
    expect(screen.getByRole('button', { name: 'Roll Perception for Mira: Normal' }).textContent).toContain('+4')
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception for Mira: Advantage' }))
    expect(onRoll).toHaveBeenCalledWith(request.prompts[0], 'advantage')
    unmount()
    render(<Prompts {...props} isDm />)
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception for Mira: Normal' }))
    expect(onRoll).toHaveBeenLastCalledWith(request.prompts[0], 'normal')
  })

  it('finds the Stage\'s dice roller for sheets: the first one you may roll on, not while building', () => {
    const sets = [{ id: 1, type: 'actors_scene' }, { id: 2, type: 'dice', content: { can_roll: false, roll_types: types } },
      { id: 3, type: 'dice', content: { can_roll: true, roll_types: types } }]
    expect(stageRollsOf(sets, false)).toEqual({ setId: 3, types: ['d20', 'advantage'] })
    expect(stageRollsOf(sets, true)).toBeNull()
    expect(stageRollsOf(sets.slice(0, 2), false)).toBeNull()
  })
})

describe('the template\'s categories (plan 112)', () => {
  const doc = {
    kinds: { character: {
      attributes: [{ key: 'wisdom', name: 'Wisdom', type: 'number' }], types: {},
      lists: [{ key: 'skills', name: 'Skills', members: [{ key: 'perception', name: 'Perception', base: 'wisdom' }] }],
      categories: [
        { key: 'skill', name: 'Skill proficiency', list: 'skills', type: 'number', label: '{member} proficiency', default: 0, view: ['admins'], edit: ['admins'], rolls: [] },
        { key: 'skill_modifier', name: 'Skill', list: 'skills', type: 'calculated', label: '{member}', formula: 'floor((base - 10) / 2) + skill * 2', view: ['admins'], edit: [],
          rolls: [{ key: 'normal', name: 'Normal', roll: 'd20', add: true }] },
      ],
    } },
  } as unknown as SagaTemplateDoc

  it('writes a category\'s name and formula out for a member', () => {
    expect(variableName('{member} save', 'Wisdom')).toBe('Wisdom save')
    expect(formulaFor('floor((base - 10) / 2) + skill * max(level, 1) + skill.stealth', { key: 'perception', base: 'wisdom' }, ['skill', 'skill_modifier']))
      .toBe('floor((wisdom - 10) / 2) + skill.perception * max(level, 1) + skill.stealth')
  })

  it('saves lists and categories whole, new ones without a key (the server\'s to give)', () => {
    const run = vi.fn(() => Promise.resolve(true))
    render(<CategoriesEditor doc={doc} run={run} rollTypes={types} Roles={() => null} />)
    expect(screen.getByText('floor((wisdom - 10) / 2) + skill.perception * 2')).toBeInTheDocument() // the formula, for the first member
    fireEvent.change(screen.getByLabelText('New member…'), { target: { value: 'Stealth' } })
    fireEvent.keyDown(screen.getByLabelText('New member…'), { key: 'Enter' })
    expect(run).toHaveBeenLastCalledWith('categories.set', { changes: { lists: [{ key: 'skills', name: 'Skills', members: [
      { key: 'perception', name: 'Perception', base: 'wisdom' }, { name: 'Stealth', base: null }] }] } })
    fireEvent.change(screen.getByLabelText('New roll (Advantage…)', { selector: '.cat-card:last-of-type input' }), { target: { value: 'Advantage' } })
    fireEvent.keyDown(screen.getByLabelText('New roll (Advantage…)', { selector: '.cat-card:last-of-type input' }), { key: 'Enter' })
    const sent = (run.mock.lastCall as unknown as [string, { changes: { categories: { rolls: unknown[] }[] } }])[1].changes.categories
    expect(sent[1].rolls).toEqual([{ key: 'normal', name: 'Normal', roll: 'd20', add: true }, { name: 'Advantage', roll: 'd20', add: true }])
  })
})

describe('a sheet\'s rolls (plan 112)', () => {
  it('are its variable\'s named rolls the dice roller can make', async () => {
    const { namedRollsOf } = await import('../../../saga/sheet/CharacterSheet')
    const ruleset = { kinds: { character: { types: { pc: { attributes: [
      { key: 'skill_modifier.perception', rolls: [{ key: 'normal', name: 'Normal', roll: 'd20', add: true }, { key: 'lucky', name: 'Lucky', roll: 'd7', add: true }] },
      { key: 'hp' }] } } } } } as unknown as Ruleset
    expect(namedRollsOf(ruleset, 'skill_modifier.perception', ['d20']).map((r) => r.key)).toEqual(['normal'])
    expect(namedRollsOf(ruleset, 'hp', ['d20'])).toEqual([])
    expect(namedRollsOf(undefined, 'hp', ['d20'])).toEqual([])
  })
})
