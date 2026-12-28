/**
 * What the DM just dropped stays where it was dropped while the server catches up (plan 114).
 *
 * A drag shows at once and is sent to the server; until the answer to the *last* change of a thing is back, the
 * screen shows the thing where it was last dropped, not where the server still has it. Changes are sent one after
 * the other, in the order they were made, so the last answer is the final state and nothing jumps back and forth
 * when the DM drags again before the first answer.
 */
import { useCallback, useRef, useState } from 'react'

const NONE = new Map<number, never>() as ReadonlyMap<number, never>

export function useHeld<T>(): [ReadonlyMap<number, T>, (entries: [number, T][], send: () => Promise<unknown>) => void] {
  const [held, setHeld] = useState<ReadonlyMap<number, T>>(NONE)
  const waiting = useRef(new Map<number, number>()) // per id: changes sent and not answered yet
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const hold = useCallback((entries: [number, T][], send: () => Promise<unknown>) => {
    setHeld((now) => new Map([...now, ...entries]))
    for (const [id] of entries) waiting.current.set(id, (waiting.current.get(id) ?? 0) + 1)
    const done = () => {
      const free: number[] = []
      for (const [id] of entries) {
        const left = (waiting.current.get(id) ?? 1) - 1
        if (left > 0) waiting.current.set(id, left)
        else { waiting.current.delete(id); free.push(id) }
      }
      if (free.length) setHeld((now) => { const next = new Map(now); free.forEach((id) => next.delete(id)); return next.size ? next : NONE })
    }
    queue.current = queue.current.then(send, send).then(done, done)
  }, [])

  return [held, hold]
}
