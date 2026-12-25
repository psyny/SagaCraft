import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { vi } from 'vitest'
import type { Bookmark, DocumentPage, Resource } from '../../api/types'
import DocumentViewer from './DocumentViewer'

const mark = (id: number, changes: Partial<Bookmark>): Bookmark => ({ id, page_id: 'a', kind: 'text', anchor: { quote: 'dear cousin', prefix: 'My ', suffix: '' },
  note: '', member_id: 3, member_name: 'Ana', color: '#3a8', mine: true, created_at: null, ...changes })
const api = {
  bookmarks: vi.fn(() => Promise.resolve({ bookmarks: [mark(1, {}), mark(2, { page_id: 'c', kind: 'region', anchor: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, mine: false, member_name: 'Bea' })],
    sharing: { groups: [], members: [] } })),
  addBookmark: vi.fn((_s: number, _d: number, body: Partial<Bookmark>) => Promise.resolve(mark(9, body))),
  deleteBookmark: vi.fn(() => Promise.resolve()),
  shareBookmarks: vi.fn(() => Promise.resolve({ sharing: { groups: [], members: [] } })),
  resources: (_: number, kind: string) => Promise.resolve(kind === 'character' ? [{ id: 12, kind: 'character', type: 'npc', name: 'Aldric', attributes: {}, editable: [], updated_at: null }] : []),
}
vi.mock('../../api', () => ({ api: new Proxy({}, { get: (_, key: string) => (api as Record<string, unknown>)[key] }) }))
vi.mock('../SagaContext', () => ({
  useSaga: () => ({ sagaId: 7, ruleset: { kinds: { character: { types: { npc: { name: 'NPC', attributes: [] } } } } },
    saga: { me: { role: 'player', member_id: 3 }, groups: [{ id: 2, key: 'players', name: 'Players' }], members: [] } }),
}))
vi.mock('../../components/ResourceView', () => ({ default: ({ target }: { target: { id: number } }) => <div role="dialog" aria-label="Resource">Resource {target.id}</div> }))

const doc = { id: 5, kind: 'document', type: 'document', name: 'Letters', attributes: {}, editable: [], updated_at: null } as unknown as Resource
const pages: DocumentPage[] = [
  { id: 'a', kind: 'text', title: '', text: '# Greetings\n\nMy dear cousin, @[Aldric](12) sends word.' },
  { id: 'b', kind: 'text', title: 'Old title', text: '## Second part\n\nAsk @[Aldric](12) again.' },
  { id: 'c', kind: 'image', title: 'The seal', image: { file_id: 1, url: '/f/1', face: { x: 0.5, y: 0.5, size: 1 } } },
]
const view = (list = pages) => render(<DocumentViewer open document={doc} pages={list} onClose={vi.fn()} />)

describe('the document viewer (plan 88)', () => {
  beforeEach(() => { api.addBookmark.mockClear(); api.deleteBookmark.mockClear() })

  it('turns pages with its controls and the arrow keys; zooms and fits', async () => {
    view()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByRole('img', { name: 'The seal' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByText('115%')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fit' }))
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it("indexes its headings (an old page's title too) and takes you to them", async () => {
    view()
    const index = screen.getByRole('tab', { name: 'Index' })
    expect(index).toHaveAttribute('aria-selected', 'true')
    const items = document.querySelectorAll('.doc-index-item')
    expect([...items].map((i) => i.querySelector('button')!.textContent)).toEqual(['Greetings', 'Old title', 'Second part'])
    fireEvent.click(screen.getByRole('button', { name: 'Second part' }))
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
  })

  it('without headings, indexes the pages', () => {
    view([{ id: 'x', kind: 'text', title: '', text: 'Just words' }, pages[2]])
    expect([...document.querySelectorAll('.doc-index-item button')].map((b) => b.textContent)).toEqual(['Just words', 'The seal'])
  })

  it('lists what it cites and where; a place takes you there, a name opens it', async () => {
    view()
    fireEvent.click(screen.getByRole('tab', { name: /Citations/ }))
    const list = document.querySelector('.doc-citations') as HTMLElement
    const row = await within(list).findByRole('button', { name: 'Aldric' })
    const citation = row.closest('.doc-citation') as HTMLElement
    expect(within(citation).getByText('2')).toBeInTheDocument()
    fireEvent.click(within(citation).getByRole('button', { name: '▸' }))
    const places = citation.querySelectorAll('.doc-citation-places button')
    expect(places).toHaveLength(2)
    fireEvent.click(places[1])
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    fireEvent.click(within(citation).getByRole('button', { name: 'Aldric' }))
    expect(screen.getByRole('dialog', { name: 'Resource' }).textContent).toBe('Resource 12')
  })

  it("lists bookmarks by page (others' with their name); deletes one's own; marks a picture's region", async () => {
    view()
    fireEvent.click(screen.getByRole('tab', { name: /Bookmarks/ }))
    await waitFor(() => expect(document.querySelectorAll('.doc-bookmark')).toHaveLength(2))
    const [first, second] = [...document.querySelectorAll('.doc-bookmark')] as HTMLElement[]
    expect(first.textContent).toContain('“dear cousin”')
    expect(second.textContent).toContain('Bea')
    expect(within(second).queryByRole('button', { name: 'Delete the bookmark' })).toBeNull()
    fireEvent.click(within(first).getByRole('button', { name: 'Delete the bookmark' }))
    await waitFor(() => expect(api.deleteBookmark).toHaveBeenCalledWith(7, 1))
    // a picture page: drag a region
    fireEvent.click(within(second).getByRole('button', { name: /region/ }))
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument()
    // the picture comes from the API server, not the page's own address
    expect(document.querySelector('.doc-picture')!.getAttribute('src')).toMatch(/^https?:\/\/[^/]+\/f\/1$/)
    fireEvent.click(screen.getByRole('button', { name: /Mark a region/ }))
    const box = document.querySelector('.doc-picture-box') as HTMLElement
    box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => null })
    fireEvent.pointerDown(box, { clientX: 20, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(box, { clientX: 120, clientY: 60, pointerId: 1 })
    fireEvent.pointerUp(box, { clientX: 120, clientY: 60, pointerId: 1 })
    await waitFor(() => expect(api.addBookmark).toHaveBeenCalledWith(7, 5, { page_id: 'c', kind: 'region', anchor: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }))
  })
})
