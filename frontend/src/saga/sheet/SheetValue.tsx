import { createContext, useContext, type ReactNode } from 'react'
import type { ConditionsValue, DisplayValue } from '../../api/types'
import { Balls, Bar, Num, numberColor, percentOf } from '../../stage/sets/actorsScene/AttributeDisplays'
import ConditionChips, { type ChipsStyle } from '../conditions/ConditionChips'
import ValueMark from './ValueMark'

const DARK = '#1b1722' // what numbers sit on, outside bars (the dark theme's panels)

/** On paper a sheet is filled in by hand: a counter prints its maximum, with room to write the current value. */
export const OnPaper = createContext(false)

const isBar = (value: DisplayValue) => value.type === 'counter' && value.style === 'bar'
const NO_SLOTS = { left: false, right: false }
/** The sides on which the bars drawn together keep room for an icon. */
const Slots = createContext(NO_SLOTS)

/**
 * Values drawn in one stack (a card's, a tray's): a side where one of their bars has its icon is kept free on all
 * their bars, so the bars start and end together.
 */
export function MarkSlots({ values, children }: { values: readonly DisplayValue[]; children: ReactNode }) {
  const marked = values.filter((v) => isBar(v) && v.mark)
  const left = marked.some((v) => v.mark?.side !== 'right')
  const right = marked.some((v) => v.mark?.side === 'right')
  if (!left && !right) return <>{children}</>
  return <Slots.Provider value={{ left, right }}>{children}</Slots.Provider>
}

/**
 * The value itself, drawn in its value style and view style: bar, number or discrete for counters; text, yes/no
 * or a list otherwise. Used on cards and sheets. Its icon (plan 149) sits on one side. A bar takes all the room its
 * icon leaves (and the room the icons of the bars drawn with it need, `MarkSlots`); a number or discrete icons keep
 * the same room empty on the other side and stay in the middle.
 */
export function ValueBody({ value }: { value: DisplayValue }) {
  const paper = useContext(OnPaper)
  const slots = useContext(Slots)
  const mark = paper ? undefined : value.mark
  const body = plainBody(value, paper)
  if (body === null) return body
  if (isBar(value) && !paper) {
    const own = mark ? (mark.side === 'right' ? 'right' : 'left') : null
    const end = (side: 'left' | 'right') => (own === side && mark ? <ValueMark mark={mark} />
      : slots[side] ? <span className="value-mark blank" aria-hidden /> : null)
    const before = end('left')
    const after = end('right')
    if (!before && !after) return body
    return <span className={`value-marked style-bar ${before ? 'slot-left' : ''} ${after ? 'slot-right' : ''}`}>{before}{body}{after}</span>
  }
  if (!mark || (value.type === 'counter' && value.style === 'discrete')) return body
  const left = mark.side !== 'right'
  return (
    <span className={`value-marked style-${value.style}`}>
      <ValueMark mark={mark} blank={!left} />{body}<ValueMark mark={mark} blank={left} />
    </span>
  )
}

