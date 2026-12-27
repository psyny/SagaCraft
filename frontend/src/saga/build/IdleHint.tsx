/**
 * The guided builder's nudge: after ten seconds without a click, a key or a scroll, a red arrow points at what to do
 * next on the step: what's still to choose there, or Next (Done on the last step) once the step is complete. Any
 * activity takes it away and starts the wait again. It never catches a click.
 */
import { useEffect, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

export const IDLE_MS = 10_000

/** What's still to do on a step, in the order a reader meets it: the first one found is pointed at. */
const TO_DO = [
  '.build-rolls button.primary:not(:disabled)', // roll the scores
  '.build-roll-set:not(.on):not(:disabled)', // pick a rolled set
  '.build-take:not(.on):not(:disabled)', // tick an option
  '.build-stepper button:last-child:not(:disabled)', // a first level
]

/** Pure but for the page: the thing on the step to point at (null: nothing found). */
export function hintTarget(root: HTMLElement): HTMLElement | null {
  // How its scores are generated: a row of ways with none picked
  const ways = [...root.querySelectorAll<HTMLElement>('.chips')].find((row) => !row.querySelector('.chip.on'))?.querySelector<HTMLElement>('.chip:not(:disabled)')
  if (ways) return ways
  const empty = [...root.querySelectorAll<HTMLSelectElement | HTMLInputElement>('.build-score select, .build-score input')].find((field) => !field.disabled && !field.value)
  if (empty) return empty
  for (const selector of TO_DO) {
    const found = root.querySelector<HTMLElement>(selector)
    if (found) return found
  }
  return [...root.querySelectorAll<HTMLInputElement>('input[type=text], input:not([type])')].find((field) => !field.disabled && !field.value) ?? null
}

interface Props {
  /** The step's content. */
  root: RefObject<HTMLElement | null>
  /** Where Next (or Done) is. */
  walk: HTMLElement | null
  /** The step has nothing left to choose: the arrow points at Next. */
  complete: boolean
  /** Changes with the step shown: the wait starts again. */
  step: string
}

export default function IdleHint({ root, walk, complete, step }: Props) {
  const [idle, setIdle] = useState(false)
  const [at, setAt] = useState<{ x: number; y: number; words: string; down: boolean } | null>(null)
  useEffect(() => {
    let timer = 0
    const wait = () => { window.clearTimeout(timer); setIdle(false); timer = window.setTimeout(() => setIdle(true), IDLE_MS) }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    for (const name of events) window.addEventListener(name, wait, { capture: true, passive: true })
    wait()
    return () => { window.clearTimeout(timer); for (const name of events) window.removeEventListener(name, wait, { capture: true }) }
  }, [step, complete])
  useEffect(() => {
    if (!idle) { setAt(null); return }
    const next = walk?.querySelector<HTMLElement>('button.primary:not(:disabled)') ?? null
    const target = complete ? next : (root.current && hintTarget(root.current)) ?? next
    if (!target) return
    target.scrollIntoView?.({ block: 'nearest' })
    const place = () => {
      const box = target.getBoundingClientRect()
      // Next sits in a row of buttons: the arrow comes down on it. Anything else: from its left
      setAt(target === next ? { x: box.left + box.width / 2, y: box.top, words: 'Go on', down: true }
        : { x: box.left, y: box.top + box.height / 2, words: 'Choose here', down: false })
    }
    place()
    const timer = window.setInterval(place, 300) // (the page may scroll or lay out again under it)
    return () => window.clearInterval(timer)
  }, [idle, complete, root, walk])
  if (!at) return null
  return createPortal(
    <div className={`build-hint ${at.down ? 'down' : ''}`} style={{ left: at.x, top: at.y }} aria-hidden>
      <span className="build-hint-words">{at.words}</span><span className="build-hint-arrow">➜</span>
    </div>, document.body)
}
