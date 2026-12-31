/**
 * Action effects (plan 141): plays one effect over the boxes it is given (a character's card each), all on one
 * canvas, each with its own variation and colours; then says it is done. It never catches clicks.
 */
import { useEffect, useRef } from 'react'
import { actionRenderer, type ActionRenderer, type Box } from './renderer'
import { resolve, type PlayEffect, type Tints } from './resolve'

export interface PlayTarget { box: Box; tints: Tints; seed: number }

/** Canvas pixels per CSS pixel: sharp enough, never a huge canvas. */
export const scaleFor = (width: number, height: number, ratio: number) =>
  Math.max(0.25, Math.min(ratio || 1, 1.5, 2048 / Math.max(1, width, height)))

export default function ActionEffectPlayer({ effect, targets, width, height, playId, onDone }: {
  effect: PlayEffect | null
  targets: PlayTarget[]
  width: number
  height: number
  /** A new value starts the effect again. */
  playId: number | string
  onDone?: (playId: number | string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ActionRenderer | null | undefined>(undefined)
  const done = useRef(onDone)
  done.current = onDone
  const live = useRef({ effect, targets })
  live.current = { effect, targets }

  // Its WebGL context is given back once the canvas has really gone (a context given back can't be had again, and
  // React's development mode runs this clean-up on a canvas that stays)
  useEffect(() => {
    const element = canvas.current
    return () => {
      window.setTimeout(() => {
        if (element?.isConnected) return
        renderer.current?.dispose()
        renderer.current = undefined
      }, 0)
    }
  }, [])

  useEffect(() => {
    const { effect: playing, targets: on } = live.current
    if (!playing || !on.length || !canvas.current) return
    if (renderer.current === undefined) renderer.current = actionRenderer(canvas.current)
    const draws = renderer.current
    const plays = on.map((target) => ({ box: target.box, play: resolve(playing, target.seed, target.tints) }))
    const total = Math.max(...plays.map((p) => p.play.seconds))
    const started = performance.now()
    let frame = 0
    let ended = false
    const scale = scaleFor(width, height, window.devicePixelRatio)
    const end = () => {
      if (ended) return
      ended = true
      draws?.draw([], scale)
      done.current?.(playId)
    }
    // Without WebGL nothing is drawn: the play still takes its time, so what shows with it (a name) is read
    const timer = window.setTimeout(end, total * 1000 + 400)
    const tick = () => {
      const elapsed = (performance.now() - started) / 1000
      if (elapsed >= total) return end()
      draws?.draw(plays.map((p) => ({ ...p, elapsed })), scale)
      frame = requestAnimationFrame(tick)
    }
    if (draws) frame = requestAnimationFrame(tick)
    return () => {
      ended = true
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      draws?.draw([], scale)
    }
  }, [playId, width, height]) // eslint-disable-line react-hooks/exhaustive-deps

  const scale = scaleFor(width, height, typeof window === 'undefined' ? 1 : window.devicePixelRatio)
  return <canvas ref={canvas} className="action-effect-canvas" aria-hidden width={Math.round(width * scale)} height={Math.round(height * scale)}
    style={{ width, height }} />
}
