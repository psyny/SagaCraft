import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import { vi } from 'vitest'
import MarkdownPage, { documentExtensions } from './MarkdownPage'

vi.mock('../../api', () => ({
  api: { resources: (_: number, kind: string) => Promise.resolve(kind === 'character'
    ? [{ id: 12, kind: 'character', type: 'pc', name: 'Aldric', attributes: {}, editable: [], updated_at: null }] : []) },
}))
vi.mock('../SagaContext', () => ({
  useSaga: () => ({ sagaId: 7, ruleset: { kinds: { character: { types: { pc: { name: 'PC', player: true, attributes: [] } } } } } }),
}))

describe('a text page in Markdown (plan 88)', () => {
  it('keeps Markdown and citations as they are written (in and out)', () => {
    const source = '# Title\n\nHello @[Aldric](12), **bold** and *it*.\n\n- one\n- two\n\n> quoted'
    const editor = new Editor({ extensions: documentExtensions({ kindOf: () => undefined }), content: source, contentType: 'markdown' } as never)
    const out = (editor as unknown as { getMarkdown: () => string }).getMarkdown()
    expect(out).toContain('# Title')
    expect(out).toContain('Hello @[Aldric](12), **bold** and *it*.')
    expect(out).toContain('- one')
    expect(out).toContain('> quoted')
    editor.destroy()
  })

  it('reads as it will look: headings, emphasis, citations (marked by kind; a click opens them)', async () => {
    const onCitation = vi.fn()
    const { container } = render(<MarkdownPage markdown={'# Title\n\nHello @[Aldric](12) **bold**'} onCitation={onCitation} />)
    await waitFor(() => expect(container.querySelector('h1')?.textContent).toBe('Title'))
    expect(container.querySelector('strong')?.textContent).toBe('bold')
    await waitFor(() => expect(container.querySelector('.citation.kind-character.kind-player')).not.toBeNull())
    fireEvent.click(container.querySelector('.citation')!)
    expect(onCitation).toHaveBeenCalledWith(12)
    expect(screen.queryByRole('toolbar', { name: 'Formatting' })).toBeNull()
  })

  it('writes in place with a formatting bar', async () => {
    const { container } = render(<MarkdownPage markdown="Some text" editable onChange={vi.fn()} />)
    expect(screen.getByRole('toolbar', { name: 'Formatting' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Title' })).toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('[contenteditable="true"]')).not.toBeNull())
  })
})
