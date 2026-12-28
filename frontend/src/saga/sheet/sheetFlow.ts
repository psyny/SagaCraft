/**
 * A sheet's page body as a flow of units, and its pages (pure). The body's elements become units: a value, a title, a
 * page break, and for a list of archetypes one unit per entry, so a long list runs from page to page. Pages are cut at
 * page breaks, and where the units measured no longer fit a page's height.
 */
import type { DisplayValue, SheetEntry, SheetLook } from '../../api/types'

export type Unit =
  | { id: string; kind: 'value'; item: DisplayValue; wide: boolean }
  | { id: string; kind: 'title'; text: string; wide: true }
  | { id: string; kind: 'label'; text: string; wide: true }
  | { id: string; kind: 'entry'; entry: SheetEntry; wide: boolean }
  | { id: string; kind: 'break'; wide: true }

/** The sheet's look when the server sent none (a sheet from before it had one). */
export const DEFAULT_LOOK: SheetLook = {
  columns: 2, density: 'normal', values: 'stacked', page_size: 'm', header_picture: 'face', header_columns: 2,
  title_size: 'm', title_line: true, title_color: null, list_layout: 'cards', list_detail: 'summary', print_detail: 'full',
  paper: 'a4', margin: 'normal', ink_saver: true,
}

/** How tall a page is on screen, in px. */
export const PAGE_HEIGHTS: Record<SheetLook['page_size'], number> = { s: 300, m: 440, l: 600 }

/** A list's entries, when a value is one ({entries}). */
export function entriesOf(item: DisplayValue): SheetEntry[] | null {
  const value = item.value as { entries?: SheetEntry[] } | null | undefined
  return item.style === 'list' && value && typeof value === 'object' && Array.isArray(value.entries) ? value.entries : null
}

const WIDE_TYPES = ['text', 'rich_text', 'list']

/** The body's elements as units, in order. `detail`: what a list's entries show here (the screen's, or the paper's):
 * an entry with all its text takes the page's width, whatever the lists' layout. */
export function unitsOf(items: DisplayValue[], look: SheetLook, detail: SheetLook['list_detail'] = look.list_detail): Unit[] {
  const out: Unit[] = []
  for (const item of items) {
    if (item.style === 'break') out.push({ id: item.key, kind: 'break', wide: true })
    else if (item.style === 'title') out.push({ id: item.key, kind: 'title', text: String(item.value || item.label), wide: true })
    else {
      const entries = entriesOf(item)
      if (entries) {
        if (item.show_label !== false) out.push({ id: `${item.key}/label`, kind: 'label', text: item.label, wide: true })
        for (const entry of entries) out.push({ id: `${item.key}/${entry.id}`, kind: 'entry', entry, wide: look.list_layout !== 'cards' || detail === 'full' })
      } else out.push({ id: item.key, kind: 'value', item, wide: WIDE_TYPES.includes(item.type) || item.key === '@conditions' })
    }
  }
  return out
}

/** Where a unit was measured: its top and bottom in the flow, in px. */
export interface Box { top: number; bottom: number }

/**
 * The pages, as lists of unit indexes: a new page at each page break, and where a row of units would pass the page's
 * height (`limit`, per page: the first one on paper is shorter, it carries the header). Units side by side (the same
 * top) stay together, and a title never ends a page: it goes with what it names.
 */
export function paginate(units: Unit[], boxes: Box[], limit: (page: number) => number): number[][] {
  const pages: number[][] = []
  let current: number[] = []
  let start = 0
  const close = () => {
    if (current.length) pages.push(current)
    current = []
  }
  let i = 0
  while (i < units.length) {
    if (units[i].kind === 'break') {
      close()
      i += 1
      continue
    }
    // The row: the units from here with the same top
    const row = [i]
    const top = boxes[i]?.top ?? 0
    let bottom = boxes[i]?.bottom ?? 0
    while (!units[i].wide && i + row.length < units.length && !units[i + row.length].wide && (boxes[i + row.length]?.top ?? 0) === top
      && (boxes[i + row.length]?.bottom ?? 0) > 0) {
      bottom = Math.max(bottom, boxes[i + row.length].bottom)
      row.push(i + row.length)
    }
    if (current.length && bottom - start > limit(pages.length)) {
      // Titles (and a list's name) at the page's end go to the next page, with what they name
      const carried: number[] = []
      while (current.length > 1 && ['title', 'label'].includes(units[current[current.length - 1]].kind)) carried.unshift(current.pop()!)
      close()
      current = carried
      if (carried.length) start = boxes[carried[0]]?.top ?? top
    }
    if (!current.length) start = top
    current.push(...row)
    i += row.length
  }
  close()
  return pages.length ? pages : [[]]
}

/** Each page's name: its first title; a page without one continues the one before ("Spells (2)"), or is "Page n". */
export function pageLabels(units: Unit[], pages: number[][]): string[] {
  const labels: string[] = []
  let last = ''
  let run = 1
  pages.forEach((page, i) => {
    const title = page.map((index) => units[index]).find((u) => u?.kind === 'title') as Extract<Unit, { kind: 'title' }> | undefined
    if (title?.text) {
      last = title.text
      run = 1
      labels.push(title.text)
    } else if (last) {
      run += 1
      labels.push(`${last} (${run})`)
    } else labels.push(`Page ${i + 1}`)
  })
  return labels
}

/** Paper sizes in px (CSS: 96 px to the inch), and their margins. */
const MM = 96 / 25.4
export const PAPERS: Record<SheetLook['paper'], { name: string; css: string; w: number; h: number }> = {
  a4: { name: 'A4', css: 'A4', w: Math.round(210 * MM), h: Math.floor(297 * MM) - 1 },
  letter: { name: 'Letter', css: 'letter', w: Math.round(215.9 * MM), h: Math.floor(279.4 * MM) - 1 },
}
export const MARGINS: Record<SheetLook['margin'], number> = { narrow: Math.round(8 * MM), normal: Math.round(14 * MM), wide: Math.round(20 * MM) }
