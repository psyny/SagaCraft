/**
 * A text page of a document (plan 88), written in place or read: Markdown shown as it reads (headings as headings,
 * bold as bold), with Tiptap (ProseMirror). Its source stays Markdown (`@tiptap/markdown`); citations are `@[Name](id)`.
 *
 * - Editing: a formatting bar (headings, bold, italic, lists, a quote, a divider, a citation); it saves by itself a
 *   moment after typing stops (and when it loses focus). Typing @ and three letters lists the three best citable
 *   resources and More… (the resource picker).
 * - Reading (the viewer): citations open their resource; bookmarked passages are highlighted; a selection is offered
 *   for a bookmark; the viewer asks to show a heading, a bookmark or a citation (scrolled to, flashed).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Extension, type Editor as CoreEditor, type MarkdownToken } from '@tiptap/core'
import Mention from '@tiptap/extension-mention'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import type { Node as PmNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion'
import ResourcePicker from '../../components/ResourcePicker'
import { useSaga } from '../SagaContext'
import { CITABLE_KINDS, rankCitables, useCitables, type Citable } from './citables'
import { citation } from './markdown'

/** A passage as bookmarks keep it: the text, and a little before and after it (to find it again after edits). */
export interface TextAnchor { quote: string; prefix: string; suffix: string }
/** A passage to highlight (a bookmark): where it is, its id and colour. */
export interface Highlight extends TextAnchor { id: number; color?: string | null }
/** What the viewer asks to show: a heading (its order in the page), a bookmark, a citation (its id, its order). */
export type FocusTarget = { kind: 'heading'; n: number } | { kind: 'bookmark'; id: number } | { kind: 'citation'; id: number; n: number }
export type Focus = FocusTarget & { nonce: number }

// -- citations as Markdown: @[Name](id) ----------------------------------------------------------------------

const CITE = /^@\[([^\]\n]{1,200})\]\((\d{1,10})\)/

/** The citation node: Tiptap's mention, written and read as @[Name](id). */
function citationNode(suggestion: Record<string, unknown> | null) {
  return Mention.extend({
    markdownTokenizer: {
      name: 'mention',
      level: 'inline',
      start: (src: string) => src.search(/@\[[^\]\n]{1,200}\]\(\d{1,10}\)/),
      tokenize: (src: string) => {
        const m = CITE.exec(src)
        return m ? ({ type: 'mention', raw: m[0], attributes: { id: m[2], label: m[1] } } as MarkdownToken) : undefined
      },
    },
    parseMarkdown: (token: MarkdownToken, h: { createNode: (type: string, attrs: Record<string, unknown>) => unknown }) =>
      h.createNode('mention', { id: token.attributes?.id, label: token.attributes?.label }),
    renderMarkdown: (node: { attrs?: { id?: string; label?: string } }) => citation(String(node.attrs?.label ?? ''), Number(node.attrs?.id)),
  } as never).configure({
    HTMLAttributes: { class: 'citation' },
    renderText: ({ node }) => String(node.attrs.label ?? ''),
    // (its kind's class is a decoration: the citable resources load after the page, BookmarkHighlights)
    renderHTML: ({ node }) => ['span', { class: 'citation', 'data-id': String(node.attrs.id) }, String(node.attrs.label ?? '')],
    ...(suggestion ? { suggestion } : {}),
  })
}

// -- the text of a page, and where each character of it is --------------------------------------------------

/** The page's text as one string (blocks on their own lines, citations as their names) and each character's
 *  document position. */
export function textMap(doc: PmNode): { text: string; at: number[] } {
  let text = ''
  const at: number[] = []
  doc.descendants((node, pos) => {
    if (node.isTextblock && text && !text.endsWith('\n')) { text += '\n'; at.push(pos) }
    if (node.isText) {
      for (let i = 0; i < (node.text ?? '').length; i++) at.push(pos + i)
      text += node.text
    } else if (node.type.name === 'mention') {
      const label = String(node.attrs.label ?? '')
      for (let i = 0; i < label.length; i++) at.push(pos)
      text += label
    }
    return true
  })
  return { text, at }
}

