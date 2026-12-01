/**
 * A creature's conditions (plan 76, the @conditions element): icons (chips with a level or time badge), names, or a
 * list (sheets). A chip opens its tray: the description, the source, parameters and time left; the DM's ✕, −/+ time,
 * −/+ level and ⋯ (a note, hidden, an ad-hoc one into the template).
 */
import { useState, type ReactNode, type SyntheticEvent } from 'react'
import { api } from '../../api'
import type { ConditionChip, ConditionsValue, CreatureRef } from '../../api/types'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import { useOptionalSaga } from '../SagaContext'
import { badgeOf, conditionsChanged, lookOf, timeOf, type IconLook } from './conditions'
import ShapeGlyph from './ShapeGlyph'
import { shapeOf } from './shapes'

export type ChipsStyle = 'icons' | 'names' | 'list'

/** Clicks in a chip (or its tray, a portal that React still bubbles through) stay there: not the card's menu. */
const stop = (e: SyntheticEvent) => e.stopPropagation()
const guard = { onPointerDown: stop, onPointerUp: stop, onClick: stop }

/** A condition's icon: its letter or its shape (plan 91) on its background, in its details colour (the border, the
 *  shape); an applied one's badge (its level, or its time left). */
export function ChipIcon({ chip, size = 'm' }: { chip: IconLook | ConditionChip; size?: 's' | 'm' | 'l' }) {
  const badge = 'id' in chip ? badgeOf(chip as ConditionChip) : null
  const look = lookOf(chip)
  const shape = shapeOf(look.shape)
  return (
    <span className={`cond-icon size-${size} ${chip.hidden ? 'hidden' : ''}`}
      style={{ '--cond': look.color, '--cond-bg': look.background, '--cond-letter': look.letter } as React.CSSProperties}>
      {shape ? <ShapeGlyph shape={shape} color={look.color} className="cond-shape" /> : <span className="cond-glyph">{chip.icon}</span>}
      {badge && <span className="cond-badge">{badge}</span>}
    </span>
  )
}

export default function ConditionChips({ value, style = 'icons' }: { value: ConditionsValue; style?: ChipsStyle }) {
  const [open, setOpen] = useState<{ id: string; anchor: Anchor } | null>(null)
  const chips = value.chips ?? []
  if (!chips.length) return style === 'list' ? <span className="muted small">No conditions</span> : null
  const opened = open ? chips.find((c) => c.id === open.id) : undefined
  const pick = (chip: ConditionChip, e: React.MouseEvent) => {
    e.stopPropagation()
    setOpen(open?.id === chip.id ? null : { id: chip.id, anchor: anchorOf(e.currentTarget) })
  }
  let body: ReactNode
  if (style === 'list') {
    body = (
      <ul className="cond-list">
        {chips.map((chip) => (
          <li key={chip.id}>
            <button type="button" className="cond-row" onClick={(e) => pick(chip, e)} {...{ onPointerDown: stop, onPointerUp: stop }}>
              <ChipIcon chip={chip} size="s" />
              <span className="cond-name">{chip.name}{chip.levels > 1 ? ` ${chip.level}` : ''}</span>
              <span className="muted small">{timeOf(chip)}{chip.source ? ` · ${chip.source}` : ''}</span>
            </button>
          </li>
        ))}
      </ul>
    )
  } else {
    body = (
      <span className={`cond-chips style-${style}`}>
        {chips.map((chip) => (
          <button key={chip.id} type="button" className={`cond-chip ${chip.hidden ? 'hidden' : ''}`} title={`${chip.name} · ${timeOf(chip)}`}
            aria-label={chip.name} onClick={(e) => pick(chip, e)} onPointerDown={stop} onPointerUp={stop}>
            <ChipIcon chip={chip} size="s" />
            {style === 'names' && <span className="cond-name">{chip.name}</span>}
          </button>
        ))}
      </span>
    )
  }
  return (
    <>
      {body}
      {open && opened && (
        <Popover anchor={open.anchor} onClose={() => setOpen(null)} className="cond-tray-pop">
          <div {...guard}><ChipTray chip={opened} creature={value.creature} onDone={() => setOpen(null)} /></div>
        </Popover>
      )}
    </>
  )
}

/** One condition on one creature: what it is; the DM's controls. */
export function ChipTray({ chip, creature, onDone }: { chip: ConditionChip; creature: CreatureRef; onDone: () => void }) {
  const saga = useOptionalSaga()
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const admin = Boolean(saga?.isAdmin)
  const run = (call: () => Promise<unknown>, close = false) => {
    setError('')
    call().then(() => { conditionsChanged(); if (close) onDone() }, (e: Error) => setError(e.message))
  }
  const change = (changes: Parameters<typeof api.changeCondition>[3], close = false) =>
    saga && run(() => api.changeCondition(saga.sagaId, creature, chip.id, changes), close)
  const timed = chip.rounds !== null || chip.turns !== null
  return (
    <div className="cond-tray">
      <div className="cond-tray-head">
        <ChipIcon chip={chip} size="l" />
        <div>
          <div className="cond-tray-name">{chip.name}{chip.levels > 1 ? ` · level ${chip.level} of ${chip.levels}` : ''}</div>
          <div className="muted small">{timeOf(chip)}{chip.source ? ` · from ${chip.source}` : ''}</div>
        </div>
      </div>
      {chip.description && <p className="cond-desc">{chip.description}</p>}
      {chip.params.length > 0 && (
        <div className="cond-params">{chip.params.map((p) => <span key={p.name} className="chip">{p.name}: {String(p.value)}</span>)}</div>
      )}
      {admin && chip.note && <p className="muted small">Note: {chip.note}</p>}
      {admin && (chip.hidden || chip.dm_only) && <p className="muted small">{chip.hidden ? 'Hidden from players' : 'The DM’s only'}</p>}
      {admin && saga && (
        <div className="cond-tray-controls">
          <span className="cond-stepper" title={timed ? 'Its time' : 'Give it a time (rounds)'}>
            <button type="button" disabled={!timed} onClick={() => change({ time: -1 })} aria-label="Less time">−</button>
            <span>⏱</span>
            <button type="button" onClick={() => change({ time: 1 })} aria-label="More time">+</button>
          </span>
          {chip.levels > 1 && (
            <span className="cond-stepper" title="Its level">
              <button type="button" onClick={() => change({ level: -1 }, chip.level <= 1)} aria-label="A level less">−</button>
              <span>Lv {chip.level}</span>
              <button type="button" disabled={chip.level >= chip.levels} onClick={() => change({ level: 1 })} aria-label="A level more">+</button>
            </span>
          )}
          <button type="button" className={`small ${more ? 'on' : ''}`} onClick={() => setMore(!more)} aria-label="More options">⋯</button>
          <button type="button" className="small danger" onClick={() => run(() => api.removeCondition(saga.sagaId, creature, chip.id), true)}>✕ Take off</button>
        </div>
      )}
      {admin && saga && more && (
        <div className="cond-more">
          <label className="field">
            <span className="field-label">Note</span>
            <input defaultValue={chip.note ?? ''} placeholder="Only the DM reads it" maxLength={300}
              onBlur={(e) => e.target.value !== (chip.note ?? '') && change({ note: e.target.value })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={Boolean(chip.hidden)} onChange={(e) => change({ hidden: e.target.checked })} /> Hidden from players
          </label>
          {chip.ad_hoc && (
            <button type="button" className="small" onClick={() => run(() => api.conditionToTemplate(saga.sagaId, creature, chip.id))}>
              ＋ Add “{chip.name}” to the template
            </button>
          )}
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
