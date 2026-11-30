import type { EfxEffect } from '../../api/types'
import { landingMarks, MAP_WEATHER_KINDS, MapWeatherSim, type LandingKind, type WeatherSurface } from './weatherSim'

/** A 2D context that records what's drawn (jsdom has none). */
function fakeContext() {
  const calls: { name: string; args: number[] }[] = []
  const record = (name: string) => (...args: unknown[]) => { calls.push({ name, args: args.filter((a): a is number => typeof a === 'number') }) }
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key: string) {
      if (key in target) return target[key]
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop: () => undefined })
      return record(key)
    },
    set(target, key: string, value) { target[key] = value; return true },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

const effect = (kind: string, params: Record<string, unknown>): EfxEffect =>
  ({ id: `${kind}-test`, kind, params, intensity: [70, 70], vary: 0 }) as EfxEffect

describe('the weather over a map (plan 49): it falls onto the map', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext().ctx as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('rain lands on the ground in view and splashes there', () => {
    const sim = new MapWeatherSim([effect('weather', { kind: 'rain', wind: 20 })])
    const { ctx, calls } = fakeContext()
    const view = { x: -200, y: -100, s: 2, w: 800, h: 600 }
    for (let i = 0; i < 60; i++) sim.frame(ctx, view, 100 + i / 30, 1 / 30, true)
    calls.length = 0
    sim.frame(ctx, view, 102, 1 / 30, true)
    const splashes = calls.filter((c) => c.name === 'ellipse')
    expect(splashes.length).toBeGreaterThan(10)
    for (const { args: [x, y] } of splashes) {
      expect(x).toBeGreaterThan(-200); expect(x).toBeLessThan(1000)
      expect(y).toBeGreaterThan(-100); expect(y).toBeLessThan(700)
    }
    expect(calls.filter((c) => c.name === 'lineTo').length).toBeGreaterThan(100) // the streaks
  })

  it('a map opened in the snow already has snow on the ground; still maps draw it without moving it', () => {
    const { ctx, calls } = fakeContext()
    const view = { x: 0, y: 0, s: 1, w: 800, h: 600 }
    const warm = new MapWeatherSim([effect('weather', { kind: 'snow' })], true)
    warm.frame(ctx, view, 50, 0, false)
    const warmImages = calls.filter((c) => c.name === 'drawImage').length
    calls.length = 0
    const cold = new MapWeatherSim([effect('weather', { kind: 'snow' })])
    cold.frame(ctx, view, 50, 0, false)
    expect(warmImages).toBeGreaterThan(calls.filter((c) => c.name === 'drawImage').length * 1.5) // the settled flakes
    // still: the same flakes drawn the same way again
    calls.length = 0
    cold.frame(ctx, view, 50, 0, false)
    const first = JSON.stringify(calls)
    calls.length = 0
    cold.frame(ctx, view, 50, 0, false)
    expect(JSON.stringify(calls)).toBe(first)
  })

  it('draws weather and fog on the map; other effects stay screen effects', () => {
    expect([...MAP_WEATHER_KINDS].sort()).toEqual(['fog', 'weather'])
    expect(new MapWeatherSim([effect('vignette', { size: 50 })]).empty).toBe(true)
    const { ctx, calls } = fakeContext()
    new MapWeatherSim([effect('fog', { speed: 10 })]).frame(ctx, { x: 0, y: 0, s: 1, w: 800, h: 600 }, 10, 1 / 30, true)
    expect(calls.filter((c) => c.name === 'drawImage').length).toBeGreaterThan(4) // its banks
  })
})

