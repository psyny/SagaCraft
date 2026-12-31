import { describe, expect, it } from 'vitest'
import { effectFile, fileName, parseEffectFile, withoutPictures } from './effectFile'

describe('effect files (plan 143)', () => {
  it('a file names its type and kind, and reads back as that type only', () => {
    const file = effectFile('environment', 'Stormy Sea', { far: { effects: [] } }, 'weather')
    expect(fileName(file)).toBe('stormy-sea.environment.json')
    expect(fileName(effectFile('action_effect', 'Ação!', {}))).toBe('acao.action-effect.json')
    const text = JSON.stringify(file)
    expect(parseEffectFile(text, 'environment', 'weather')).toEqual(file)
    expect(() => parseEffectFile(text, 'environment', 'stage')).toThrow('This file is a world map weather, not an environment')
    expect(() => parseEffectFile(text, 'fog_preset')).toThrow('This file is a world map weather, not a fog preset')
    expect(() => parseEffectFile(JSON.stringify(effectFile('fog_preset', 'Mist', {})), 'action_effect')).toThrow('This file is a fog preset, not an action effect')
    for (const bad of ['', 'nope', '[]', '{"sagacraft":"template"}', '{"sagacraft":"effect","type":"fog_preset","data":[]}']) {
      expect(() => parseEffectFile(bad, 'fog_preset')).toThrow('This is not an effect file')
    }
  })

  it("an environment's pictures stay in the Saga: the setting is emptied, its address dropped", () => {
    const layer = { effects: [{ kind: 'picture', params: { image: 7, image_url: '/api/files/7?sig=x', opacity: 0.5 } }, { kind: 'rain', params: { amount: 3 } }] }
    expect(withoutPictures(layer)).toEqual({ effects: [{ kind: 'picture', params: { image: null, opacity: 0.5 } }, { kind: 'rain', params: { amount: 3 } }] })
    expect(layer.effects[0].params.image).toBe(7) // (the page's own is untouched)
  })
})
