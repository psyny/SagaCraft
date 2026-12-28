/**
 * A control shows what the user just set, at once, while the server catches up (plan 115).
 *
 * Controls show a value that comes from the server. Without this, a change showed only when its answer came back:
 * a tick box stayed as it was for a moment, a slider's thumb went back to where it had been and then out again.
 * `useEcho(value)` gives the value to show and a setter: after the user sets something, that is what shows, until
 * the server's value says the same (the change arrived) or a few seconds pass (it was refused, or changed again by
 * someone else: the server's value shows again).
 *
 * `set(next, true)` keeps the user's value with no time limit: a slider being dragged, before it is let go.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export const ECHO_MS = 6000

const sameValue = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])))

export function useEcho<T>(value: T): [T, (next: T, keep?: boolean) => void, () => void] {
  const [mine, setMine] = useState<{ value: T; keep: boolean } | null>(null)
  const timer = useRef<number | null>(null)
  const stop = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null } }
  // The server says the same: nothing to hold any more
  const arrived = mine !== null && !mine.keep && sameValue(mine.value, value)
  useEffect(() => { if (arrived) { stop(); setMine(null) } }, [arrived])
  useEffect(() => stop, [])
  const set = useCallback((next: T, keep = false) => {
    stop()
    setMine({ value: next, keep })
    if (!keep) timer.current = window.setTimeout(() => { timer.current = null; setMine(null) }, ECHO_MS)
  }, [])
  const drop = useCallback(() => { stop(); setMine(null) }, [])
  return [mine !== null && !arrived ? mine.value : value, set, drop]
}

/** A slider on a server value: `[shown, move, commit]`. `move(v)` while it is dragged (nothing is sent), `commit()`
 *  when it is let go (pointer up, key up, blur): the value is saved once, and stays shown while it is. */
export function useEchoSlider<T>(value: T, onSave: (next: T) => void): [T, (next: T) => void, () => void] {
  const [shown, set, drop] = useEcho(value)
  const drag = useRef<{ value: T } | null>(null)
  const move = (next: T) => { drag.current = { value: next }; set(next, true) }
  const commit = () => {
    const moved = drag.current
    if (!moved) return
    drag.current = null
    if (sameValue(moved.value, value)) drop()
    else { set(moved.value); onSave(moved.value) }
  }
  return [shown, move, commit]
}
