/**
 * The spotlight on the rolled dice (plan 107): the Stage goes darker and pools of light stay around the dice lying on
 * this screen, so nobody has to look for them. It is drawn over the Stage's Sets and under its controls (the Set bar,
 * the toolbars), never catches a click, fades in and out, and follows the dice and the Stage's view while it's on.
 * With no rolled dice on this screen, nothing shows.
 */
import { useEffect, useState, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Spot } from '../../../dice/DiceScene'

/** Pure: dice close to each other share one pool (circles nearer than `gap` become the circle around both). */
export function pools(spots: Spot[], gap: number): Spot[] {
  const out = spots.map((s): Spot => [...s])
  for (let merged = true; merged;) {
    merged = false
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length && !merged; j++) {
        const [ax, ay, ar] = out[i], [bx, by, br] = out[j]
        const d = Math.hypot(bx - ax, by - ay)
        if (d >= ar + br + gap) continue
        if (d + br <= ar) out.splice(j, 1) // one inside the other: the bigger stays
        else if (d + ar <= br) out.splice(i, 1)
        else {
          const r = (d + ar + br) / 2
          const k = (r - ar) / d
          out[i] = [ax + (bx - ax) * k, ay + (by - ay) * k, r]
          out.splice(j, 1)
        }
        merged = true
      }
    }
  }
  return out
}

/** The Stage's screen and the pools on it, in the Stage's own px (the world the Sets are laid out in). */
interface Shape { host: Element; x: number; y: number; w: number; h: number; pools: Spot[] }

interface Props {
  on: boolean
  /** The Dice roller's box: the dice's places are counted from its top left. */
  anchor: MutableRefObject<HTMLElement | null>
  spots: MutableRefObject<(() => Spot[]) | null>
  /** Unique on the page (the Set's id). */
  id: number
}

const FADE = 500 // ms, the same as the CSS transition

export default function Spotlight({ on, anchor, spots, id }: Props) {
  const [mounted, setMounted] = useState(false)
  const [lit, setLit] = useState(false)
  const [shape, setShape] = useState<Shape | null>(null)
  useEffect(() => {
    if (on) { setMounted(true); return }
    setLit(false)
    const timer = window.setTimeout(() => setMounted(false), FADE)
    return () => window.clearTimeout(timer)
  }, [on])
  useEffect(() => {
    if (!on) return
    let raf = 0, last = ''
    const measure = () => {
      raf = requestAnimationFrame(measure)
      const box = anchor.current
      const canvas = box?.closest('.stage-canvas')
      const world = canvas?.querySelector(':scope > .stage-world')
      if (!box || !canvas || !world) return
      const c = canvas.getBoundingClientRect(), o = world.getBoundingClientRect(), a = box.getBoundingClientRect()
      const k = box.offsetWidth ? a.width / box.offsetWidth || 1 : 1 // screen px per Stage px (its zoom)
      const x = (c.left - o.left) / k, y = (c.top - o.top) / k
      const found = pools((spots.current?.() ?? []).map(([sx, sy, r]): Spot => [(a.left - o.left) / k + sx - x, (a.top - o.top) / k + sy - y, r]), 12)
      const next: Shape = { host: world, x, y, w: c.width / k, h: c.height / k, pools: found }
      const key = [next.x, next.y, next.w, next.h, ...found.flat()].map(Math.round).join(',')
      if (key !== last) { last = key; setShape(next) }
      setLit(true) // after its first frame in the page: it fades in
    }
    raf = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(raf)
  }, [on, anchor, spots])

  if (!mounted || !shape || !shape.pools.length) return null
  const light = `dice-spot-light-${id}`, ring = `dice-spot-ring-${id}`, mask = `dice-spot-mask-${id}`
  return createPortal(
    <svg className={`dice-spotlight ${lit ? 'lit' : ''}`} aria-hidden style={{ left: shape.x, top: shape.y, width: shape.w, height: shape.h }}>
      <defs>
        <radialGradient id={light}>
          <stop offset="0" stopColor="#000" />
          <stop offset="0.55" stopColor="#000" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ring}>
          <stop offset="0.6" stopColor="#ffdf9a" stopOpacity="0" />
          <stop offset="0.74" stopColor="#ffdf9a" stopOpacity="0.3" />
          <stop offset="0.9" stopColor="#ffdf9a" stopOpacity="0" />
        </radialGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x={0} y={0} width={shape.w} height={shape.h}>
          <rect width={shape.w} height={shape.h} fill="#fff" />
          {shape.pools.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r * 1.5} fill={`url(#${light})`} />)}
        </mask>
      </defs>
      <rect width={shape.w} height={shape.h} fill="rgba(6, 4, 10, 0.55)" mask={`url(#${mask})`} />
      {shape.pools.map(([x, y, r], i) => <circle key={i} className="dice-spot-ring" cx={x} cy={y} r={r * 1.5} fill={`url(#${ring})`} />)}
    </svg>,
    shape.host,
  )
}
