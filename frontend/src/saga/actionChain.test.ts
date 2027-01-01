import { describe, expect, it } from 'vitest'
import { chainOf, links, loopThrough, sections, wouldLoop } from './actionChain'

const action = (key: string, more: { triggers?: string[]; after?: string[]; kind?: string; name?: string } = {}) => ({
  key, name: more.name ?? key, kind: more.kind,
  triggers: (more.triggers ?? []).map((a) => ({ target: 'self' as const, action: a, skip_costs: false, skip_changes: false, skip_triggers: false })),
  after: more.after,
})

// A party's rest runs each character's; what comes back says it runs after the rest
const actions = [
  action('party_rest', { triggers: ['rest'] }),
  action('rest', { name: 'Rest' }),
  action('ki', { after: ['rest'], kind: 'system', name: 'Ki: back' }),
  action('rage', { after: ['rest'], kind: 'system', name: 'Rage: back' }),
  action('echo', { after: ['ki'], kind: 'system' }),
  action('fireball', { kind: 'spell', name: 'Fireball' }),
  action('alarm', { kind: 'spell', name: 'alarm' }),
]

describe('how actions are organized and linked (plan 146)', () => {
  it('sections them by what they are like, in alphabetical order', () => {
    const got = sections(actions)
    expect(got.map((s) => s.title)).toEqual(['Common', 'Spells', 'System'])
    expect(got[1].actions.map((a) => a.name)).toEqual(['alarm', 'Fireball'])
  })

  it('reads triggers and "runs after" as one kind of link', () => {
    expect(links(actions)).toEqual([
      { from: 'party_rest', to: 'rest', how: 'trigger' },
      { from: 'rest', to: 'ki', how: 'after' },
      { from: 'rest', to: 'rage', how: 'after' },
      { from: 'ki', to: 'echo', how: 'after' },
    ])
  })

  it('finds what would loop', () => {
    expect(wouldLoop(actions, 'echo', 'rest')).toBe(true) // rest → ki → echo → rest
    expect(wouldLoop(actions, 'rest', 'rest')).toBe(true)
    expect(wouldLoop(actions, 'rest', 'echo')).toBe(false) // already on its way: no loop
    expect(wouldLoop(actions, 'fireball', 'rest')).toBe(false)
    expect(loopThrough(actions, 'rest')).toBeNull()
    const looped = [...actions.filter((a) => a.key !== 'rest'), action('rest', { after: ['echo'] })]
    expect(loopThrough(looped, 'ki')).toEqual(['ki', 'echo', 'rest', 'ki'])
  })

  it('lays an action’s chain out in columns by steps away', () => {
    const chain = chainOf(actions, 'rest')
    expect(chain.columns).toEqual([-1, 0, 1, 2])
    expect(chain.nodes).toEqual([
      { key: 'party_rest', column: -1, row: 0 },
      { key: 'rest', column: 0, row: 0 },
      { key: 'ki', column: 1, row: 0 },
      { key: 'rage', column: 1, row: 1 },
      { key: 'echo', column: 2, row: 0 },
    ])
    expect(chain.rows).toBe(2)
    expect(chainOf(actions, 'fireball').nodes).toEqual([{ key: 'fireball', column: 0, row: 0 }])
  })
})