function plainBody(value: DisplayValue, paper: boolean) {
  const color = value.color ?? null
  // Plan 76: a creature's conditions (icons, names, or a list)
  if (value.key === '@conditions') {
    const conditions = value.value as ConditionsValue | null | undefined
    return conditions ? <ConditionChips value={conditions} style={String(value.style) as ChipsStyle} /> : null
  }
  if (value.type === 'counter') {
    if (paper && value.current !== undefined && value.max !== undefined && value.max !== null) {
      return <span className="attr-value paper-counter"><span className="paper-blank" aria-label="current, to write in" /> / {value.max}</span>
    }
    if (value.style === 'discrete' && value.level !== undefined) {
      const mark = value.mark
      const left = mark?.side !== 'right'
      return <Balls level={value.level} levels={value.levels ?? 4} icon={value.icon} color={color} gap={value.icon_gap}
        before={mark && <ValueMark mark={mark} blank={!left} />} after={mark && <ValueMark mark={mark} blank={left} />} />
    }
    const exact = value.current !== undefined
    if (value.style === 'bar' && (exact || value.percent !== undefined)) {
      return (
        <Bar current={value.current} max={exact ? value.max ?? 0 : undefined} min={value.min ?? 0} percent={value.percent} shown={value.value_shown}
          shape={value.bar} gradient={value.gradient} color={color} numbers={value.number_color} />
      )
    }
    // A counter's number: "23 / 31", "74%" or nothing (plan 57)
    if (value.value_shown === 'none') return null
    const text = numberColor(value.number_color, DARK) ?? color ?? undefined
    if (value.value_shown === 'percent' && (value.percent !== undefined || exact)) {
      const percent = value.percent ?? percentOf(value.current ?? 0, value.max ?? 0, value.min ?? 0)
      return <span className="attr-value" style={{ color: text }}><Num value={`${percent}%`} /></span>
    }
    if (exact) return <span className="attr-value" style={{ color: text }}><Num value={value.current} /> / {value.max}</span>
    return <span className="muted">?</span>
  }
  const raw = value.value
  // A list of archetypes where only a line fits (the header): their names
  const entries = (raw as { entries?: { name: string }[] } | null)?.entries
  if (Array.isArray(entries)) return <span className="sheet-text" style={{ color: color ?? undefined }}>{entries.map((e) => e.name).join(', ')}</span>
  if (raw === null || raw === undefined || raw === '') return <span className="muted">{value.key === '@name' ? '???' : '—'}</span>
  if (Array.isArray(raw)) {
    if (!raw.length) return <span className="muted">none</span>
    return (
      <span className="chips">
        {raw.map((item, i) => <span key={i} className="chip" style={color ? { borderColor: color } : undefined}>{String(item)}</span>)}
      </span>
    )
  }
  if (typeof raw === 'boolean') return <span style={{ color: color ?? undefined }}>{raw ? 'Yes' : 'No'}</span>
  if (typeof raw === 'number') {
    const text = numberColor(value.number_color, DARK) ?? color ?? undefined
    return <span className="attr-value" style={{ color: text }}><Num value={raw} /></span>
  }
  return <span className="sheet-text" style={{ color: color ?? undefined }}>{String(raw)}</span>
}

/** Clicking a value to change it (a sheet drawn as a Stage card): numbers and counters. */
export type ValueClick = (value: DisplayValue, element: HTMLElement) => void
const changeable = (value: DisplayValue) => value.changeable ?? (value.type === 'counter' || value.type === 'number')
/** Plan 76: a value its conditions change: an arrow by it (the breakdown on hover). */
export function ModMark({ value }: { value: DisplayValue }) {
  if (!value.mod || value.mod.dir === 'same') return null
  return <span className={`mod-mark ${value.mod.dir}`} aria-label={value.mod.text}>{value.mod.dir === 'up' ? '▲' : '▼'}</span>
}

/** A labelled value on a sheet (the label only when the template shows it). `big`: the sheet's header. `wide`: it takes
 * the page's whole width. `onClick`: numbers and counters can be clicked (to change them). */
export default function SheetValue({ value, big = false, wide = false, cell, onClick }: {
  value: DisplayValue; big?: boolean; wide?: boolean; onClick?: ValueClick
  /** In a block (plan 118): `main`, a stat block's big value (no name: the block's is over it); `cell`, another of a block's values. */
  cell?: 'main' | 'cell'
}) {
  const click = onClick && changeable(value) ? onClick : undefined
  return (
    <div className={`sheet-value ${big ? 'big' : ''} ${wide ? 'wide' : ''} ${cell ? `in-block ${cell}` : ''} type-${value.type} ${click ? 'clickable' : ''} ${click && value.rollable ? 'rollable' : ''} ${value.mod ? `mod-${value.mod.dir}` : ''} ${value.key === '@conditions' ? 'conditions' : ''}`}
      title={value.mod?.text ?? (click && value.rollable ? `Roll ${value.label}` : undefined)}
      onPointerDown={click ? (e) => e.stopPropagation() : undefined}
      onClick={click ? (e) => { e.stopPropagation(); click(value, e.currentTarget) } : undefined}>
      {value.show_label !== false && value.key !== '@conditions' && cell !== 'main' && <div className="sheet-label">{value.label}<ModMark value={value} /></div>}
      <div className="sheet-body"><ValueBody value={value} /></div>
    </div>
  )
}
