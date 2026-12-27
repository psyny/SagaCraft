import type { BuildCheck, OpenSlot } from '../../api/types'
import { emptyBuild, requirementWords, shortNumber, slotState, withManual, withPick, withScore } from './build'

const slot = (changes: Partial<OpenSlot>): OpenSlot => ({
  path: '*:class', owner: null, owner_name: null, key: 'class', name: 'Class', text: '', mode: 'count', budget: 1, spent: 0,
  stack: false, upgrade: false, optional: false, categories: ['class'], picks: [], options: [], ...changes,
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
