import type { BuildCheck, OpenSlot, Ruleset, ScoreMethod } from '../../api/types'
import { builtType, emptyBuild, excerpt, methodWords, requirementWords, sharedCategories, sharedCategoryOf, shortNumber, slotState, withManual, withPick, withScore } from './build'

const slot = (changes: Partial<OpenSlot>): OpenSlot => ({
  path: '*:class', owner: null, owner_name: null, key: 'class', name: 'Class', text: '', mode: 'count', budget: 1, spent: 0,
  stack: false, upgrade: false, optional: false, categories: ['class'], picks: [], options: [], ...changes,
})

describe('Who is built (plan 113)', () => {
  const creation = { slots: [{ key: 'class' }], scores: null }
  it('every type unless the template names some', () => {
    expect(builtType({ creation } as unknown as Ruleset, 'npc')).toBe(true)
    const players = { creation: { ...creation, types: ['pc'] } } as unknown as Ruleset
    expect([builtType(players, 'pc'), builtType(players, 'npc'), builtType(players, null)]).toEqual([true, false, false])
    expect(builtType({ creation: { slots: [], scores: null } } as unknown as Ruleset, 'pc')).toBe(false)
  })
})

describe('A character build in the editor (plan 100)', () => {
  it('a choice of one swaps its pick; a choice of several adds, changes a level in place, and takes off', () => {
    let build = withPick(emptyBuild(), slot({}), 'werewolf', 1)
    build = withPick(build, slot({}), 'vampire', 1)
    expect(build.picks['*:class']).toEqual([{ key: 'vampire', level: 1 }])
    const gifts = slot({ path: 'werewolf:gifts', mode: 'points', budget: 3 })
    build = withPick(build, gifts, 'a', 1)
    build = withPick(build, gifts, 'b', 1)
    build = withPick(build, gifts, 'a', 2)
    expect(build.picks['werewolf:gifts']).toEqual([{ key: 'a', level: 2 }, { key: 'b', level: 1 }])
    build = withPick(withPick(build, gifts, 'a', 0), gifts, 'b', 0)
    expect('werewolf:gifts' in build.picks).toBe(false)
  })

  it('scores keep their values within a method and start over with another', () => {
    let build = withScore(emptyBuild(), 'array', 'strength', 15)
    build = withScore(build, 'array', 'dexterity', 14)
    expect(build.scores).toEqual({ method: 'array', values: { strength: 15, dexterity: 14 } })
    expect(withScore(build, 'array', 'strength', null).scores!.values).toEqual({ dexterity: 14 })
    expect(withScore(build, 'points').scores).toEqual({ method: 'points', values: {} })
  })

  it('archetypes given by hand: added, their level changed, taken off', () => {
    let build = withManual(emptyBuild(), 'blessed', 1)
    build = withManual(build, 'blessed', 3)
    expect(build.manual).toEqual([{ key: 'blessed', level: 3 }])
    expect(withManual(build, 'blessed', 0).manual).toEqual([])
  })

  it('says how a choice stands and what an archetype needs', () => {
    const check = { issues: [{ level: 'todo', path: '*:class', key: null, text: 'Choose a class' }, { level: 'error', path: 'x:y', key: 'z', text: 'No' }] } as BuildCheck
    expect(slotState(slot({}), check)).toBe('todo')
    expect(slotState(slot({ path: 'x:y' }), check)).toBe('error')
    expect(slotState(slot({ path: 'other' }), check)).toBe('done')
    const byKey = new Map([['werewolf', { key: 'werewolf', name: 'Werewolf' }]]) as never
    expect(requirementWords([{ kind: 'has', key: 'werewolf', level: 5, from_level: 1 }, { kind: 'value', variable: 'strength', at_least: 13, from_level: 2 }], byKey, { strength: 'Strength' }))
      .toEqual([{ from: 1, text: 'Werewolf 5' }, { from: 2, text: 'Strength 13' }])
    expect(shortNumber({ current: 7, max: 10 })).toBe('7 / 10')
  })
})

describe('The guided builder for someone new (plan 105)', () => {
  const from = (changes: Partial<{ categories: string[]; tags: string[]; keys: string[] }>) => ({ categories: [], tags: [], keys: [], ...changes })
  const ruleset = {
    creation: { slots: [{ key: 'class', from: from({ categories: ['class'] }) }, { key: 'skills', from: from({ categories: ['skill'] }) }, { key: 'increases', from: from({ categories: ['increase'] }) }], scores: null },
    archetypes: [
      { key: 'werewolf', category: 'class', slots: [{ key: 'skill', from: from({ keys: ['stealth'] }) }, { key: 'asi', from: from({ categories: ['increase'] }) }, { key: 'genes', from: from({ categories: ['gene'] }) }] },
      { key: 'artisan', category: 'background', slots: [{ key: 'skill', from: from({ keys: ['stealth', 'arcana'] }) }] },
      { key: 'stealth', category: 'skill' }, { key: 'arcana', category: 'skill' }, { key: 'plus', category: 'increase' },
    ],
  } as unknown as Ruleset

  it('categories given by the template and by archetypes are one step each, the one with more givers last', () => {
    expect(sharedCategories(ruleset)).toEqual(['increase', 'skill']) // (class isn't shared: nothing gives a class)
    const category = (key: string) => ruleset.archetypes!.find((a) => a.key === key)?.category
    const option = (key: string) => ({ key, level: 0, max: 1, blocked: null, cost: 1 })
    expect(sharedCategoryOf(slot({ options: [option('stealth'), option('arcana')] }), ['skill'], category)).toBe('skill')
    expect(sharedCategoryOf(slot({ options: [option('stealth'), option('plus')] }), ['skill'], category)).toBeNull()
    expect(sharedCategoryOf(slot({ options: [] }), ['skill'], category)).toBeNull()
  })

  it('says each way of generating scores in plain words', () => {
    const array: ScoreMethod = { key: 'a', name: 'Array', kind: 'array', values: [8, 15, 10] }
    expect(methodWords(array)).toContain('(15, 10, 8)')
    const roll: ScoreMethod = { key: 'r', name: 'Roll', kind: 'roll', dice: 4, sides: 6, keep: 3, add: 0, sets: 2, order: 'free', min_total: null }
    expect(methodWords(roll)).toContain('4d6, keep the highest 3')
    expect(methodWords(roll)).toContain('2 times over')
  })

  it("previews an option's text, plain and cut at a word; nothing for a stat block", () => {
    expect(excerpt('*You learned a trade.* **Edge.** You judge things.')).toBe('You learned a trade. You judge things.')
    expect(excerpt('**Hit die.** d12 per level')).toBe('')
    const long = excerpt('word '.repeat(80))
    expect(long.endsWith('…')).toBe(true)
    expect(long.length).toBeLessThanOrEqual(171)
    expect(excerpt(undefined)).toBe('')
  })
})
