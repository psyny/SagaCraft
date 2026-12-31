/**
 * The sheet's parts, shared by its two presentations: the header (the picture, the name, the header's values), the page
 * body's units, the pages on screen (tabs named after each page's title) and the pages on paper.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { DisplayValue, Sheet, SheetEntry, SheetLook } from '../../api/types'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import RuleText from '../build/RuleText'
import SigilButton from '../../spellbook/SigilButton'
import SigilThumb, { EagerSigils } from '../../spellbook/SigilThumb'
import type { SigilSpell } from '../../spellbook/frame'
import SheetValue, { OnPaper, type ValueClick } from './SheetValue'
import { DEFAULT_LOOK, MARGINS, PAGE_HEIGHTS, pageLabels, paginate, PAPERS, unitsOf, type Unit } from './sheetFlow'

export const lookOf = (sheet: Sheet): SheetLook => ({ ...DEFAULT_LOOK, ...(sheet.look ?? {}) })
const byRegion = (items: DisplayValue[], region: 'header' | 'body') => items.filter((i) => i.region === region)
/** The classes a page body takes from the sheet's look. */
const bodyClass = (look: SheetLook) => `sheet-rest density-${look.density} values-${look.values}`
const bodyStyle = (look: SheetLook) => ({ gridTemplateColumns: `repeat(${look.columns}, minmax(0, 1fr))` })

type Detail = SheetLook['list_detail']

/** Plan 122: an entry that is used from the sheet (a spell is cast): its button, for whoever may. */
export type EntryUse = (entry: SheetEntry, element: HTMLElement) => void
export const EntryUseContext = createContext<EntryUse | undefined>(undefined)

/** Plan 128: what draws an entry's sigil, for whoever shows the sheet with the Saga's template at hand. */
export type EntrySigil = (entry: SheetEntry) => SigilSpell | null
export const EntrySigilContext = createContext<EntrySigil | undefined>(undefined)

/** One entry of a list: its name, how it's used, where it comes from, and (as the look says) what it does. */
function Entry({ entry, look, detail, wide, onRead }: { entry: SheetEntry; look: SheetLook; detail: Detail; wide: boolean; onRead?: (entry: SheetEntry) => void }) {
  // Read whole: an entry shown short, or one that is used (a spell: its sigil is in the reader)
  const more = Boolean(onRead && entry.text && (detail !== 'full' || entry.use))
  const use = useContext(EntryUseContext)
  // Plan 136: an entry that has a sigil shows it small beside its name
  const spell = useContext(EntrySigilContext)?.(entry) ?? null
  // On paper it is large, at the entry's top right, and the text goes around it; a list of names keeps it small
  const paper = useContext(EagerSigils)
  const side = Boolean(spell && paper && detail !== 'names')
  const go = Boolean(use && entry.use && onRead)
  const head = (
    <>
      <div className="entry-head">
        {spell && !side
          ? <span className="entry-title"><SigilThumb spell={spell} className="entry-sigil" /><strong className="entry-name">{entry.name}</strong></span>
          : <strong className="entry-name">{entry.name}</strong>}
        {entry.activation && <span className="entry-use">{entry.activation}</span>}
        {entry.note && <span className="entry-note">{entry.note}</span>}
      </div>
      {detail !== 'names' && entry.facts && entry.facts.length > 0 && (
        <p className="entry-facts">{entry.facts.map((f) => <span key={f.name}><span className="fact-name">{f.name}</span> {f.value}</span>)}</p>
      )}
    </>
  )
  return (
    <div className={`sheet-entry layout-${look.list_layout} detail-${detail} ${wide ? 'wide' : ''} ${more ? 'more' : ''} ${side ? 'side' : ''} ${go ? 'usable' : ''}`}
      role={more ? 'button' : undefined} tabIndex={more ? 0 : undefined} title={more ? `${entry.name}: read it all` : undefined}
      onPointerDown={more ? (e) => e.stopPropagation() : undefined}
      onClick={more ? (e) => { e.stopPropagation(); onRead!(entry) } : undefined}
      onKeyDown={more ? (e) => { if (e.key === 'Enter') onRead!(entry) } : undefined}>
      {side && spell && <SigilThumb spell={spell} large className="entry-sigil side" />}
      {head}
      {detail !== 'names' && entry.text && <div className={`entry-text ${detail === 'summary' ? 'clamp' : ''}`}><RuleText text={entry.text} /></div>}
      {go && (
        <button type="button" className="small entry-go" title={`${spell ? 'Cast' : 'Use'} ${entry.name}: the Stage shows it`}
          onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); use!(entry, e.currentTarget) }}>{spell ? 'Cast' : 'Use'}</button>
      )}
    </div>
  )
}

