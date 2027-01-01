/**
 * The spotlight on the rolled dice (plans 107, 146), in the mode the DM set: "names": the name of whoever rolled
 * each pool of dice, by one of them and clear of the dice and of the other names, so nobody has to look for them;
 * a die whose character has a card on the Stage is tied to the card instead, with no name (plan 148);
 * a line ties each die to its name, in the roller's colour with its outline, cut around the dice and the names so it
 * never crosses them; "ring": and a ring of light around the dice lying on this screen; "full": and the Stage dark under the dice (every
 * other Set darkens, the dice stay bright: the Dice roller is lifted over the dark while it's on). It is drawn over
 * the Stage's Sets and under its controls (the Set bar, the toolbars), never catches a click, fades in and out, and
 * follows the dice and the Stage's view while it's on. With no rolled dice on this screen, nothing shows.
 */
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import { nameOutline } from '../../../color/theory'
import type { Spot } from '../../../dice/DiceScene'
import type { SpotMode } from './types'

/** Pure: dice close to each other share one pool (circles nearer than `gap` become the circle around both). */
export function pools(spots: Spot[], gap: number): Spot[] {
  const out = spots.map(([x, y, r]): Spot => [x, y, r])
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

/** A roller's name in a pool: `x` its middle, `y` its top. */
export interface Label { key: string; name: string; color: string; x: number; y: number; size: number; /** The dice it names. */ dice: Spot[] }
interface Box { x: number; y: number; w: number; h: number }

const boxesMeet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const boxMeetsDie = (b: Box, [cx, cy, r]: Spot) =>
  Math.hypot(cx - Math.max(b.x, Math.min(cx, b.x + b.w)), cy - Math.max(b.y, Math.min(cy, b.y + b.h))) < r * 0.9

/**
 * Pure: where the names go. One name per roller in each pool (its dice are together: one name says whose they are),
 * by one of that roller's dice there: under it when that's free, else over it or beside it, else a little farther,
 * never on a die nor on another name while there's room, and inside the screen (`w` x `h`).
 */
export function placeNames(dice: Spot[], found: Spot[], names: Map<number, { name: string; color: string }>, w = Infinity, h = Infinity): Label[] {
  const groups = new Map<string, { name: string; color: string; dice: Spot[] }>()
  for (const die of dice) {
    const who = die[3] === undefined ? undefined : names.get(die[3])
    if (!who) continue
    let pool = 0, near = Infinity
    found.forEach(([px, py, pr], i) => { const d = Math.hypot(die[0] - px, die[1] - py) - pr; if (d < near) { near = d; pool = i } })
    const key = `${pool}|${who.name}|${who.color}`
    const group = groups.get(key) ?? { ...who, dice: [] }
    group.dice.push(die)
    groups.set(key, group)
  }
  const placed: Box[] = []
  const out: Label[] = []
  for (const [key, group] of groups) {
    const size = Math.max(11, group.dice[0][2] * 0.36)
    const bw = group.name.length * size * 0.6 + 8, bh = size * 1.25
    // The lowest die first: a name under it has nothing of its own pool below
    const own = [...group.dice].sort((a, b) => b[1] - a[1])
    let best: Box | null = null, bestCost = Infinity
    search: for (let far = 0; far < 4; far++) {
      for (let side = 0; side < 4; side++) {
        for (const [x, y, r] of own) {
          const reach = r * 0.95 + far * bh * 0.8
          const box: Box = side === 0 ? { x: x - bw / 2, y: y + reach, w: bw, h: bh } : side === 1 ? { x: x - bw / 2, y: y - reach - bh, w: bw, h: bh }
            : side === 2 ? { x: x + reach, y: y - bh / 2, w: bw, h: bh } : { x: x - reach - bw, y: y - bh / 2, w: bw, h: bh }
          const cost = dice.filter((d) => boxMeetsDie(box, d)).length + placed.filter((p) => boxesMeet(box, p)).length * 2
            + (box.x < 0 || box.y < 0 || box.x + bw > w || box.y + bh > h ? 3 : 0)
          if (cost < bestCost) { best = box; bestCost = cost }
          if (!cost) break search
        }
      }
    }
    if (!best) continue
    placed.push(best)
    out.push({ key, name: group.name, color: group.color, x: best.x + bw / 2, y: best.y + size * 0.125, size, dice: group.dice })
  }
  return out
}


let pen: CanvasRenderingContext2D | null | undefined
/** How wide a name is drawn (px), in the page's font; an estimate where text can't be measured. */
function textWidth(name: string, size: number, host: Element): number {
  if (pen === undefined) { try { pen = document.createElement('canvas').getContext('2d') } catch { pen = null } }
  if (!pen) return name.length * size * 0.6
  pen.font = `700 ${size}px ${getComputedStyle(host).fontFamily}`
  return pen.measureText(name).width || name.length * size * 0.6
}

/** The Stage's screen and the pools on it, in the Stage's own px (the world the Sets are laid out in). */
interface Shape { host: Element; x: number; y: number; w: number; h: number; pools: Spot[]; dice: Spot[]; cards: Map<number, Box> }

interface Props {
  /** There are rolled dice to mark, and the mode isn't "off". */
  on: boolean
  mode: SpotMode
  /** The Dice roller's box: the dice's places are counted from its top left. */
  anchor: MutableRefObject<HTMLElement | null>
  spots: MutableRefObject<(() => Spot[]) | null>
  /** Unique on the page (the Set's id). */
  id: number
  /** Who rolled each die (by the die's id): their name by their dice, in their colour. */
  names?: Map<number, { name: string; color: string }>
  /** Plan 148: where a die's character has its card on the page (its box on the screen; null: none): the die is
   *  tied to the card, and its roller isn't named. */
  cardOf?: (dieId: number) => DOMRect | null
}

const FADE = 500 // ms, the same as the CSS transition

export default function Spotlight({ on, mode, anchor, spots, id, names, cardOf }: Props) {
  const cardOfRef = useRef(cardOf)
  cardOfRef.current = cardOf
  const [mounted, setMounted] = useState(false)
  const [lit, setLit] = useState(false)
  const [shape, setShape] = useState<Shape | null>(null)
  useEffect(() => {
    if (on) { setMounted(true); return }
    setLit(false)
    const timer = window.setTimeout(() => setMounted(false), FADE)
    return () => window.clearTimeout(timer)
  }, [on])
  // The dark goes under the dice: the Dice roller's own Set comes over it (and loses its panel) while it's on
  const dark = on && mode === 'full'
  useEffect(() => {
    const set = dark ? anchor.current?.closest('.stage-set') : null
    set?.classList.add('spot-lit')
    return () => set?.classList.remove('spot-lit')
  }, [dark, anchor])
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
      const dice = (spots.current?.() ?? []).map(([sx, sy, r, die, body]): Spot => [(a.left - o.left) / k + sx - x, (a.top - o.top) / k + sy - y, r, die, body])
      const found = pools(dice, 12)
      const cards = new Map<number, Box>()
      for (const die of dice) {
        const r = die[3] === undefined ? null : cardOfRef.current?.(die[3])
        if (r) cards.set(die[3]!, { x: (r.left - o.left) / k - x, y: (r.top - o.top) / k - y, w: r.width / k, h: r.height / k })
      }
      const next: Shape = { host: world, x, y, w: c.width / k, h: c.height / k, pools: found, dice, cards }
      const key = [next.x, next.y, next.w, next.h, ...dice.flat(), ...[...cards.values()].flatMap((b) => [b.x, b.y, b.w, b.h])].map((n) => Math.round(n ?? 0)).join(',')
      if (key !== last) { last = key; setShape(next) }
      setLit(true) // after its first frame in the page: it fades in
    }
    raf = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(raf)
  }, [on, anchor, spots])

  if (!mounted || !shape || !shape.pools.length) return null
  const ring = `dice-spot-ring-${id}`
  const cut = `dice-spot-cut-${id}`
  // A die whose character has a card is tied to the card; the others to their roller's name
  const named = names ? new Map([...names].filter(([die]) => !shape.cards.has(die))) : undefined
  const labels = named ? placeNames(shape.dice, shape.pools, named, shape.w, shape.h) : []
  const carded = shape.dice.filter((d) => d[3] !== undefined && shape.cards.has(d[3]) && names?.has(d[3]))
  const boxes = [...new Map([...shape.cards.values()].map((b) => [`${Math.round(b.x)},${Math.round(b.y)}`, b])).values()]
  const place = { left: shape.x, top: shape.y, width: shape.w, height: shape.h }
  return createPortal(
    <>
    <svg className={`dice-spotlight dark ${lit && mode === 'full' ? 'lit' : ''}`} aria-hidden style={place}>
      <rect width={shape.w} height={shape.h} fill="rgba(6, 4, 10, 0.8)" />
    </svg>
    <svg className={`dice-spotlight ${lit ? 'lit' : ''}`} aria-hidden style={place}>
      <defs>
        <radialGradient id={ring}>
          <stop offset="0.6" stopColor="#ffdf9a" stopOpacity="0" />
          <stop offset="0.74" stopColor="#ffdf9a" stopOpacity="0.3" />
          <stop offset="0.9" stopColor="#ffdf9a" stopOpacity="0" />
        </radialGradient>
        {/* Where the lines aren't drawn: a circle around each die, a tight box around each name, the cards */}
        <mask id={cut} maskUnits="userSpaceOnUse" x={0} y={0} width={shape.w} height={shape.h}>
          <rect width={shape.w} height={shape.h} fill="#fff" />
          {shape.dice.map(([x, y, r, , body], i) => <circle key={i} cx={x} cy={y} r={body ?? r * 0.6} fill="#000" />)}
          {labels.map((l) => {
            const w = textWidth(l.name, l.size, shape.host) + 6
            return <rect key={l.key} x={l.x - w / 2} y={l.y - l.size * 0.125} width={w} height={l.size * 1.25} rx={3} fill="#000" />
          })}
          {boxes.map((b, i) => <rect key={`c${i}`} x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill="#000" />)}
        </mask>
      </defs>
      <g mask={`url(#${cut})`} className="dice-spot-lines">
        {labels.flatMap((l) => l.dice.map(([x, y], i) => (
          <g key={`${l.key}/${i}`}>
            <line x1={x} y1={y} x2={l.x} y2={l.y + l.size * 0.5} stroke={nameOutline(l.color)} strokeWidth={3} />
            <line x1={x} y1={y} x2={l.x} y2={l.y + l.size * 0.5} stroke={l.color} strokeWidth={1} />
          </g>
        )))}
        {carded.map(([x, y, , die]) => {
          const card = shape.cards.get(die!)!, color = names!.get(die!)!.color
          const to = { x2: card.x + card.w / 2, y2: card.y + card.h / 2 }
          return (
            <g key={`card/${die}`}>
              <line x1={x} y1={y} {...to} stroke={nameOutline(color)} strokeWidth={3} />
              <line x1={x} y1={y} {...to} stroke={color} strokeWidth={1} />
            </g>
          )
        })}
      </g>
      {mode !== 'names' && shape.pools.map(([x, y, r], i) => <circle key={i} className="dice-spot-ring" cx={x} cy={y} r={r * 1.5} fill={`url(#${ring})`} />)}
      {labels.map((l) => (
        <text key={l.key} className="dice-spot-name" x={l.x} y={l.y} fill={l.color} stroke={nameOutline(l.color)} style={{ fontSize: l.size }}>{l.name}</text>
      ))}
    </svg>
    </>,
    shape.host,
  )
}
