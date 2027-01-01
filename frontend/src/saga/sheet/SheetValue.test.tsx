import { render } from '@testing-library/react'
import type { DisplayValue } from '../../api/types'
import { percentOf } from '../../stage/sets/actorsScene/AttributeDisplays'
import { MarkSlots, ValueBody } from './SheetValue'

const hp = (over: Partial<DisplayValue>): DisplayValue => ({ key: 'hp', label: 'HP', type: 'counter', style: 'bar', region: 'bottom', ...over })
const draw = (value: DisplayValue) => render(<ValueBody value={value} />).container

describe('Value styles (plan 57)', () => {
  it('a bar writes its numbers, a percentage or nothing, and fills from the min', () => {
    expect(draw(hp({ current: 23, max: 31 })).querySelector('.bar-text')?.textContent).toBe('23 / 31')
    expect(draw(hp({ current: 23, max: 31, percent: 74, value_shown: 'percent' })).querySelector('.bar-text')?.textContent).toBe('74%')
    expect(draw(hp({ current: 23, max: 31, value_shown: 'none' })).querySelector('.bar-text')).toBeNull()
    // Players who get only the percentage: the bar fills from it
    const players = draw(hp({ percent: 40, value_shown: 'percent' }))
    expect(players.querySelector('.bar-text')?.textContent).toBe('40%')
    expect((players.querySelector('.bar-fill') as HTMLElement).style.width).toBe('40%')
    expect(draw(hp({ percent: 40, value_shown: 'none' })).querySelector('.bar-fill')).not.toBeNull()
    expect((draw(hp({ current: 10, max: 30, min: -10 })).querySelector('.bar-fill') as HTMLElement).style.width).toBe('50%')
  })

  it('a bar takes its shape', () => {
    for (const shape of ['round', 'rounded', 'flat'] as const) {
      expect(draw(hp({ current: 1, max: 2, bar: shape })).querySelector('.bar')?.classList.contains(`bar-${shape}`)).toBe(true)
    }
  })

  it("a counter's number: current / max, a percentage or nothing", () => {
    expect(draw(hp({ style: 'number', current: 23, max: 31 })).textContent).toBe('23 / 31')
    expect(draw(hp({ style: 'number', percent: 74, value_shown: 'percent' })).textContent).toBe('74%')
    expect(draw(hp({ style: 'number', current: 23, max: 31, value_shown: 'none' })).textContent).toBe('')
  })

  it('discrete: its number of icons, their spacing and shape', () => {
    const icons = draw(hp({ style: 'discrete', level: 7, levels: 10, icon: 'stars', icon_gap: 0 }))
    expect(icons.querySelectorAll('.ball')).toHaveLength(10)
    expect(icons.querySelectorAll('.ball.filled')).toHaveLength(7)
    expect((icons.querySelector('.balls') as HTMLElement).style.columnGap).toMatch(/^0(px)?$/)
    const bars = draw(hp({ style: 'discrete', level: 1, levels: 3, icon: 'bars', icon_gap: 12 }))
    expect(bars.querySelector('.icons-bars .ball')?.getAttribute('viewBox')).toBe('0 0 8 16') // half as wide as tall
    expect((bars.querySelector('.balls') as HTMLElement).style.columnGap).toBe('12px')
  })

  it('percentages read as the server makes them', () => {
    expect([percentOf(31, 31), percentOf(0, 31), percentOf(23, 31), percentOf(1, 300), percentOf(299, 300), percentOf(0, 30, -10)]).toEqual([100, 0, 74, 1, 99, 25])
  })
})

describe("A value's icon (plan 149)", () => {
  const mark = { shape: 'heart', color: '#d9534f', style: 'flat', side: 'left' } as const
  const kinds = (box: Element | null) => Array.from(box?.children ?? []).map((c) => (c.classList.contains('blank') ? 'blank' : c.classList.contains('value-mark') ? 'icon' : 'value'))

  it('a bar takes the room its icon leaves; bars drawn together keep the same sides free', () => {
    const bar = draw(hp({ current: 23, max: 31, mark })).querySelector('.value-marked.style-bar')
    expect(kinds(bar)).toEqual(['icon', 'value'])
    expect(bar?.classList.contains('slot-left')).toBe(true)
    expect(bar?.classList.contains('slot-right')).toBe(false)
    const values = [hp({ current: 23, max: 31, mark }), hp({ key: 'b', current: 1, max: 2 }), hp({ key: 'c', current: 1, max: 2, mark: { ...mark, side: 'right' } }), hp({ key: 'd', style: 'number', current: 1, max: 2 })]
    const stack = render(<MarkSlots values={values}>{values.map((v) => <div key={v.key} className="row"><ValueBody value={v} /></div>)}</MarkSlots>).container
    const rows = Array.from(stack.querySelectorAll('.row')).map((row) => kinds(row.querySelector('.value-marked')))
    expect(rows).toEqual([['icon', 'value', 'blank'], ['blank', 'value', 'blank'], ['blank', 'value', 'icon'], []])
  })

  it('sits on its side of a number, the same room kept empty on the other side', () => {
    const bar = draw(hp({ current: 23, max: 31, mark }))
    expect(bar?.querySelector('svg.value-mark')?.getAttribute('aria-label')).toBe('Heart')
    expect(bar?.querySelector('svg.value-mark path')?.getAttribute('fill')).toBe('#d9534f')
    const number = draw(hp({ style: 'number', current: 23, max: 31, mark: { ...mark, side: 'right' } })).querySelector('.value-marked.style-number')
    expect(kinds(number)).toEqual(['blank', 'value', 'icon'])
  })

  it('a gradient one is filled from its colour, lighter to darker; no colour: the theme’s', () => {
    const gradient = draw(hp({ current: 1, max: 2, mark: { ...mark, style: 'gradient' } }))
    expect(gradient.querySelectorAll('linearGradient stop')).toHaveLength(3)
    expect(gradient.querySelector('svg.value-mark > path')?.getAttribute('fill')).toMatch(/^url\(#/)
    expect(draw(hp({ current: 1, max: 2, mark: { ...mark, color: null } })).querySelector('svg.value-mark path')?.getAttribute('fill')).toBe('var(--text)')
  })

  it('goes on the row of discrete icons, twice their gap away', () => {
    const row = draw(hp({ style: 'discrete', level: 2, levels: 4, icon_gap: 6, mark })).querySelector('.balls')
    const ends = row?.querySelectorAll('.balls-end')
    expect(ends).toHaveLength(2)
    expect(row?.firstElementChild).toBe(ends?.[0])
    expect((ends?.[0] as HTMLElement).style.marginRight).toBe('6px')
    expect(ends?.[0].querySelector('svg.value-mark')).not.toBeNull()
    expect(ends?.[1].querySelector('.value-mark.blank')).not.toBeNull()
    expect(row?.querySelectorAll('.ball')).toHaveLength(4)
  })

  it('no value, no icon; a shape the library lacks draws nothing', () => {
    expect(draw(hp({ style: 'number', current: 1, max: 2, value_shown: 'none', mark })).querySelector('.value-mark')).toBeNull()
    expect(draw(hp({ current: 1, max: 2, mark: { ...mark, shape: 'nope' } })).querySelector('.value-mark')).toBeNull()
  })
})
