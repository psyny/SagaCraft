import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { DisplayValue, Sheet } from '../../api/types'
import { SheetView } from './CharacterSheet'
import { PrintPages } from './SheetPages'
import { DEFAULT_LOOK, pageLabels, paginate, unitsOf } from './sheetFlow'

const sheet: Sheet = {
  resource_id: 4,
  name: 'Hooded figure',
  type: 'npc',
  type_name: 'NPC',
  category_name: 'Major NPC',
  picture: null,
  template: { id: 2, name: 'NPC' },
  informative: [
    { key: 'hp', label: 'HP', type: 'counter', style: 'bar', region: 'header', current: 12, max: 31 },
    { key: 'inventory', label: 'Inventory', type: 'list', style: 'text', region: 'body', value: ['Rope', 'Torch'] },
  ],
}
const note = (i: number): DisplayValue => ({ key: `n${i}`, label: `Note ${i}`, type: 'text', style: 'text', region: 'body', value: `Text ${i}` })
const title = (n: number, text: string): DisplayValue => ({ key: `@title:${n}`, label: 'Title', type: 'system', style: 'title', region: 'body', value: text })
const pageBreak = (n: number): DisplayValue => ({ key: `@break:${n}`, label: 'Page break', type: 'system', style: 'break', region: 'body' })
const spells: DisplayValue = {
  key: '@archetypes:spell', label: 'Spells', type: 'system', style: 'list', region: 'body', show_label: false,
  value: { entries: [
    { id: 'fire_bolt', name: 'Fire Bolt', group: 'Spells', note: 'Cantrip', activation: 'Action', text: 'You hurl a mote of fire: **1d10** fire damage.' },
    { id: 'shield', name: 'Shield', group: 'Spells', note: 'Level 1', activation: 'Reaction', text: 'An invisible barrier: +5 AC until your next turn.' },
  ] },
}
const page = (container: HTMLElement) => container.querySelector('.sheet-rest:not(.measure)')!.textContent

describe('Character sheet', () => {
  it('the header by the face, the page body below', () => {
    const { container } = render(<SheetView sheet={sheet} />)
    expect(screen.getByRole('heading', { name: 'Hooded figure' })).toBeInTheDocument()
    expect(container.querySelector('.sheet-highlights .bar')).not.toBeNull()
    expect(page(container)).toContain('Rope')
    expect(page(container)).toContain('Torch')
    expect(container.querySelector('.page-controls')).toBeNull() // fits on one page
  })

  it('shows ??? for a hidden name', () => {
    render(<SheetView sheet={{ ...sheet, name: null }} />)
    expect(screen.getByRole('heading', { name: '???' })).toBeInTheDocument()
  })

  it('follows its look: the header without a picture, its values per row, the body in columns', () => {
    const { container } = render(<SheetView sheet={{ ...sheet, look: { ...DEFAULT_LOOK, header_picture: 'none', header_columns: 4, columns: 3, values: 'boxes' } }} />)
    expect(container.querySelector('.sheet-face')).toBeNull()
    expect((container.querySelector('.sheet-highlights') as HTMLElement).style.gridTemplateColumns).toContain('repeat(4')
    const rest = container.querySelector('.sheet-rest:not(.measure)') as HTMLElement
    expect(rest.style.gridTemplateColumns).toContain('repeat(3')
    expect(rest.className).toContain('values-boxes')
  })

  it('a long body gets pages', () => {
    // Each element 120px tall, 130px apart: 3 fit a page (440px)
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120)
    const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 130
    })
    const { container } = render(<SheetView sheet={{ ...sheet, informative: Array.from({ length: 6 }, (_, i) => note(i)) }} />)
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
    expect(page(container)).toContain('Note 2')
    expect(page(container)).not.toContain('Note 3')
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText('2 / 2')).toBeInTheDocument()
    expect(page(container)).toContain('Note 3')
    height.mockRestore()
    top.mockRestore()
  })

  it('a page break starts a page, and each page is named after its title; the header stays', () => {
    const body = [title(1, 'Numbers'), note(0), pageBreak(2), title(3, 'Spells'), spells]
    const { container } = render(<SheetView sheet={{ ...sheet, informative: [sheet.informative[0], ...body] }} />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Numbers', 'Spells'])
    expect(page(container)).toContain('Note 0')
    expect(page(container)).not.toContain('Fire Bolt')
    fireEvent.click(screen.getByRole('tab', { name: 'Spells' }))
    expect(page(container)).toContain('Fire Bolt')
    expect(page(container)).not.toContain('Note 0')
    expect(container.querySelector('.sheet-highlights .bar')).not.toBeNull() // the header is still there
  })

  it('a list shows each entry with how it is used; a short one opens whole on a click', () => {
    const { container } = render(<SheetView sheet={{ ...sheet, informative: [spells] }} />)
    const entries = [...container.querySelectorAll('.sheet-rest:not(.measure) .sheet-entry')]
    expect(entries.map((e) => e.querySelector('.entry-name')!.textContent)).toEqual(['Fire Bolt', 'Shield'])
    expect(entries[1].textContent).toContain('Reaction')
    expect(entries[0].querySelector('.entry-text.clamp')).not.toBeNull() // a summary
    fireEvent.click(entries[0])
    expect(screen.getByRole('heading', { name: 'Fire Bolt' })).toBeInTheDocument()
  })

  it('a list as names only, or with all its text', () => {
    const names = render(<SheetView sheet={{ ...sheet, look: { ...DEFAULT_LOOK, list_detail: 'names', list_layout: 'table' }, informative: [spells] }} />)
    expect(names.container.querySelector('.sheet-rest:not(.measure) .entry-text')).toBeNull()
    expect(names.container.querySelector('.sheet-rest:not(.measure) .sheet-entry.layout-table.wide')).not.toBeNull()
    names.unmount()
    const full = render(<SheetView sheet={{ ...sheet, look: { ...DEFAULT_LOOK, list_detail: 'full' }, informative: [spells] }} />)
    expect(full.container.querySelector('.sheet-rest:not(.measure) .entry-text.clamp')).toBeNull()
    expect(full.container.querySelector('.sheet-rest:not(.measure) .sheet-entry.more')).toBeNull() // nothing more to open
    expect(full.container.querySelector('.sheet-rest:not(.measure) .sheet-entry.layout-cards.wide')).not.toBeNull() // all its text: the page's width
  })
})

