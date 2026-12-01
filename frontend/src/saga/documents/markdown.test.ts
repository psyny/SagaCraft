import type { DocumentPage } from '../../api/types'
import { citation, citations, headings, pageLabel, pageMarkdown, plain } from './markdown'
import { rankCitables, type Citable } from './citables'
import { findAnchor } from './MarkdownPage'

const text = (id: string, body: string, title = ''): DocumentPage => ({ id, kind: 'text', title, text: body })
const picture: DocumentPage = { id: 'img', kind: 'image', title: 'The map' }

describe("documents' Markdown (plan 88)", () => {
  it('keeps old pages\' titles as their first heading; reads plain text', () => {
    expect(pageMarkdown(text('a', 'Body', 'Old title'))).toBe('# Old title\n\nBody')
    expect(plain('## A **bold** [link](http://x) to @[Aldric](12)')).toBe('A bold link to Aldric')
    expect(citation('Bram [the] bold', 5)).toBe('@[Bram  the  bold](5)')
  })

  it('finds the headings (# to ###, not in code), for the index', () => {
    const pages = [text('a', '# One\ntext\n## Two *it*\n```\n# not this\n```\n#### too deep'), picture, text('b', '### Three')]
    expect(headings(pages).map((h) => [h.page, h.level, h.text, h.n])).toEqual([[0, 1, 'One', 0], [0, 2, 'Two it', 1], [2, 3, 'Three', 0]])
  })

  it('lists what it cites and every place it does, with a snippet', () => {
    const pages = [text('a', 'Met @[Aldric](12) at @[Moor](3).\nThen @[Aldric](12) left.'), text('b', 'Ask @[Aldric](12)')]
    const cited = citations(pages)
    expect(cited.map((c) => [c.id, c.name, c.places.map((p) => [p.page, p.n])])).toEqual([
      [12, 'Aldric', [[0, 0], [0, 1], [1, 0]]], [3, 'Moor', [[0, 0]]]])
    expect(cited[0].places[1].snippet).toBe('Then Aldric left.')
  })

  it("names pages by their first heading, else their first words", () => {
    expect(pageLabel(text('a', 'Plain words that go on and on for longer than fits here'))).toBe('Plain words that go on and on for lo…')
    expect(pageLabel(text('a', 'intro\n## Chapter'))).toBe('Chapter')
    expect(pageLabel(picture)).toBe('The map')
    expect(pageLabel(text('a', ''))).toBe('Empty page')
  })

  it('ranks what @ offers: names starting with it, then a word, then anywhere', () => {
    const c = (id: number, name: string): Citable => ({ id, name, kind: 'character', player: false, icon: null })
    const list = [c(1, 'Old Aldric'), c(2, 'Aldric'), c(3, 'Baldrick the Tall'), c(4, 'Aldrich Manor'), c(5, 'Bram')]
    expect(rankCitables(list, 'ald').map((x) => x.id)).toEqual([2, 4, 1])
    expect(rankCitables(list, 'ald', 3, [2]).map((x) => x.id)).toEqual([4, 1, 3])
    expect(rankCitables(list, '')).toEqual([])
  })

  it('finds a bookmarked passage again by its surroundings', () => {
    const t = 'the cat sat; the cat ran; the cat sat again'
    expect(findAnchor(t, { quote: 'the cat', prefix: 'ran; ', suffix: ' sat again' })).toEqual([26, 33])
    expect(findAnchor(t, { quote: 'the cat', prefix: '', suffix: ' ran' })).toEqual([13, 20])
    expect(findAnchor(t, { quote: 'the dog', prefix: '', suffix: '' })).toBeNull()
  })
})
