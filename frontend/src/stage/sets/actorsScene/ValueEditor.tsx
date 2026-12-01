import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { parseValueInput, quickSteps, startsValue } from './layout'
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
 *
 * The field reads its text one of two ways. While it shows the value itself (as it opened, after − or +, or edited
 * in place) a sign is the value's own: "-3" is −3. Once typed over (the whole text selected, or an empty field) a
 * sign is a change: "-7" is 7 less than now.
 */
export default function ValueEditor({ attr, onCommit }: Props) {
  const current = Number((attr.type === 'counter' ? attr.current : attr.value) ?? 0)
  const max = attr.type === 'counter' ? attr.max : null
  const [text, setText] = useState(shown(current))
  const [reads, setReads] = useState<'value' | 'change'>('value')
  // Whether the next keystroke replaces the whole text (it opens selected)
  const whole = useRef(true)
  const typed = parseValueInput(text, current, reads === 'change')
  const pending = typed ?? current
  const { big, small } = quickSteps(current, max)
  // Ready to type into, with a mouse: focused once its popover shows (hidden while it's placed, it can't take focus
  // as it mounts). Not on touch screens: the keyboard would cover it, and − / + are what fingers want
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: fine)').matches) return
    const timer = window.setTimeout(() => field.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [])

  const step = (delta: number) => {
    setText(shown(pending + delta))
    setReads('value')
    whole.current = false
  }
  const commit = () => onCommit(Number.isFinite(pending) ? pending : current)
  const track = (e: SyntheticEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    whole.current = el.value === '' || (el.selectionStart === 0 && el.selectionEnd === el.value.length)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    track(e)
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
          ref={field}
          inputMode="decimal"
          className={`value-input ${typed === null && text.trim() && !startsValue(text) ? 'invalid' : ''}`}
          aria-label={attr.label}
          title={'A value ("15"), or a change from now ("+3", "-7"); "=-7" sets a negative value'}
          value={text}
          onFocus={(e) => { e.target.select(); whole.current = true }}
          onSelect={track}
          onPaste={track}
          onChange={(e) => {
            if (whole.current) setReads('change')
            whole.current = e.target.value === ''
            setText(e.target.value)
          }}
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