describe('Blocks (plan 118)', () => {
  const number = (key: string, label: string, value: number): DisplayValue => ({ key, label, type: 'number', style: 'number', region: 'body', value })
  const start = (n: number, kind: 'stat' | 'table' | 'box', name = ''): DisplayValue =>
    ({ key: `@block:${n}`, label: 'Block start', type: 'system', style: 'block', region: 'body', value: name, block: kind })
  const end = (n: number): DisplayValue => ({ key: `@block:${n}/end`, label: 'Block end', type: 'system', style: 'end', region: 'body' })
  const strength = [start(1, 'stat', 'Strength'), number('strength_mod', 'Strength modifier', 3), number('strength', 'Score', 17), number('save.strength', 'Save', 5), end(1)]
  const dexterity = [start(2, 'stat', 'Dexterity'), number('dexterity_mod', 'Dexterity modifier', 2), number('dexterity', 'Score', 15), end(2)]
  const skills = [start(3, 'table'), number('stealth', 'Stealth (Dex)', 5), number('arcana', 'Arcana (Int)', -1), end(3)]

  it('stat blocks that follow each other are one row; a table and a box are units of their own', () => {
    const units = unitsOf([...strength, ...dexterity, title(9, 'Skills'), ...skills, start(4, 'box', 'Pack'), number('carried', 'Carried', 12), end(4)], DEFAULT_LOOK)
    expect(units.map((u) => u.kind)).toEqual(['stats', 'title', 'table', 'box'])
    const stats = units[0] as Extract<typeof units[number], { kind: 'stats' }>
    expect(stats.blocks.map((b) => [b.name, b.items.map((i) => i.key)])).toEqual([
      ['Strength', ['strength_mod', 'strength', 'save.strength']], ['Dexterity', ['dexterity_mod', 'dexterity']]])
    expect(units.every((u) => u.wide)).toBe(true)
    // Something between two stat blocks: two rows
    expect(unitsOf([...strength, note(1), ...dexterity], DEFAULT_LOOK).map((u) => u.kind)).toEqual(['stats', 'value', 'stats'])
    // A small sheet (a Stage card): stat blocks three to a row, a table in pieces of four values, one column each
    const many = [1, 2, 3, 4].flatMap((n) => [start(n, 'stat', `S${n}`), number(`s${n}`, 'x', n), end(n)])
    const long = [start(7, 'table', 'Skills'), ...[1, 2, 3, 4, 5].map((n) => number(`k${n}`, `Skill ${n}`, n)), end(7)]
    const small = unitsOf([...many, ...long], DEFAULT_LOOK, 'summary', true)
    expect(small.map((u) => (u.kind === 'stats' ? u.blocks.length : u.kind === 'table' ? [u.name, u.items.length, u.columns] : u.kind))).toEqual(
      [3, 1, ['Skills', 4, 1], ['', 1, 1]])
    // A block with no name takes its first value's
    expect((unitsOf([start(5, 'stat'), number('wisdom_mod', 'Wisdom modifier', 1), end(5)], DEFAULT_LOOK)[0] as typeof stats).blocks[0].name).toBe('Wisdom modifier')
  })

  it('a stat block: its name, the first value big without its own name, the others small with theirs', () => {
    const { container } = render(<SheetView sheet={{ ...sheet, informative: [sheet.informative[0], ...strength, ...skills] }} />)
    const block = container.querySelector('.sheet-rest:not(.measure) .sheet-block.stat')!
    expect(block.querySelector('.block-name')!.textContent).toBe('Strength')
    expect(block.querySelector('.sheet-value.main .sheet-label')).toBeNull()
    expect(block.querySelector('.sheet-value.main')!.textContent).toBe('3')
    expect([...block.querySelectorAll('.sheet-value.cell')].map((c) => c.textContent)).toEqual(['Score17', 'Save5'])
    const table = container.querySelector('.sheet-rest:not(.measure) .sheet-block.table')!
    expect([...table.querySelectorAll('.sheet-value.cell .sheet-label')].map((c) => c.textContent)).toEqual(['Stealth (Dex)', 'Arcana (Int)'])
  })

  it('a block is on paper as on screen', () => {
    const { container } = render(<PrintPages sheet={{ ...sheet, informative: [sheet.informative[0], ...strength] }} />)
    expect(container.querySelector('section.paper .sheet-block.stat .sheet-value.main')!.textContent).toBe('3')
  })
})

