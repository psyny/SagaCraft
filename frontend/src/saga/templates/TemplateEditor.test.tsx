import { act, fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { AttributeDef, Region, TemplateElement } from '../../api/types'
import { RegionList } from './TemplateEditor'
import { CONDITIONS, insideBlocks, newElement, REGIONS, systemElements } from './modes'
import type { Ruleset } from '../../api/types'

const hp = { key: 'hp', name: 'HP', type: 'counter' } as AttributeDef
const level = { key: 'level', name: 'Level', type: 'number' } as AttributeDef
const attrOf = (key: string) => [hp, level].find((a) => a.key === key)
const labelOf = (key: string) => ({ '@name': 'Name', '@category': 'Category', '@conditions': 'Conditions' }[key] ?? attrOf(key)?.name ?? key)

const lists = (over: Partial<Record<Region, TemplateElement[]>>) =>
  ({ ...Object.fromEntries(REGIONS.face.map((r) => [r, []])), ...over }) as Record<Region, TemplateElement[]>

describe('Template editor: a region as a list', () => {
  it('adds, moves, restyles and removes elements', () => {
    const save = vi.fn()
    const current = lists({ bottom: [newElement('hp', hp), newElement('level', level)] })
    render(<RegionList region="bottom" lists={current} regions={REGIONS.face} labelOf={labelOf} attrOf={attrOf} available={['@category']} save={save} />)

    fireEvent.change(screen.getByLabelText('Add to Bottom'), { target: { value: '@category' } })
    expect(save).toHaveBeenLastCalledWith({ bottom: [current.bottom[0], current.bottom[1], newElement('@category')] })

    fireEvent.click(screen.getByRole('button', { name: 'Move Level up' }))
    expect(save.mock.lastCall![0].bottom.map((e: TemplateElement) => e.key)).toEqual(['level', 'hp'])

    fireEvent.click(screen.getByRole('button', { name: 'HP settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discrete' }))
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ key: 'hp', style: 'discrete' })

    fireEvent.change(screen.getByLabelText('HP region'), { target: { value: 'hover_left' } })
    expect(save).toHaveBeenLastCalledWith({ bottom: [current.bottom[1]], hover_left: [current.bottom[0]] })

    fireEvent.click(screen.getByRole('button', { name: 'Remove Level' }))
    expect(save).toHaveBeenLastCalledWith({ bottom: [current.bottom[0]] })
  })

  it("styles a bar's shape and value; a plain number has no value choice (plan 57)", () => {
    const save = vi.fn()
    const current = lists({ bottom: [newElement('hp', hp), newElement('level', level)] })
    render(<RegionList region="bottom" lists={current} regions={REGIONS.face} labelOf={labelOf} attrOf={attrOf} available={[]} save={save} />)
    fireEvent.click(screen.getByRole('button', { name: 'HP settings' }))
    for (const [name, bar] of [['Round', 'round'], ['Rounded', 'rounded'], ['Flat', 'flat']]) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ bar })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Percentage' }))
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ value_shown: 'percent' })
    fireEvent.click(screen.getByRole('button', { name: 'HP settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Level settings' }))
    expect(screen.queryByRole('button', { name: 'Percentage' })).toBeNull()
  })

  it("discrete icons: their look, number, spacing, logic and hiding when full; sliders save once they stop", () => {
    vi.useFakeTimers()
    const save = vi.fn()
    const icons: TemplateElement = { ...newElement('hp', hp), style: 'discrete' }
    render(<RegionList region="bottom" lists={lists({ bottom: [icons] })} regions={REGIONS.face} labelOf={labelOf} attrOf={attrOf} available={[]} save={save} />)
    fireEvent.click(screen.getByRole('button', { name: 'HP settings' }))
    expect(screen.queryByRole('button', { name: 'Percentage' })).toBeNull()
    fireEvent.change(screen.getByLabelText('HP icons'), { target: { value: 'bars' } })
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ icon: 'bars' })
    expect(screen.getByText(/each breakpoint between the icons moves a little/)).toBeInTheDocument() // Full variant, the default
    fireEvent.change(screen.getByLabelText('HP icon logic'), { target: { value: 'soft_variant' } })
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ logic: 'soft_variant' })
    fireEvent.click(screen.getByLabelText('Hide when full'))
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ hide_full: true })
    const saved = save.mock.calls.length
    fireEvent.change(screen.getByLabelText('Number of icons'), { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText('Number of icons'), { target: { value: '7' } })
    expect(save.mock.calls.length).toBe(saved)
    act(() => { vi.advanceTimersByTime(350) })
    expect(save.mock.calls.length).toBe(saved + 1)
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ icons: 7 })
    fireEvent.change(screen.getByLabelText('Icon spacing'), { target: { value: '0' } })
    act(() => { vi.advanceTimersByTime(350) })
    expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ icon_gap: 0 })
    expect(screen.getByText('0 px')).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('the sheet’s page body: a block comes with its end, takes a name and a kind; a value takes a name of its own (plan 118)', () => {
    const save = vi.fn()
    const sheetLists = (body: TemplateElement[]) => ({ header: [], body }) as unknown as Record<Region, TemplateElement[]>
    const first = render(<RegionList mode="informative" region="body" lists={sheetLists([newElement('hp', hp)])} regions={REGIONS.informative} labelOf={labelOf}
      attrOf={attrOf} available={['level']} save={save} />)
    fireEvent.change(screen.getByLabelText('Add to Page body'), { target: { value: '@block' } })
    expect(save.mock.lastCall![0].body.slice(1)).toEqual([
      expect.objectContaining({ key: '@block:1', style: 'block', block: 'stat', text: '' }), expect.objectContaining({ key: '@end:1', style: 'end' })])
    first.unmount()

    const body = [newElement('@block:1'), newElement('hp', hp), newElement('@end:1'), newElement('level', level)]
    expect(insideBlocks(body)).toEqual([false, true, false, false])
    const { container } = render(<RegionList mode="informative" region="body" lists={sheetLists(body)} regions={REGIONS.informative} labelOf={labelOf}
      attrOf={attrOf} available={[]} save={save} />)
    expect(container.querySelectorAll('.element-row.in-block')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Block kind'), { target: { value: 'table' } })
    expect(save.mock.lastCall![0].body[0]).toMatchObject({ key: '@block:1', block: 'table' })
    const name = screen.getByLabelText('Block name')
    fireEvent.change(name, { target: { value: 'Vitals' } })
    fireEvent.blur(name)
    expect(save.mock.lastCall![0].body[0]).toMatchObject({ text: 'Vitals' })
    fireEvent.click(screen.getByRole('button', { name: 'HP settings' }))
    const own = screen.getByLabelText('HP: its name on the sheet')
    fireEvent.change(own, { target: { value: 'Life' } })
    fireEvent.blur(own)
    expect(save.mock.lastCall![0].body[1]).toMatchObject({ key: 'hp', label: 'Life' })
  })

  it('a one-element region takes nothing more once full', () => {
    render(<RegionList region="top" lists={lists({ top: [newElement('@name')] })} regions={REGIONS.face} labelOf={labelOf} attrOf={attrOf}
      available={['@category']} save={() => undefined} />)
    expect(screen.queryByLabelText('Add to Top')).toBeNull()
    expect(screen.getByText('1/1')).toBeInTheDocument()
  })
  it("places a character's conditions like any value: icons, names or a list (plan 76)", () => {
    const ruleset = { archetypes: [], archetype_categories: [] } as unknown as Ruleset
    expect(systemElements(ruleset).map(([key]) => key)).toContain(CONDITIONS)
    expect(systemElements(ruleset, 'item').map(([key]) => key)).not.toContain(CONDITIONS)
    const save = vi.fn()
    render(<RegionList region="bottom" lists={lists({ bottom: [newElement('hp', hp)] })} regions={REGIONS.face} labelOf={labelOf}
      attrOf={attrOf} available={[CONDITIONS]} save={save} />)
    fireEvent.change(screen.getByLabelText('Add to Bottom'), { target: { value: CONDITIONS } })
    expect(save.mock.lastCall![0].bottom[1]).toMatchObject({ key: CONDITIONS, style: 'icons' })
  })

  it("a conditions element's own options: its three styles, no colour or name", () => {
    const save = vi.fn()
    render(<RegionList region="bottom" lists={lists({ bottom: [newElement(CONDITIONS)] })} regions={REGIONS.face} labelOf={labelOf}
      attrOf={attrOf} available={[]} save={save} />)
    fireEvent.click(screen.getByRole('button', { name: 'Conditions settings' }))
    for (const [name, style] of [['Names', 'names'], ['List', 'list'], ['Icons', 'icons']]) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(save.mock.lastCall![0].bottom[0]).toMatchObject({ style })
    }
    expect(screen.queryByText('Color')).toBeNull()
    expect(screen.queryByLabelText(/Show the name/)).toBeNull()
  })
})
