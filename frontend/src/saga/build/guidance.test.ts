import type { ArchetypeDef, BuildCheck, GuidanceTheme, Ruleset } from '../../api/types'
import { rolledDice, rollWords, withScore, withScoreSet } from './build'
import { byFit, fitOf, planLeft, tagName, themeOf, withThemeScores } from './guidance'
import { levelWords } from '../TokensWindow'

const archetype = (key: string, tags: string[]): ArchetypeDef => ({ key, name: key, category: 'gene', description: '', max_level: 3, variables: [], tags })
const theme: GuidanceTheme = {
  key: 'pack', name: 'Pack Alpha', pitch: '', text: '', difficulty: 2, tags: { support: 3, howl: 2, melee: 1 },
  plan: [{ key: 'howl', level: 2, note: 'Your voice.' }, { key: 'claws', level: 1, note: '' }], scores: { str: 15, con: 14 },
}
const ruleset = {
  guidance: { tags: [{ key: 'support', name: 'Support', text: '' }], themes: [theme] },
  creation: { slots: [], scores: { variables: ['str', 'con'], base: 10, methods: [{ key: 'rolled', name: 'Rolled', kind: 'roll' }, { key: 'array', name: 'Array', kind: 'array', values: [15, 14] }] } },
} as unknown as Ruleset

describe('guidance', () => {
  const byKey = new Map([archetype('howl', ['howl']), archetype('aid', ['support', 'melee']), archetype('bite', ['melee']), archetype('swim', [])].map((a) => [a.key, a]))

  it('reads how an archetype fits a theme', () => {
    expect(fitOf(theme, byKey.get('aid'))).toEqual({ planned: null, score: 4, tags: ['support', 'melee'] })
    expect(fitOf(theme, byKey.get('howl')).planned?.note).toBe('Your voice.')
    expect(fitOf(null, byKey.get('aid')).score).toBe(0)
    expect(tagName(ruleset, 'support')).toBe('Support')
    expect(tagName(ruleset, 'howl')).toBe('Howl')
  })

  it("orders options: the plan's first, then by fit, the rest as they were", () => {
    const options = ['swim', 'bite', 'aid', 'howl'].map((key) => ({ key }))
    expect(byFit(options, theme, byKey).map((o) => o.key)).toEqual(['howl', 'aid', 'bite', 'swim'])
    expect(byFit(options, null, byKey)).toBe(options)
  })

  it("knows what's left of a plan and suggests its scores", () => {
    const check = { archetypes: [{ key: 'howl', level: 1 }, { key: 'claws', level: 1 }] } as BuildCheck
    expect(planLeft(theme, check).map((s) => s.key)).toEqual(['howl'])
    const build = { picks: {}, scores: null, manual: [], theme: 'pack' }
    expect(themeOf(ruleset, build)?.name).toBe('Pack Alpha')
    // (a way that isn't rolled)
    expect(withThemeScores(build, theme, ruleset).scores).toEqual({ method: 'array', values: { str: 15, con: 14 } })
  })
})

describe('rolled scores and levels in words', () => {
  it('shows which dice were dropped', () => {
    expect(rolledDice({ dice: [3, 6, 3, 1], kept: [6, 3, 3] })).toEqual([
      { value: 3, dropped: false }, { value: 6, dropped: false }, { value: 3, dropped: false }, { value: 1, dropped: true }])
    expect(rollWords({ key: 'r', name: 'R', kind: 'roll', dice: 4, sides: 6, keep: 3, add: 0, sets: 1, order: 'free', min_total: null })).toBe('4d6, keep the highest 3')
    expect(rollWords({ key: 'r', name: 'R', kind: 'roll', dice: 2, sides: 6, keep: 2, add: 6, sets: 1, order: 'free', min_total: null })).toBe('2d6 + 6')
  })

  it('keeps the picked set while scores are placed', () => {
    const picked = withScoreSet({ picks: {}, scores: null, manual: [] }, 'rolled', 1)
    expect(withScore(picked, 'rolled', 'str', 14).scores).toEqual({ method: 'rolled', values: { str: 14 }, set: 1 })
    expect(withScore(picked, 'array').scores).toEqual({ method: 'array', values: {} })
  })

  it('words a level and a waiting level-up', () => {
    expect(levelWords(3, 3)).toBe('level 3')
    expect(levelWords(3, 4)).toBe('level 3 → 4')
    expect(levelWords(null, 2)).toBe('')
  })
})
