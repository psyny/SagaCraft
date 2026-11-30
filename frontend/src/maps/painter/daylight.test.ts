import { daylight, hourName } from './daylight'

describe('local ambient light', () => {
  it('leaves much less ambient light at night and moves the daylight direction', () => {
    expect(daylight(22, true).tint.every((v, i) => v < daylight(22).tint[i] * .3)).toBe(true)
    const morning = daylight(8, true).direction!
    const evening = daylight(17, true).direction!
    expect(morning[0]).toBeGreaterThan(0)
    expect(evening[0]).toBeLessThan(0)
    expect(Math.hypot(...morning)).toBeCloseTo(1)
  })

  it('eases local emitters off from 10 to 11 and back on from 13 to 14', () => {
    const emission = (hour: number) => daylight(hour, true).emission
    expect([0, 9, 10, 10.5, 11, 12, 13, 13.5, 14, 22].map(emission)).toEqual([1, 1, 1, .5, 0, 0, 0, .5, 1, 1])
    expect(emission(10.25)).toBeGreaterThan(.75)
    expect(emission(13.25)).toBeLessThan(.25)
    expect(daylight(12).emission).toBeUndefined()
  })
})

describe("the hour's light (plan 48)", () => {
  it('is as painted by day, golden at dusk, dark blue but readable at night (the lights on)', () => {
    expect(daylight(12)).toEqual({ tint: [1, 1, 1], night: 0 })
    const dusk = daylight(18)
    expect(dusk.tint[0]).toBeGreaterThan(dusk.tint[2]) // warm
    const night = daylight(23)
    expect(night.night).toBe(1)
    expect(night.tint[2]).toBeGreaterThan(night.tint[0]) // cool
    expect(Math.min(...night.tint)).toBeGreaterThan(0.3) // dimmed, never black
    expect(daylight(24)).toEqual(daylight(0))
    expect(hourName(18.5)).toBe('Dusk, 18:30')
    expect(hourName(2)).toBe('Night, 2:00')
  })
})