/** Pure: where a passage is in a text: its occurrences, the one whose surroundings match best (null: gone). */
export function findAnchor(text: string, anchor: TextAnchor): [number, number] | null {
  if (!anchor.quote) return null
  let best: [number, number] | null = null
  let bestScore = -1
  for (let i = text.indexOf(anchor.quote); i >= 0; i = text.indexOf(anchor.quote, i + 1)) {
    const before = text.slice(Math.max(0, i - anchor.prefix.length), i)
    const after = text.slice(i + anchor.quote.length, i + anchor.quote.length + anchor.suffix.length)
    let score = 0
    while (score < before.length && before[before.length - 1 - score] === anchor.prefix[anchor.prefix.length - 1 - score]) score += 1
    let s2 = 0
    while (s2 < after.length && after[s2] === anchor.suffix[s2]) s2 += 1
    if (score + s2 > bestScore) { bestScore = score + s2; best = [i, i + anchor.quote.length] }
  }
  return best
}

const highlightKey = new PluginKey<DecorationSet>('bookmarkHighlights')

/** A citation's classes: its kind (a character: a player's or not); unknown: one this member doesn't see. */
export function citationClass(found: Citable | undefined): string {
  if (!found) return 'kind-unknown'
  return found.kind === 'character' ? `kind-character ${found.player ? 'kind-player' : 'kind-npc'}` : `kind-${found.kind}`
}

function highlights(doc: PmNode, marks: Highlight[], kindOf: (id: number) => Citable | undefined): DecorationSet {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'mention') {
      const found = kindOf(Number(node.attrs.id))
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: citationClass(found), ...(found ? {} : { title: 'Not seen by you' }) }))
    }
    return true
  })
  if (!marks.length) return DecorationSet.create(doc, decorations)
  const { text, at } = textMap(doc)
  for (const mark of marks) {
    const found = findAnchor(text, mark)
    if (!found) continue
    const [from, to] = found
    decorations.push(Decoration.inline(at[from], at[to - 1] + 1, {
      class: 'bm-highlight', 'data-bookmark': String(mark.id),
      ...(mark.color ? { style: `--bm-color: ${mark.color}` } : {}),
    }))
  }
  return DecorationSet.create(doc, decorations)
}

/** The bookmarks' highlights (`get`: the current ones) and citations' kinds (`kindOf`), as decorations. */
const BookmarkHighlights = Extension.create<{ get: () => Highlight[]; kindOf: (id: number) => Citable | undefined }>({
  name: 'bookmarkHighlights',
  addOptions() { return { get: () => [], kindOf: () => undefined } },
  addProseMirrorPlugins() {
    const { get, kindOf } = this.options
    return [new Plugin<DecorationSet>({
      key: highlightKey,
      state: {
        init: (_, state) => highlights(state.doc, get(), kindOf),
        apply: (tr, old, _o, state) => (tr.docChanged || tr.getMeta(highlightKey) ? highlights(state.doc, get(), kindOf) : old),
      },
      props: { decorations: (state) => highlightKey.getState(state) },
    })]
  },
})

