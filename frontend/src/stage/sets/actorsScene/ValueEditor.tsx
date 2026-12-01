import { useState, type KeyboardEvent } from 'react'
import { parseValueInput, quickSteps } from './layout'
import type { CardAttribute } from './types'

interface Props {
  attr: CardAttribute
  onCommit: (value: number) => void
}

/** A number as shown in the field (no float noise: 0.1 + 0.2 is 0.3). */
const shown = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * The quick value editor (cards, sheets; plan 89): the value it will have, big in the middle and typed into directly
 * ("15"; "+3" or "-7" from the value now); − and + around it change it (big steps on the outside, scaled to the
 * value); under it, what it was and the change. OK or Enter applies; Escape closes (the popover's).
 */
export default function ValueEditor({ attr, onCommit }: Props) {
  const current = Number((attr.type === 'counter' ? attr.current : attr.value) ?? 0)
  const max = attr.type === 'counter' ? attr.max : null
  const [text, setText] = useState(shown(current))
  const typed = parseValueInput(text, current)
  const pending = typed ?? current
  const { big, small } = quickSteps(current, max)

  const step = (delta: number) => setText(shown(pending + delta))
  const commit = () => onCommit(Number.isFinite(pending) ? pending : current)
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    if (e.key === 'ArrowUp') { e.preventDefault(); step(e.shiftKey && big ? big : small) }
    if (e.key === 'ArrowDown') { e.preventDefault(); step(-(e.shiftKey && big ? big : small)) }
  }
  const diff = Math.round((pending - current) * 1000) / 1000

  return (
    <div className="value-editor">
      <div className="value-editor-head">
        <strong>{attr.label}</strong>
        {max !== null && max !== undefined && <span className="muted small">of {max}</span>}
      </div>
      <div className="value-dial">
        {big !== null && <button type="button" className="value-step" onClick={() => step(-big)} aria-label={`Minus ${big}`}>−{big}</button>}
        <button type="button" className="value-step" onClick={() => step(-small)} aria-label={`Minus ${small}`}>−{small === 1 ? '' : small}</button>
        <input
          autoFocus
          inputMode="decimal"
          className={`value-input ${typed === null && text.trim() ? 'invalid' : ''}`}
          aria-label={attr.label}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />
        <button type="button" className="value-step" onClick={() => step(small)} aria-label={`Plus ${small}`}>+{small === 1 ? '' : small}</button>
        {big !== null && <button type="button" className="value-step" onClick={() => step(big)} aria-label={`Plus ${big}`}>+{big}</button>}
      </div>
      <div className="value-was muted small" aria-live="polite">
        {diff === 0 ? `Now ${shown(current)}` : <>Was {shown(current)} · <b className={diff < 0 ? 'down' : 'up'}>{diff > 0 ? '+' : ''}{shown(diff)}</b></>}
      </div>
      <button type="button" className="primary value-ok" onClick={commit}>OK</button>
    </div>
  )
}
