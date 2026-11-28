import { describe, expect, it } from 'vitest'
import type { LocationMap } from '../api/types'
import { hash, minimapKey } from './minimap'
import { dotColor } from '../stage/sets/maps/Minimap'

const map: LocationMap = {
  location: { id: 5, name: 'Riverton' }, version: 1, size: [400, 200],
  grid: { type: 'square', size: 50, x: 0, y: 0, cols: 8, rows: 4, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.4, mode: 'color', line: 1 },
  links: [], paths: [], regions: [], fog: { enabled: true, states: '2'.repeat(32) }, image: { url: '/api/maps/5?v=1&g=2&l=layer1&e=9&s=abc' },
  background: '#000000', layers: [{ id: 'layer1', name: 'Map', see_through: false }], layer: 'layer1', tokens: [],
}

describe("the map Set's minimap (plan 64)", () => {
  it('is cached by what its picture shows: not tokens, not the signed address', () => {
    const key = minimapKey(map)
    expect(minimapKey({ ...map, version: 2, image: { url: '/api/maps/5?v=2&g=2&l=layer1&e=99&s=def' } })).toBe(key)
    expect(minimapKey({ ...map, tokens: [{ id: 't1', kind: 'character', tile: [1, 1], size: 1, name: 'A', icon: null, color: '#fff', style: 'gradient' }] })).toBe(key)
    expect(minimapKey({ ...map, fog: { enabled: true, states: '1'.repeat(32) } })).not.toBe(key)
    expect(minimapKey({ ...map, layer: 'layer2' })).not.toBe(key)
    expect(minimapKey({ ...map, paint: { palette: [], tiles: 'AAA' } as unknown as LocationMap['paint'] })).not.toBe(key)
    expect(hash('a')).not.toBe(hash('b'))
  })
  it("colours a token's dot by its group, else its player, else neutral", () => {
    expect(dotColor({ group_color: '#e2604f', color: '#5fae7a' })).toBe('#e2604f')
    expect(dotColor({ group_color: null, color: '#5fae7a' })).toBe('#5fae7a')
    expect(dotColor({ color: '#000000' })).toBe('#cfc7b4')
  })
})