/** Plan 120: a block's name clicked (the sheet on a Stage): any of its values' rolls. */
export type BlockClick = (name: string, items: DisplayValue[], element: HTMLElement) => void
export const BlockClickContext = createContext<BlockClick | undefined>(undefined)

function BlockName({ name, items, live }: { name: string; items: DisplayValue[]; live: boolean }) {
  const click = useContext(BlockClickContext)
  if (!live || !click || !items.some((i) => i.rollable)) return <div className="block-name">{name}</div>
  return (
    <button type="button" className="block-name rollable" title={`Roll ${name}`} onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); click(name, items, e.currentTarget) }}>{name}</button>
  )
}

/** One unit of the page body. */
export function SheetUnit({ unit, look, detail, onValueClick, onRead }: {
  unit: Unit; look: SheetLook; detail: Detail; onValueClick?: ValueClick; onRead?: (entry: SheetEntry) => void
}) {
  if (unit.kind === 'break') return <div className="sheet-break wide" />
  if (unit.kind === 'title') {
    return <h3 className={`sheet-heading wide size-${look.title_size} ${look.title_line ? 'line' : ''}`} style={{ color: look.title_color ?? undefined }}>{unit.text}</h3>
  }
  if (unit.kind === 'label') return <div className="sheet-label sheet-list-label wide">{unit.text}</div>
  if (unit.kind === 'stats') {
    return (
      <div className="sheet-stats wide">
        {unit.blocks.map((block) => (
          <div key={block.id} className="sheet-block stat" role="group" aria-label={block.name}>
            <BlockName name={block.name} items={block.items} live={Boolean(onValueClick)} />
            <SheetValue value={block.items[0]} cell="main" onClick={onValueClick} />
            {block.items.slice(1).map((item) => <SheetValue key={item.key} value={item} cell="cell" onClick={onValueClick} />)}
          </div>
        ))}
      </div>
    )
  }
  if (unit.kind === 'table' || unit.kind === 'box') {
    return (
      <div className={`sheet-block ${unit.kind} wide`} role="group" aria-label={unit.name || undefined}>
        {unit.name && <BlockName name={unit.name} items={unit.items} live={Boolean(onValueClick)} />}
        <div className="block-cells" style={unit.kind === 'box' ? { gridTemplateColumns: `repeat(${unit.columns ?? look.columns}, minmax(0, 1fr))` } : { columnCount: unit.columns ?? look.columns }}>
          {unit.items.map((item) => <SheetValue key={item.key} value={item} cell="cell" onClick={onValueClick} />)}
        </div>
      </div>
    )
  }
  if (unit.kind === 'entry') return <Entry entry={unit.entry} look={look} detail={detail} wide={unit.wide} onRead={onRead} />
  return <SheetValue value={unit.item} wide={unit.wide} onClick={onValueClick} />
}

