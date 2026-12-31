import { describe, expect, it } from 'vitest'
import { fragmentOf, LAYER_TYPES } from './layers'
import { colorOf, forPlay, phaseOf, resolve, shiftOf, type LayerSpec, type PlayEffect } from './resolve'

const color = { source: 'picked' as const, color: '#ff0000', light: [0, 0] as [number, number], hue: [0, 0] as [number, number] }
const effect: PlayEffect = { seconds: [1, 3], level: false, layers: [
  { type: 'flame', solid: false, start: 0, length: 1, color, params: { intensity: [0.2, 0.8], size: [0.5, 0.5], speed: [0, 1], chaos: [0.1, 0.9] } },
  { type: 'sparks', solid: true, start: 0.5, length: 0.5, color: { ...color, source: 'player' }, params: { amount: [0.25, 0.75], direction: 'in', trail: [0.4, 0.6], flare: [1, 1], shape: 'diamond' } },
] }

describe('action effects (plan 141)', () => {
  it('a play draws each number inside its range: the same for the same seed, another for another', () => {
    const a = resolve(effect, 42, {}), again = resolve(effect, 42, {}), b = resolve(effect, 43, {})
    expect(a).toEqual(again)
    expect(a.seconds).not.toBe(b.seconds)
    for (const play of [a, b]) {
      expect(play.seconds).toBeGreaterThanOrEqual(1)
      expect(play.seconds).toBeLessThanOrEqual(3)
      const [intensity, size] = play.layers[0].v
      expect(intensity).toBeGreaterThanOrEqual(0.2)
      expect(intensity).toBeLessThanOrEqual(0.8)
      expect(size).toBe(0.5)
      expect(play.layers[1].w[0]).toBeGreaterThanOrEqual(0.25)
      expect(play.layers[1].w[2]).toBe(2) // inwards
      expect(play.layers[1].w[3]).toBe(2) // a diamond
      expect(play.layers[1].x[0]).toBeGreaterThanOrEqual(0.4)
      expect(play.layers[1].x[0]).toBeLessThanOrEqual(0.6)
      expect(play.layers[1].x[1]).toBe(1)
      expect(play.layers[0].x).toEqual([0, 0, 0, 0]) // (no trail, no flare, unless said)
      expect(play.layers[1].solid).toBe(true)
    }
  })

  it("a layer's colour is picked, or its character's, with its own when there is none; its shifts are ranges", () => {
    expect(colorOf(color, { player: '#0000ff' })).toEqual([1, 0, 0])
    expect(colorOf({ ...color, source: 'player' }, { player: '#0000ff' })).toEqual([0, 0, 1])
    expect(colorOf({ ...color, source: 'group' }, { player: '#0000ff', group: null })).toEqual([1, 0, 0])
    expect(colorOf({ ...color, source: 'archetype' }, { archetype: '#00ff00' })).toEqual([0, 1, 0])
    // Lighter or darker as shares, the hue in radians: the shaders run through each range their own way
    const shift = shiftOf({ ...color, light: [-25, 50], hue: [-90, 180] })
    expect(shift.slice(0, 2)).toEqual([-0.25, 0.5])
    expect(shift[2]).toBeCloseTo(-Math.PI / 2)
    expect(shift[3]).toBeCloseTo(Math.PI)
    expect(shiftOf({ ...color, light: 20, hue: 0 } as never).slice(0, 2)).toEqual([0.2, 0.2]) // (one kept as a single number)
    expect(resolve(effect, 1, {}).layers[0].shift).toEqual([0, 0, 0, 0])
    expect(resolve(effect, 1, { player: '#0000ff' }).layers[1].color).toEqual([0, 0, 1])
  })

  it('a layer plays for its share of the time, fading in and out', () => {
    const late = { start: 0.5, length: 0.5 }
    expect(phaseOf(late, 0.4, 2)).toBeNull()
    expect(phaseOf(late, 1.5, 2)!.p).toBeCloseTo(0.5)
    expect(phaseOf(late, 1.5, 2)!.env).toBe(1)
    expect(phaseOf(late, 1.0, 2)!.env).toBe(0)
    expect(phaseOf(late, 2.0, 2)!.env).toBe(0)
    expect(phaseOf(late, 2.1, 2)).toBeNull()
  })

  it('the editor plays what the server would: ranges as shares of what each setting allows', () => {
    const specs: Record<string, LayerSpec> = { sparks: { name: 'Sparks', params: [
      { key: 'amount', label: 'How many', type: 'range', min: 4, max: 28, default: [14, 22] },
      { key: 'direction', label: 'They fly', type: 'choice', options: [['out', 'Outwards'], ['in', 'Inwards']], default: 'out' }] } }
    const play = forPlay({ seconds: [1, 2], level: true, layers: [
      { type: 'sparks', blend: 'solid', start: 20, length: 50, color, params: { amount: [4, 16] } },
      { type: 'gone', blend: 'light', start: 0, length: 100, color, params: {} }] }, specs)
    expect(play.layers).toEqual([{ type: 'sparks', solid: true, start: 0.2, length: 0.5, color, params: { amount: [0, 0.5], direction: 'out' } }])
  })

  it('every kind of layer has its drawing', () => {
    expect([...LAYER_TYPES].sort()).toEqual(['arcs', 'circle', 'drops', 'fireball', 'flame', 'glow', 'mist', 'motes', 'rays', 'ring', 'sparks', 'splashes', 'vines', 'wildfire'])
    for (const type of LAYER_TYPES) expect(fragmentOf(type)).toContain('void main()')
    expect(fragmentOf('sigil')).toBeNull()
  })
})
