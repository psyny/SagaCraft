import { describe, expect, it } from 'vitest'
import type { ArchetypeCategory, ArchetypeDef } from '../../api/types'
import { filterValues, optionFilters } from './BuildTab'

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

  it('reads each value of a list, and orders words by the name they are shown with (plan 133)', () => {
    const made = [{ key: 'spell', name: 'Spell', filters: [{ key: 'purpose', name: 'Purpose', names: { Burst: 'Damage', Protection: 'Protection and healing' } }, { key: 'essence', name: 'Essence' }] }] as ArchetypeCategory[]
    const filters = optionFilters(made, [
      spell('a', { purpose: ['Burst'], essence: ['Fire', 'Radiance'] }), spell('b', { purpose: ['Protection', 'Burst'], essence: ['Radiance'] }),
      spell('c', { purpose: ['Creation'], essence: [] }),
    ])
    expect(filters).toEqual([
      { key: 'purpose', name: 'Purpose', values: [{ value: 'Creation', name: 'Creation' }, { value: 'Burst', name: 'Damage' }, { value: 'Protection', name: 'Protection and healing' }] },
      { key: 'essence', name: 'Essence', values: [{ value: 'Fire', name: 'Fire' }, { value: 'Radiance', name: 'Radiance' }] },
    ])
    expect(filterValues(['Fire', 'Fire', '', 3])).toEqual(['Fire', '3'])
    expect(filterValues('Evocation')).toEqual(['Evocation'])
    expect(filterValues(undefined)).toEqual([])
  })

  it('has nothing to offer without filters or with one value', () => {
    expect(optionFilters([{ key: 'spell', name: 'Spell' } as ArchetypeCategory], [spell('a', { level: 1 }), spell('b', { level: 2 })])).toEqual([])
    expect(optionFilters(categories, [spell('a', { level: 1 }), spell('b', { level: 1 })])).toEqual([])
  })
})

describe('options in their category\'s order (plan 129)', () => {
  it('orders by the data the category names, then by name, and leaves the others where they were', async () => {
    const { inCategoryOrder } = await import('./BuildTab')
    const categories = [{ key: 'spell', name: 'Spell', order: 'level' }, { key: 'feat', name: 'Feat' }] as ArchetypeCategory[]
    const all = [spell('Wish', { level: 9 }), spell('Alert', {}, 'feat'), spell('Shield', { level: 1 }), spell('Alarm', { level: 1 }),
      spell('Odd', { level: 'special' }), spell('Fire Bolt', { level: 0 }), spell('Actor', {}, 'feat')]
    const byKey = new Map(all.map((a) => [a.key, a]))
    const options = all.map((a) => ({ key: a.key }))
    expect(inCategoryOrder(options.filter((o) => byKey.get(o.key)!.category === 'spell'), categories, byKey).map((o) => o.key))
      .toEqual(['Fire Bolt', 'Alarm', 'Shield', 'Wish', 'Odd'])
    // Feats name no order: as given
    expect(inCategoryOrder(options.filter((o) => byKey.get(o.key)!.category === 'feat'), categories, byKey).map((o) => o.key)).toEqual(['Alert', 'Actor'])
    expect(inCategoryOrder(options, [{ key: 'spell', name: 'Spell' } as ArchetypeCategory], byKey)).toBe(options)
  })
})