describe('it lands on what is there (plan 87)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext().ctx as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  const view = { x: 0, y: 0, s: 1, w: 800, h: 600 }
  /** A surface of one kind everywhere (a thing 30 high), maybe hiding all ground; it records what was asked. */
  const everywhere = (on: LandingKind, hidden = false) => {
    const asked: boolean[] = []
    const surface: WeatherSurface = { at: (_x, _y, things = true) => { asked.push(things); return on === 'thing' && !things ? { on: 'ground', z: 0 } : { on, z: on === 'thing' ? 30 : 0 } }, hidden: () => hidden }
    return { surface, asked }
  }
  const rain = (options: ConstructorParameters<typeof MapWeatherSim>[1]) => {
    const sim = new MapWeatherSim([effect('weather', { kind: 'rain', wind: 20 })], options)
    const { ctx, calls } = fakeContext()
    for (let i = 0; i < 60; i++) sim.frame(ctx, view, 100 + i / 30, 1 / 30, true)
    calls.length = 0
    sim.frame(ctx, view, 102, 1 / 30, true)
    return calls
  }

  it('leaves its mark by what it lands on: sprinkles, ripples, steam, a splash; snow settles or melts; leaves float', () => {
    const kinds = (weather: string, on: LandingKind) => landingMarks(weather, on, 0.9).map((m) => m.kind)
    expect(kinds('rain', 'thing')).toEqual(['sprinkle', 'sprinkle'])
    expect(kinds('rain', 'water')).toEqual(['ripple'])
    expect(kinds('storm', 'lava')).toEqual(['steam'])
    expect(kinds('rain', 'ground')).toEqual(['splash'])
    expect(landingMarks('rain', 'ground', 0.1).map((m) => m.kind)).toEqual(['splash', 'droplet'])
    expect(kinds('hail', 'water')).toEqual(['ripple', 'droplet'])
    expect(kinds('snow', 'water')).toEqual(['ripple'])
    expect(landingMarks('snow', 'thing', 0.5)[0].life).toBeGreaterThan(landingMarks('snow', 'ground', 0.5)[0].life) // it lasts on top
    expect(kinds('ash', 'water')).toEqual(['float'])
    expect(kinds('leaves', 'water')).toEqual(['float', 'ripple'])
    expect(kinds('embers', 'water')).toEqual(['steam'])
    expect(kinds('embers', 'thing')).toEqual(['glow', 'spark', 'spark', 'spark'])
  })

  it('rain on things sprinkles off them (no rings); on water it ripples', () => {
    const things = rain({ surface: everywhere('thing').surface })
    expect(things.filter((c) => c.name === 'ellipse')).toHaveLength(0)
    expect(things.filter((c) => c.name === 'fillRect').length).toBeGreaterThan(20)
    const water = rain({ surface: everywhere('water').surface })
    expect(water.filter((c) => c.name === 'ellipse').length).toBeGreaterThan(10)
    expect(water.filter((c) => c.name === 'fillRect')).toHaveLength(0) // no droplets thrown up
  })

  it('seen from above, its marks are round; from the front, flattened', () => {
    const above = rain({ perspective: 'top' }).filter((c) => c.name === 'ellipse')
    expect(above.length).toBeGreaterThan(10)
    for (const { args: [, , rx, ry] } of above) expect(ry).toBeCloseTo(rx)
    const front = rain({}).filter((c) => c.name === 'ellipse')
    for (const { args: [, , rx, ry] } of front) expect(ry).toBeLessThan(rx * 0.5)
  })

  it('above a world map, ground marks behind standing things are hidden; at the map\'s height it lands under things', () => {
    expect(rain({ surface: everywhere('ground', true).surface }).filter((c) => c.name === 'ellipse')).toHaveLength(0)
    expect(rain({ surface: everywhere('ground', true).surface, perspective: 'top' }).filter((c) => c.name === 'ellipse').length).toBeGreaterThan(10)
    const { surface, asked } = everywhere('thing', true)
    const among = rain({ surface, among: true })
    expect(asked.every((things) => !things)).toBe(true)
    expect(among.filter((c) => c.name === 'ellipse').length).toBeGreaterThan(10) // splashes on the ground, not hidden
  })

  it('takes a new surface without starting again', () => {
    const sim = new MapWeatherSim([effect('weather', { kind: 'rain' })], { surface: everywhere('thing').surface })
    const { ctx, calls } = fakeContext()
    for (let i = 0; i < 30; i++) sim.frame(ctx, view, 100 + i / 30, 1 / 30, true)
    sim.surface = everywhere('water').surface
    for (let i = 0; i < 40; i++) sim.frame(ctx, view, 101 + i / 30, 1 / 30, true)
    calls.length = 0
    sim.frame(ctx, view, 103, 1 / 30, true)
    expect(calls.filter((c) => c.name === 'ellipse').length).toBeGreaterThan(10)
  })
})