describe('The sheet on paper', () => {
  it('the header on the first page, a line with the name, the title and the number on the others; lists in full', () => {
    const body = [title(1, 'Numbers'), note(0), pageBreak(2), title(3, 'Spells'), spells]
    const { container } = render(<PrintPages sheet={{ ...sheet, informative: [sheet.informative[0], ...body] }} />)
    const papers = [...container.querySelectorAll('section.paper')]
    expect(papers).toHaveLength(2)
    expect(papers[0].querySelector('.sheet-name')!.textContent).toBe('Hooded figure')
    expect(papers[1].querySelector('.sheet-top')).toBeNull()
    expect(papers[1].querySelector('.paper-running')!.textContent).toBe('Hooded figureSpells2 / 2')
    expect(papers[1].querySelector('.entry-text.clamp')).toBeNull() // on paper: all its text
    expect(container.querySelector('.papers.ink')).not.toBeNull()
    expect((papers[0] as HTMLElement).style.width).toBe('794px') // A4
  })

  it('a counter prints its maximum, with room to write the current value', () => {
    const { container } = render(<PrintPages sheet={sheet} />)
    const hp = container.querySelector('section.paper .sheet-value.type-counter')!
    expect(hp.querySelector('.paper-blank')).not.toBeNull()
    expect(hp.querySelector('.sheet-body')!.textContent).toBe(' / 31')
    const screen = render(<SheetView sheet={sheet} />)
    expect(screen.container.querySelector('.paper-blank')).toBeNull() // on screen: the bar, with what it has now
  })

  it('takes the paper asked for, and prints as on screen without the ink saver', () => {
    const { container } = render(<PrintPages sheet={sheet} paper="letter" ink={false} />)
    expect((container.querySelector('section.paper') as HTMLElement).style.width).toBe('816px')
    expect(container.querySelector('.papers.ink')).toBeNull()
  })
})

describe('The page flow', () => {
  const units = unitsOf([title(1, 'A'), note(0), note(1), title(2, 'B'), note(2), pageBreak(3), note(3)], DEFAULT_LOOK)
  const rows = (heights: number[]) => {
    let at = 0
    return heights.map((h) => ({ top: at, bottom: (at += h) }))
  }

  it('cuts at page breaks and where a page is full; a title goes with what it names', () => {
    // 40px titles, 100px notes, pages of 250: A n0 n1 | B n2 | n3 (B would end the first page: it moves on)
    const pages = paginate(units, rows([40, 100, 100, 40, 100, 0, 100]), () => 290)
    expect(pages).toEqual([[0, 1, 2], [3, 4], [6]])
    expect(pageLabels(units, pages)).toEqual(['A', 'B', 'B (2)'])
  })

  it('keeps units side by side together', () => {
    const numbers = unitsOf([0, 1, 2, 3].map((i) => ({ ...note(i), type: 'number', style: 'number' as const, value: i })), DEFAULT_LOOK)
    const boxes = [{ top: 0, bottom: 100 }, { top: 0, bottom: 100 }, { top: 110, bottom: 210 }, { top: 110, bottom: 210 }]
    expect(paginate(numbers, boxes, () => 150)).toEqual([[0, 1], [2, 3]])
  })

  it('a first page shorter than the others (paper: it carries the header)', () => {
    const notes = unitsOf([0, 1, 2, 3, 4].map(note), DEFAULT_LOOK)
    expect(paginate(notes, rows([100, 100, 100, 100, 100]), (p) => (p === 0 ? 150 : 350))).toEqual([[0], [1, 2, 3], [4]])
  })

  it('a list becomes its name and one unit per entry', () => {
    expect(unitsOf([{ ...spells, show_label: true }], DEFAULT_LOOK).map((u) => u.kind)).toEqual(['label', 'entry', 'entry'])
    expect(unitsOf([spells], { ...DEFAULT_LOOK, list_layout: 'rows' }).every((u) => u.wide)).toBe(true)
  })
})