/** A document page's editor extensions: Markdown in and out, citations, a placeholder, bookmarks' highlights. */
export function documentExtensions({ kindOf, suggestion = null, placeholder, marks = () => [] }: {
  kindOf: (id: number) => Citable | undefined
  suggestion?: Record<string, unknown> | null
  placeholder?: string
  marks?: () => Highlight[]
}) {
  return [
    StarterKit.configure({ link: { openOnClick: false, HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' } } }),
    Markdown,
    citationNode(suggestion),
    Placeholder.configure({ placeholder: placeholder ?? 'Write here: # for a title, ## for a subtitle, @ to cite someone or something…' }),
    BookmarkHighlights.configure({ get: marks, kindOf }),
  ]
}

// -- the @ suggestions --------------------------------------------------------------------------------------

type Suggestion = SuggestionProps<Citable | 'more', { id: string; label: string }>

/** The list under the caret: the three best matches and More… (fewer than three letters: a hint). */
function SuggestionList({ props, active, onPick }: { props: Suggestion; active: number; onPick: (item: Citable | 'more') => void }) {
  const rect = props.clientRect?.()
  if (!rect) return null
  const style = { left: rect.left, top: rect.bottom + 4 }
  return createPortal(
    <div className="cite-suggest" style={style} role="listbox" aria-label="Cite">
      {props.query.length < 3
        ? <span className="muted small cite-hint">Type three letters to cite a character, a place or a document</span>
        : <>
          {props.items.map((item, i) => item === 'more' ? null : (
            <button key={item.id} type="button" role="option" aria-selected={i === active} className={`cite-option ${i === active ? 'on' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); onPick(item) }}>
              <CitableIcon item={item} /> <span>{item.name}</span>
            </button>
          ))}
          <button type="button" role="option" aria-selected={active === props.items.length - 1} className={`cite-option more ${active === props.items.length - 1 ? 'on' : ''}`}
            onMouseDown={(e) => { e.preventDefault(); onPick('more') }}>More…</button>
        </>}
    </div>,
    document.body,
  )
}

/** A citable resource's mark: a character green (a player character) or red, a location, a document. */
export function CitableIcon({ item }: { item: Pick<Citable, 'kind' | 'player'> }) {
  const glyph = item.kind === 'character' ? '●' : item.kind === 'location' ? '⌖' : '¶'
  const cls = item.kind === 'character' ? (item.player ? 'player' : 'npc') : item.kind
  return <span className={`cite-icon ${cls}`} aria-label={item.kind === 'character' ? (item.player ? 'Player character' : 'Character') : item.kind === 'location' ? 'Location' : 'Document'}>{glyph}</span>
}

// -- the page -------------------------------------------------------------------------------------------------

interface Props {
  markdown: string
  editable?: boolean
  /** Editing: the page's Markdown, a moment after typing stops (and on leaving it). */
  onChange?: (markdown: string) => void
  /** Reading: a citation clicked. */
  onCitation?: (id: number) => void
  /** Reading: bookmarked passages. */
  marks?: Highlight[]
  /** Reading: a passage selected (null: none), and where on the screen. */
  onSelect?: (selection: { anchor: TextAnchor; rect: DOMRect } | null) => void
  focus?: Focus | null
  placeholder?: string
  /** The resource this page is in (not offered to cite). */
  documentId?: number
}

const NO_MARKS: Highlight[] = []

export default function MarkdownPage({ markdown, editable = false, onChange, onCitation, marks = NO_MARKS, onSelect, focus, placeholder, documentId }: Props) {
  const { sagaId, ruleset } = useSaga()
  const citables = useCitables(sagaId, ruleset)
  const byId = useMemo(() => new Map(citables.map((c) => [c.id, c])), [citables])
  const live = useRef({ citables, byId, marks, onChange, onCitation, onSelect })
  live.current = { citables, byId, marks, onChange, onCitation, onSelect }
  const [suggest, setSuggest] = useState<Suggestion | null>(null)
  const [active, setActive] = useState(0)
  const [picking, setPicking] = useState<{ editor: CoreEditor; range: Suggestion['range'] } | null>(null)
  const keyRef = useRef<(e: KeyboardEvent) => boolean>(() => false)

  const extensions = useMemo(() => {
    const suggestion = editable ? {
      char: '@',
      items: ({ query }: { query: string }) => (query.length >= 3
        ? [...rankCitables(live.current.citables, query, 3, documentId ? [documentId] : []), 'more' as const] : []),
      render: () => ({
        onStart: (p: Suggestion) => { setActive(0); setSuggest(p) },
        onUpdate: (p: Suggestion) => { setActive(0); setSuggest(p) },
        onKeyDown: ({ event }: SuggestionKeyDownProps) => keyRef.current(event),
        onExit: () => setSuggest(null),
      }),
    } : null
    return documentExtensions({ kindOf: (id) => live.current.byId.get(id), suggestion, placeholder, marks: () => live.current.marks })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable])

  const saved = useRef(markdown)
  const timer = useRef<number>(0)
  const editor = useEditor({
    extensions,
    content: markdown,
    contentType: 'markdown',
    editable,
    shouldRerenderOnTransaction: editable,
    onUpdate: ({ editor: e }) => {
      if (!editable) return
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => flush(e as unknown as CoreEditor), 800)
    },
    onBlur: ({ editor: e }) => { if (editable) flush(e as unknown as CoreEditor) },
  }, [extensions])
  const flush = (e: CoreEditor) => {
    window.clearTimeout(timer.current)
    const next = (e as unknown as { getMarkdown: () => string }).getMarkdown()
    if (next !== saved.current) { saved.current = next; live.current.onChange?.(next) }
  }
  useEffect(() => () => {
    // leaving the page: what was typed is kept
    if (editor && editable && !editor.isDestroyed) flush(editor as unknown as CoreEditor)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // Citations' kinds known (they load after the page): drawn again; bookmarks changed: highlighted again
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, true).setMeta('addToHistory', false))
  }, [editor, marks, byId])

  // The @ list's keys
  keyRef.current = (event) => {
    if (!suggest || suggest.query.length < 3) return false
    const count = suggest.items.length
    if (event.key === 'ArrowDown') { setActive((a) => (a + 1) % count); return true }
    if (event.key === 'ArrowUp') { setActive((a) => (a - 1 + count) % count); return true }
    if (event.key === 'Enter' || event.key === 'Tab') { pick(suggest.items[active] ?? 'more'); return true }
    return false
  }
  const pick = (item: Citable | 'more') => {
    if (!suggest) return
    if (item === 'more') {
      setPicking({ editor: suggest.editor as unknown as CoreEditor, range: suggest.range })
      setSuggest(null)
      return
    }
    suggest.command({ id: String(item.id), label: item.name })
  }

  // Reading: a citation clicked opens its resource; a selection is offered for a bookmark
  useEffect(() => {
    if (!editor || editable) return
    const dom = editor.view.dom as HTMLElement
    const click = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest('.citation') as HTMLElement | null
      if (el) live.current.onCitation?.(Number(el.dataset.id))
    }
    // (from the browser's selection: a read-only editor may not have taken it up yet)
    const select = () => {
      const report = live.current.onSelect
      if (!report) return
      const sel = window.getSelection()
      const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null
      if (!range || range.collapsed || !dom.contains(range.commonAncestorContainer)) return report(null)
      let from: number, to: number
      try {
        from = editor.view.posAtDOM(range.startContainer, range.startOffset)
        to = editor.view.posAtDOM(range.endContainer, range.endOffset)
      } catch { return report(null) }
      if (from >= to) return report(null)
      const { text, at } = textMap(editor.state.doc)
      const start = at.findIndex((p) => p >= from)
      let end = at.length
      for (let i = at.length - 1; i >= 0; i--) if (at[i] < to) { end = i + 1; break }
      const raw = start >= 0 ? text.slice(start, end) : ''
      const quote = raw.trim()
      if (!quote) return report(null)
      const realStart = start + raw.indexOf(quote)
      report({ anchor: { quote, prefix: text.slice(Math.max(0, realStart - 40), realStart), suffix: text.slice(realStart + quote.length, realStart + quote.length + 40) },
        rect: range.getBoundingClientRect() })
    }
    let later = 0
    const soon = () => { window.clearTimeout(later); later = window.setTimeout(select, 0) }
    dom.addEventListener('click', click)
    dom.addEventListener('mouseup', soon)
    dom.addEventListener('keyup', soon)
    return () => {
      window.clearTimeout(later)
      dom.removeEventListener('click', click)
      dom.removeEventListener('mouseup', soon)
      dom.removeEventListener('keyup', soon)
    }
  }, [editor, editable])

  // The viewer asks to show something: scrolled to and flashed
  useEffect(() => {
    if (!editor || !focus) return
    const dom = editor.view.dom as HTMLElement
    const target = focus.kind === 'heading' ? dom.querySelectorAll('h1, h2, h3')[focus.n]
      : focus.kind === 'bookmark' ? dom.querySelector(`[data-bookmark="${focus.id}"]`)
        : dom.querySelectorAll(`.citation[data-id="${focus.id}"]`)[focus.n]
    if (!(target instanceof HTMLElement)) return
    target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    target.classList.add('flash')
    const t = window.setTimeout(() => target.classList.remove('flash'), 1400)
    return () => window.clearTimeout(t)
  }, [editor, focus])

  return (
    <div className={`markdown-page ${editable ? 'editing' : 'reading'}`}>
      {editable && editor && <FormatBar editor={editor as unknown as CoreEditor} />}
      <EditorContent editor={editor} className="markdown-body" />
      {suggest && <SuggestionList props={suggest} active={active} onPick={pick} />}
      <ResourcePicker open={picking !== null} title="Cite" kinds={CITABLE_KINDS} multiple={false} exclude={documentId ? [documentId] : []}
        onClose={() => setPicking(null)}
        onPick={(_, [resource]) => {
          const p = picking
          setPicking(null)
          if (!p || !resource) return
          p.editor.chain().focus().insertContentAt(p.range, [
            { type: 'mention', attrs: { id: String(resource.id), label: resource.name || '???' } }, { type: 'text', text: ' ' },
          ]).run()
        }} />
    </div>
  )
}

/** The formatting bar: headings, emphasis, lists, a quote, a divider, a citation. */
function FormatBar({ editor }: { editor: CoreEditor }) {
  const button = (label: ReactNode, name: string, on: boolean, run: () => void) => (
    <button type="button" className={`format-btn ${on ? 'on' : ''}`} title={name} aria-label={name} aria-pressed={on}
      onMouseDown={(e) => { e.preventDefault(); run() }}>{label}</button>
  )
  const chain = () => editor.chain().focus()
  return (
    <div className="format-bar" role="toolbar" aria-label="Formatting">
      {button('H1', 'Title', editor.isActive('heading', { level: 1 }), () => chain().toggleHeading({ level: 1 }).run())}
      {button('H2', 'Subtitle', editor.isActive('heading', { level: 2 }), () => chain().toggleHeading({ level: 2 }).run())}
      {button('H3', 'Section', editor.isActive('heading', { level: 3 }), () => chain().toggleHeading({ level: 3 }).run())}
      <span className="format-sep" />
      {button(<b>B</b>, 'Bold', editor.isActive('bold'), () => chain().toggleBold().run())}
      {button(<i>I</i>, 'Italic', editor.isActive('italic'), () => chain().toggleItalic().run())}
      <span className="format-sep" />
      {button('•', 'List', editor.isActive('bulletList'), () => chain().toggleBulletList().run())}
      {button('1.', 'Numbered list', editor.isActive('orderedList'), () => chain().toggleOrderedList().run())}
      {button('❝', 'Quote', editor.isActive('blockquote'), () => chain().toggleBlockquote().run())}
      {button('―', 'Divider', false, () => chain().setHorizontalRule().run())}
      <span className="format-sep" />
      {button('@', 'Cite a character, a place or a document', false, () => chain().insertContent(' @').run())}
    </div>
  )
}
