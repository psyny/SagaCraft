/**
 * Documents' Markdown (plan 88), pure: a text page's source (an old page's title becomes its first heading), its
 * headings (the viewer's index), its citations (`@[Name](id)`: the viewer's Citations, the server's relationships) and
 * plain text for labels and snippets.
 */
import type { DocumentPage } from '../../api/types'

/** A citation in Markdown: @[the name as written](the resource's id). */
export const CITATION = /@\[([^\]\n]{1,200})\]\((\d{1,10})\)/g

/** How a citation is written (its name can't hold brackets or line breaks). */
export const citation = (name: string, id: number) => `@[${name.replace(/[[\]\n]/g, ' ').trim() || '?'}](${id})`

/** A text page's Markdown: pages from before plan 88 had a title field, now its first heading. */
export function pageMarkdown(page: DocumentPage): string {
  const text = page.text ?? ''
  return page.title?.trim() ? `# ${page.title.trim()}\n\n${text}` : text
}

/** Markdown as plain text (labels, snippets): citations as their names, marks and link targets left out. */
export function plain(markdown: string): string {
  return markdown
    .replace(CITATION, (_, name: string) => name)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface Heading { page: number; pageId: string; level: number; text: string; /** Its order among its page's headings. */ n: number }

/** The headings of the text pages (the viewer's index): # to ###, not inside code blocks. */
export function headings(pages: DocumentPage[]): Heading[] {
  const out: Heading[] = []
  pages.forEach((page, index) => {
    if (page.kind !== 'text') return
    let fenced = false
    let n = 0
    for (const line of pageMarkdown(page).split('\n')) {
      if (/^\s{0,3}(```|~~~)/.test(line)) fenced = !fenced
      if (fenced) continue
      const match = /^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
      if (!match) continue
      out.push({ page: index, pageId: page.id, level: match[1].length, text: plain(match[2]) || '…', n })
      n += 1
    }
  })
  return out
}

export interface CitationPlace { page: number; pageId: string; /** Its order among the page's citations of it. */ n: number; snippet: string }
export interface Cited { id: number; name: string; places: CitationPlace[] }

/** The resources a document cites, in order of first citation, each with every place it's cited (page, a snippet). */
export function citations(pages: DocumentPage[]): Cited[] {
  const found = new Map<number, Cited>()
  pages.forEach((page, index) => {
    if (page.kind !== 'text') return
    const counts = new Map<number, number>()
    for (const line of pageMarkdown(page).split('\n')) {
      for (const match of line.matchAll(CITATION)) {
        const id = Number(match[2])
        const n = counts.get(id) ?? 0
        counts.set(id, n + 1)
        const entry = found.get(id) ?? { id, name: match[1], places: [] }
        entry.places.push({ page: index, pageId: page.id, n, snippet: snippet(line, match.index ?? 0) })
        found.set(id, entry)
      }
    }
  })
  return [...found.values()]
}

/** A citation's line as plain text, cut around it. */
function snippet(line: string, at: number): string {
  const before = plain(line.slice(0, at))
  const rest = plain(line.slice(at))
  const head = before.length > 50 ? `…${before.slice(-50)}` : before
  const tail = rest.length > 90 ? `${rest.slice(0, 90)}…` : rest
  return `${head}${head && !head.endsWith(' ') ? ' ' : ''}${tail}`.trim()
}

/** A page's name in lists: its first heading, else its first words; a picture page: its title or "Picture". */
export function pageLabel(page: DocumentPage): string {
  if (page.kind === 'image') return page.title?.trim() || 'Picture'
  const first = headings([page])[0]
  if (first) return first.text
  const text = plain(pageMarkdown(page))
  return text ? (text.length > 36 ? `${text.slice(0, 36)}…` : text) : 'Empty page'
}