/** The header: the picture, the name and type, and the header's values, bigger. */
export function SheetHeader({ sheet, look, onValueClick }: { sheet: Sheet; look: SheetLook; onValueClick?: ValueClick }) {
  const header = byRegion(sheet.informative, 'header')
  const pictured = look.header_picture !== 'none'
  return (
    <div className={`sheet-top pic-${look.header_picture}`}>
      {pictured && (
        <Picture url={sheet.picture?.url} mode={look.header_picture === 'tall' ? 'full' : 'face'} face={sheet.picture?.face} fill={sheet.picture?.fill}
          className="sheet-face" />
      )}
      <div className="sheet-side">
        <div>
          <h2 className="sheet-name">{sheet.name ?? '???'}</h2>
          <span className="muted small">{sheet.category_name ?? sheet.type_name}</span>
        </div>
        {header.length > 0 && (
          <div className="sheet-highlights" style={{ gridTemplateColumns: `repeat(${look.header_columns}, minmax(0, 1fr))` }}>
            {header.map((v) => <SheetValue key={v.key} value={v} big onClick={onValueClick} />)}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * The pages of a flow: every unit is drawn once in a hidden copy as wide as a page (`measure`), measured, and cut into
 * pages (`limit`: a page's height, worked out when measuring; `watch`: something else whose size changes the pages).
 */
function usePages(units: Unit[], limit: () => (page: number) => number, key: string, watch?: RefObject<HTMLElement>) {
  const measure = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<number[][]>(() => paginate(units, [], () => Infinity))
  const limitOf = useRef(limit)
  limitOf.current = limit
  useLayoutEffect(() => {
    const element = measure.current
    if (!element) return
    const compute = () => {
      const boxes = ([...element.children] as HTMLElement[]).map((child) => ({ top: child.offsetTop, bottom: child.offsetTop + child.offsetHeight }))
      const next = paginate(units, boxes, limitOf.current())
      setPages((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    compute()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(compute) : null
    observer?.observe(element)
    if (watch?.current) observer?.observe(watch.current)
    return () => observer?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, key])
  return { measure, pages }
}

/** A list's entry, read whole (an entry shown short on the sheet). */
function EntryReader({ entry, onClose }: { entry: SheetEntry | null; onClose: () => void }) {
  const sigilOf = useContext(EntrySigilContext)
  const use = useContext(EntryUseContext)
  if (!entry) return null
  const spell = sigilOf?.(entry) ?? null
  const facts = entry.facts ?? []
  return (
    <Modal open title={entry.name} onClose={onClose}>
      <div className="entry-reader">
        <p className="entry-head">
          {entry.activation && <span className="entry-use">{entry.activation}</span>}
          {[entry.group, entry.note].filter(Boolean).map((text) => <span key={text} className="entry-note">{text}</span>)}
        </p>
        {(facts.length > 0 || spell) && (
          <div className="build-facts">
            {spell && <SigilButton spell={spell} still className="build-sigil" />}
            <dl>{facts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}</dl>
          </div>
        )}
        <RuleText text={entry.text} />
        {use && entry.use && (
          <button type="button" className="entry-go" title={`${spell ? 'Cast' : 'Use'} ${entry.name}: the Stage shows it`}
            onClick={(e) => use(entry, e.currentTarget)}>{spell ? 'Cast' : 'Use'}</button>
        )}
      </div>
    </Modal>
  )
}

/** Room left under a page's last row, in px: measures are whole px, a page's content may be a little more. */
const PAGE_SLACK = 2
/** The shortest page a small window gets, in px. */
const MIN_PAGE = 220
/** A page shorter than this is a small sheet's (a Stage card): its blocks are cut into pieces that fit. */
const SMALL_PAGE = 200

/**
 * The page body on screen: one page at a time under the header, a tab for each (its title's name). A page break starts
 * a page; what doesn't fit a page's height moves to the next.
 */
export function PagedBody({ items, look = DEFAULT_LOOK, onValueClick, pageHeight, fit = false }: {
  items: DisplayValue[]; look?: SheetLook; onValueClick?: ValueClick
  /** A page's height in px (absent: the look's). */
  pageHeight?: number
  /** In a window that scrolls (the sheet's modal): a page is no taller than leaves the whole sheet in view. */
  fit?: boolean
}) {
  const small = pageHeight !== undefined && pageHeight < SMALL_PAGE
  const units = useMemo(() => unitsOf(items, look, look.list_detail, small), [items, look, small]) // eslint-disable-line react-hooks/exhaustive-deps
  const pageBox = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<number | null>(null)
  const height = Math.min(pageHeight ?? PAGE_HEIGHTS[look.page_size], fit && room !== null ? room : Infinity)
  const { measure, pages } = usePages(units, () => () => height - PAGE_SLACK, `${height}:${look.columns}:${look.density}:${look.values}:${look.list_detail}:${look.list_layout}`)
  const [page, setPage] = useState(0)
  const [reading, setReading] = useState<SheetEntry | null>(null)
  // The room a page has: the window's height less everything else in it (the header, the tabs, the controls)
  const pageCount = pages.length
  useLayoutEffect(() => {
    if (!fit) return
    const compute = () => {
      const box = pageBox.current
      const scroller = box?.closest('.modal') as HTMLElement | null
      if (!box || !scroller) return
      const last = scroller.lastElementChild
      if (!last || !scroller.offsetHeight) return
      const style = getComputedStyle(scroller)
      const most = parseFloat(style.maxHeight) || window.innerHeight - 32
      // The window's content as laid out (not its scroll height: a border drawn over the sheet is sized a frame late),
      // whatever scale the window is opening at
      const frame = scroller.getBoundingClientRect()
      const scale = frame.height / scroller.offsetHeight || 1
      const content = (last.getBoundingClientRect().bottom - frame.top) / scale + scroller.scrollTop
        + (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0)
      const around = box.offsetHeight - (parseFloat(getComputedStyle(box).height) || box.offsetHeight) // its padding and line
      const next = Math.max(MIN_PAGE, Math.floor(most - (content - box.offsetHeight) - around - 2))
      setRoom((old) => (old !== null && Math.abs(old - next) < 2 ? old : next))
    }
    compute()
    window.addEventListener('resize', compute)
    return () => window.removeEventListener('resize', compute)
  }, [fit, pageCount, units.length])
  if (!units.length) return null
  const shown = Math.min(page, pages.length - 1)
  const paged = pages.length > 1
  const labels = pageLabels(units, pages)
  const draw = (unit: Unit, live: boolean) => (
    <SheetUnit key={unit.id} unit={unit} look={look} detail={look.list_detail} onValueClick={live ? onValueClick : undefined} onRead={live ? setReading : undefined} />
  )
  return (
    <div className="sheet-pages">
      <div className="sheet-measure" aria-hidden>
        <div className={`${bodyClass(look)} measure`} style={bodyStyle(look)} ref={measure}>{units.map((u) => draw(u, false))}</div>
      </div>
      {paged && (
        <div className="page-tabs" role="tablist" aria-label="Pages">
          {labels.map((label, i) => (
            <button key={i} role="tab" aria-selected={i === shown} className={`page-tab ${i === shown ? 'on' : ''}`} onClick={() => setPage(i)}>{label}</button>
          ))}
        </div>
      )}
      <div ref={pageBox} className={`${bodyClass(look)} ${paged ? 'one-page' : ''}`} style={{ ...bodyStyle(look), ...(paged ? { height } : {}) }}>
        {(pages[shown] ?? []).map((i) => units[i] && draw(units[i], true))}
      </div>
      {paged && (
        <div className="page-controls">
          <button className="small ghost" aria-label="Previous page" disabled={shown === 0} onClick={() => setPage(shown - 1)}>‹ Prev</button>
          <span className="page-count" aria-label={`Page ${shown + 1} of ${pages.length}`}>{shown + 1} / {pages.length}</span>
          <button className="small ghost" aria-label="Next page" disabled={shown === pages.length - 1} onClick={() => setPage(shown + 1)}>Next ›</button>
        </div>
      )}
      <EntryReader entry={reading} onClose={() => setReading(null)} />
    </div>
  )
}

/** The line on top of a paper page after the first (whose sheet, which page), and the room it and the header take
 * over the page body: their own height, the gap under them and, under the header, the body's top line. */
const RUNNING_H = 24
const PAPER_GAP = 16

/**
 * The sheet on paper: pages of the look's paper size (or `paper`), the header on the first, a line with the name, the
 * page's title and its number on the others. `scale`: drawn smaller (a preview).
 */
export function PrintPages({ sheet, paper, ink, scale = 1 }: { sheet: Sheet; paper?: SheetLook['paper']; ink?: boolean; scale?: number }) {
  const look = lookOf(sheet)
  const size = PAPERS[paper ?? look.paper]
  const margin = MARGINS[look.margin]
  const inked = ink ?? look.ink_saver
  const body = useMemo(() => byRegion(sheet.informative, 'body'), [sheet.informative])
  const units = useMemo(() => unitsOf(body, look, look.print_detail), [body, look.list_layout, look.print_detail]) // eslint-disable-line react-hooks/exhaustive-deps
  const header = useRef<HTMLDivElement>(null)
  const room = size.h - margin * 2
  const { measure, pages } = usePages(units, () => {
    const head = (header.current?.offsetHeight ?? 0) + PAPER_GAP + 16
    return (page) => room - (page === 0 ? head : RUNNING_H + PAPER_GAP)
  }, `${size.w}:${size.h}:${margin}:${look.columns}:${look.density}:${look.values}:${look.print_detail}:${look.list_layout}:${look.header_columns}:${look.header_picture}`, header)
  const labels = pageLabels(units, pages)
  const name = sheet.name ?? '???'
  // A page is the paper's height; one whose content is taller (a single entry longer than a page) grows, so nothing is
  // cut: printed, it runs on to the next sheet
  const paperStyle = { width: size.w, minHeight: size.h, padding: margin, gap: PAPER_GAP }
  const papers = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(0)
  useLayoutEffect(() => {
    const height = papers.current?.offsetHeight ?? 0
    if (height !== tall) setTall(height)
  })
  return (
    <OnPaper.Provider value>
    <EagerSigils.Provider value>
    <div className="papers-box" style={scale !== 1 ? { width: size.w * scale, height: tall * scale } : undefined}>
      <div ref={papers} className={`papers ${inked ? 'ink' : ''}`} style={scale !== 1 ? { transform: `scale(${scale})`, transformOrigin: '0 0', width: size.w } : undefined}>
        <div className="paper-measure" aria-hidden>
          <div className="paper sheet" style={paperStyle}>
            <div ref={header}><SheetHeader sheet={sheet} look={look} /></div>
            <div className={bodyClass(look)} style={bodyStyle(look)} ref={measure}>
              {units.map((u) => <SheetUnit key={u.id} unit={u} look={look} detail={look.print_detail} />)}
            </div>
          </div>
        </div>
        {pages.map((page, i) => (
          <section key={i} className="paper sheet" style={paperStyle} aria-label={`Paper page ${i + 1} of ${pages.length}`}>
            {i === 0 ? <SheetHeader sheet={sheet} look={look} /> : (
              <div className="paper-running" style={{ height: RUNNING_H }}>
                <strong>{name}</strong><span>{labels[i]}</span><span className="paper-number">{i + 1} / {pages.length}</span>
              </div>
            )}
            <div className={bodyClass(look)} style={bodyStyle(look)}>
              {page.map((index) => units[index] && <SheetUnit key={units[index].id} unit={units[index]} look={look} detail={look.print_detail} />)}
            </div>
          </section>
        ))}
      </div>
    </div>
    </EagerSigils.Provider>
    </OnPaper.Provider>
  )
}

/**
 * Print / save as PDF: the sheet's paper pages over the whole window, with the paper size and ink choices, and the
 * browser's own print (its "Save as PDF" makes the file). While it's open, printing the window prints only the pages.
 */
export function SheetPrint({ sheet, onClose }: { sheet: Sheet; onClose: () => void }) {
  const look = lookOf(sheet)
  const [paper, setPaper] = useState<SheetLook['paper']>(look.paper)
  const [ink, setInk] = useState(look.ink_saver)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return createPortal(
    <div className="sheet-print-root" role="dialog" aria-label={`Print ${sheet.name ?? 'the sheet'}`}>
      <style>{`@page { size: ${PAPERS[paper].css}; margin: 0; }`}</style>
      <div className="print-bar">
        <strong>{sheet.name ?? '???'}</strong>
        <span className="muted small">as it prints</span>
        <span className="spacer" />
        <label className="print-option">Paper
          <select value={paper} aria-label="Paper size" onChange={(e) => setPaper(e.target.value as SheetLook['paper'])}>
            {Object.entries(PAPERS).map(([key, p]) => <option key={key} value={key}>{p.name}</option>)}
          </select>
        </label>
        <label className="check print-option"><input type="checkbox" checked={ink} onChange={(e) => setInk(e.target.checked)} /> Ink saver</label>
        <button className="primary" onClick={() => window.print()}>Print / Save as PDF</button>
        <button onClick={onClose}>Close</button>
      </div>
      <div className="print-scroll"><PrintPages sheet={sheet} paper={paper} ink={ink} /></div>
    </div>,
    document.body,
  )
}
