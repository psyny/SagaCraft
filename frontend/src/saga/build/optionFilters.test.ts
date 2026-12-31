import { describe, expect, it } from 'vitest'
import type { ArchetypeCategory, ArchetypeDef } from '../../api/types'
import { optionFilters } from './BuildTab'

const spell = (key: string, data: Record<string, unknown>, category = 'spell') => ({ key, name: key, category, data }) as unknown as ArchetypeDef

describe('what a list of options is narrowed by (plan 126)', () => {
  const categories = [
    { key: 'spell', name: 'Spell', filters: [{ key: 'level', name: 'Level', names: { '0': 'Cantrip' } }, { key: 'school', name: 'School' }, { key: 'book', name: 'Book' }] },
    { key: 'feat', name: 'Feat', filters: [{ key: 'level', name: 'Feat level' }, { key: 'kind', name: 'Kind' }] },
  ] as ArchetypeCategory[]

  it('offers the values the options have, numbers in order, with their names', () => {
    const filters = optionFilters(categories, [
      spell('a', { level: 10, school: 'Evocation', book: 'PHB' }), spell('b', { level: 0, school: 'Abjuration', book: 'PHB' }),
      spell('c', { level: 2, school: 'Evocation', book: 'PHB' }), spell('d', { school: '' }),
    ])
    expect(filters).toEqual([
      { key: 'level', name: 'Level', values: [{ value: '0', name: 'Cantrip' }, { value: '2', name: 'Level 2' }, { value: '10', name: 'Level 10' }] },
      { key: 'school', name: 'School', values: [{ value: 'Abjuration', name: 'Abjuration' }, { value: 'Evocation', name: 'Evocation' }] },
    ])
  })

  it('reads a filter from the category that names it, once per key', () => {
    const filters = optionFilters(categories, [
      spell('a', { level: 1, kind: 'x' }), spell('b', { level: 2, kind: 'y' }),
      spell('f', { kind: 'general' }, 'feat'), spell('g', { kind: 'origin' }, 'feat'),
    ])
    expect(filters.map((f) => [f.key, f.name, f.values.length])).toEqual([['level', 'Level', 2], ['kind', 'Kind', 2]])
  })

  it('has nothing to offer without filters or with one value', () => {
    expect(optionFilters([{ key: 'spell', name: 'Spell' } as ArchetypeCategory], [spell('a', { level: 1 }), spell('b', { level: 2 })])).toEqual([])
    expect(optionFilters(categories, [spell('a', { level: 1 }), spell('b', { level: 1 })])).toEqual([])
  })
})
