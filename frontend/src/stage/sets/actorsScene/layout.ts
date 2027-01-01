/** Card placement inside an Actors Scene tab. Pure and deterministic (every screen places cards the same). */
import type { Card, Shape } from './types'

/**
 * Every card is one size in the card ratio (5:7), whatever it shows (plan 34): more values grow the card's value band
 * over its picture, never the card; what doesn't fit is cut (hover regions hold the rest). The tab's card size
 * scales them all.
 */
export const CARD_W = 150
/** Pictures show in the card ratio (5:7: full cards) or as the face crop (1:1). */
export const CARD_RATIO = 5 / 7
export const CARD_H = Math.round(CARD_W / CARD_RATIO)
/** Room kept at a centred layout's edges (circle, turn bar) and under the cards. */
export const PADDING = 16
/** Default space between cards; each tab can change it (its spacing setting). */
export const GAP = 14
/** Default top and sides margins (px): the scene's top and edges to the cards. */
export const MARGIN = 50

export interface Rect {
  x: number
  y: number
  /** Size on screen (already scaled). */
  w: number
  h: number
  /** The card drawn at this scale of its size (the card size; the turn bar's own). Default 1. */
  scale?: number
  /** Standee layout: the width its values have over the status bar, centred under it. */
  slot?: number
}

export interface LayoutOptions {
  /** The creature whose turn it is (turn bar: drawn to the centre). */
  currentId?: number | null
  /** Boundary: each card's stable random shift, from 0 to this many px on x (towards the middle) and on y (down). */
  scatter?: number
  /** Top margin: from the top to the first cards. Default MARGIN. */
  top?: number
  /** Sides margin: from the edges to the cards (layouts that start from an edge). Default MARGIN. */
  sides?: number
  /** Vertical space between cards (grid; turn bar: between the bar and the drawn card). Default: the gap. */
  gapY?: number
  /** Boundary: % of the width, in the middle, with no cards. */
  neutral?: number
  /** The cards' scale (the tab's card size / 100). Default 1. */
  size?: number
  /** Turn bar: the current card's scale (its current turn card size / 100), at most what fits. Default 1.7. */
  currentSize?: number
  /** Scatter layout: the seed of its random places. */
  seed?: number
  /** Standee layout: the room for the tallest standee (px from the scene's bottom), the height (cm) that fills it, and
   *  how far each picture starts above its own bottom (px). */
  standeeHeight?: number
  standeeMax?: number
  standeeNegative?: number
  /** Standee layout: the least distance between neighbours before they get smaller, % of a standee's width (under 0: they may overlap that much). */
  standeeGap?: number
  /** Standee layout: the room added between neighbours of different groups, % of a standee's width (0: none). */
  standeeGroupGap?: number
}

/** A tab's layout settings, ready for computeLayout. */
export function tabLayout(tab: {
  spacing: number; spacing_y?: number; margin_top?: number; margin_sides?: number; scatter?: number | boolean; neutral?: number
  card_size?: number; current_size?: number; seed?: number; turn: { actor_id: number | null }
  standee_height?: number; standee_max?: number; standee_negative?: number; standee_gap?: number; standee_group_gap?: number; order_by?: string
}) {
  return {
    gap: tab.spacing,
    options: {
      currentId: tab.turn.actor_id,
      gapY: tab.spacing_y ?? tab.spacing,
      top: tab.margin_top ?? MARGIN,
      sides: tab.margin_sides ?? MARGIN,
      scatter: typeof tab.scatter === 'number' ? tab.scatter : 0,
      neutral: tab.neutral ?? 0,
      size: (tab.card_size ?? 100) / 100,
      currentSize: (tab.current_size ?? 170) / 100,
      seed: tab.seed ?? 1234,
      standeeHeight: tab.standee_height ?? 75,
      standeeMax: tab.standee_max ?? 200,
      standeeNegative: tab.standee_negative ?? 30,
      standeeGap: tab.standee_gap ?? 0,
      // Groups stand apart only where the cards are ordered by group (else a group's are not side by side)
      standeeGroupGap: tab.order_by === '@group' || tab.order_by === '@group_random' ? tab.standee_group_gap ?? 50 : 0,
    } satisfies LayoutOptions,
  }
}

/** Turn bar: the bar's cards are at most this big (times the card size); the drawn card at least this. */
const BAR_MAX_SCALE = 0.62
const BAR_MIN_SCALE = 0.25
const DRAWN_MIN_SCALE = 0.3

/** Values shown on the card itself (its bottom region), for the current viewer. */
export const cardAttributes = (card: Card) => card.attributes.filter((a) => a.region === 'bottom')
/** The element in the card's top band (usually the name). */
/** A standee's values shown only while the pointer is on it (the Standee mode's hover region). */
export const standeeHoverAttributes = (card: Card) => card.attributes.filter((a) => a.region === 'hover_over')
export const topAttribute = (card: Card) => card.attributes.find((a) => a.region === 'top')
/** Values shown in a tray beside or under the card, on hover. */
export const hoverAttributes = (card: Card, side: 'left' | 'right' | 'bottom' = 'bottom') =>
  card.attributes.filter((a) => a.region === `hover_${side}`)

/** A card's size before scaling: the same for every card and style. */
export const cardSize = (_card?: Card) => ({ w: CARD_W, h: CARD_H })

export function columns(width: number, gap = GAP, sides = MARGIN, cardW = CARD_W): number {
  return Math.max(1, Math.floor((width - 2 * sides + gap) / (cardW + gap)))
}

/** Grid rects (`count` cards of w × h): rows from the sides margin. */
function gridRects(count: number, w: number, h: number, scale: number, width: number, gap: number, gapY: number, top: number,
  sides: number): Rect[] {
  const cols = columns(width, gap, sides, w)
  return Array.from({ length: count }, (_, i) => ({
    x: sides + (i % cols) * (w + gap), y: top + Math.floor(i / cols) * (h + gapY), w, h, scale,
  }))
}

/** Card rects on a circle: the smallest circle where cards are at least `gap` apart (more spacing, bigger circle). */
function circleRects(count: number, w: number, h: number, scale: number, width: number, height: number, gap: number, top: number): Rect[] {
  const at = (cx: number, cy: number, i: number, radius: number): Rect => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count
    return { x: cx + radius * Math.cos(angle) - w / 2, y: cy + radius * Math.sin(angle) - h / 2, w, h, scale }
  }
  const middle = top + (height - top - PADDING) / 2 // the middle of the room below the top margin
  if (count === 1) return [{ x: Math.max(PADDING, width / 2 - w / 2), y: Math.max(top, middle - h / 2), w, h, scale }]
  const place = (radius: number): Rect[] => {
    const cx = Math.max(width / 2, radius + w / 2 + PADDING)
    const cy = Math.max(middle, radius + h / 2 + top)
    return Array.from({ length: count }, (_, i) => at(cx, cy, i, radius))
  }
  const apart = (a: Rect, b: Rect) =>
    a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y
  const clear = (rects: Rect[]) => rects.every((a, i) => rects.every((b, j) => j <= i || apart(a, b)))
  // Start where neighbours would touch side by side and grow until every pair is `gap` apart
  let radius = Math.max(1, (w + gap) / (2 * Math.sin(Math.PI / count)))
  let rects = place(radius)
  for (let i = 0; i < 400 && !clear(rects); i += 1) {
    radius *= 1.02
    rects = place(radius)
  }
  return rects
}

/**
 * Turn bar: every card in order in a bar at the top (smaller); the current one leaves its place in the bar
 * (the slot stays empty) and shows at its current turn card size in the centre of the space below (smaller if it
 * doesn't fit there).
 */
function barRects(cards: Card[], width: number, height: number, gap: number, currentId: number | null | undefined,
  gapY: number, top: number, size: number, currentSize: number): Rect[] {
  const n = cards.length
  const fit = (width - 2 * PADDING + gap) / (n * (CARD_W + gap))
  const scale = Math.max(BAR_MIN_SCALE, Math.min(BAR_MAX_SCALE * size, fit))
  const step = (CARD_W + gap) * scale
  const total = n * step - gap * scale
  const left = Math.max(PADDING, (width - total) / 2)
  const barH = CARD_H * scale
  return cards.map((card, i) => {
    if (card.id === currentId) {
      const below = top + barH + gapY
      const room = Math.max(80, height - below - PADDING)
      const big = Math.max(DRAWN_MIN_SCALE, Math.min(currentSize, room / CARD_H, (width - 2 * PADDING) / CARD_W))
      return { x: width / 2 - (CARD_W * big) / 2, y: below + Math.max(0, (room - CARD_H * big) / 2), w: CARD_W * big, h: CARD_H * big, scale: big }
    }
    return { x: left + i * step, y: top, w: CARD_W * scale, h: barH, scale }
  })
}

/** A 32-bit integer hash with good mixing (MurmurHash3's finaliser): neighbouring ids land far apart. */
function mix(n: number): number {
  let h = n >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** A card's own stable shift (boundary scatter): from -`reach` to +`reach` px on x and, separately, on y. */
export function scatterOffset(id: number, reach: number): { dx: number; dy: number } {
  const a = mix(id + 0x9e3779b9)
  const b = mix(a ^ 0x5bd1e995)
  const shift = (n: number) => Math.round((n / 0xffffffff) * 2 * reach - reach)
  return { dx: shift(a), dy: shift(b) }
}

/** Random numbers from 0 to 1, the same for the same seed (mulberry32). */
function randomOf(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Scatter: cards never get smaller than this (times the card size); past it they overlap. */
export const SCATTER_MIN_SCALE = 0.3
const SCATTER_TRIES = 60

/**
 * Scatter (plan 114): each card at a random place of the room, the same on every screen (the seed and the card's id
 * decide it), none over another; when they don't fit, all get smaller, down to SCATTER_MIN_SCALE, then they overlap
 * as little as they can.
 */
function scatterRects(cards: Card[], size: number, width: number, height: number, gap: number, top: number, sides: number, seed: number): Rect[] {
  for (let scale = size; ; scale *= 0.9) {
    const last = scale <= size * SCATTER_MIN_SCALE
    const w = CARD_W * scale, h = CARD_H * scale
    const roomW = Math.max(0, width - 2 * sides - w), roomH = Math.max(0, height - top - PADDING - h)
    const placed: Rect[] = []
    let fits = true
    for (const card of cards) {
      const random = randomOf(mix(Math.imul(seed + 1, 0x9e3779b1) ^ mix(card.id)))
      let best = { x: sides, y: top }, least = Infinity
      for (let i = 0; i < SCATTER_TRIES && least > 0; i++) {
        const x = sides + random() * roomW, y = top + random() * roomH
        let over = 0
        for (const p of placed) {
          const ox = Math.min(x + w + gap, p.x + p.w + gap) - Math.max(x, p.x)
          const oy = Math.min(y + h + gap, p.y + p.h + gap) - Math.max(y, p.y)
          if (ox > 0 && oy > 0) over += ox * oy
        }
        if (over < least) { least = over; best = { x, y } }
      }
      if (least > 0 && !last) { fits = false; break }
      placed.push({ x: Math.round(best.x), y: Math.round(best.y), w, h, scale })
    }
    if (fits) return placed
  }
}

/**
 * Float (plan 114): a card drifts around its place, each its own way: how far on x and y (px, either side), how
 * long one way takes (seconds) and where in its swing it starts. Null: no float.
 */
export function floatOf(id: number, distance: number, speed: number): { dx: number; dy: number; tx: number; ty: number; startX: number; startY: number } | null {
  if (distance <= 0 || speed <= 0) return null
  const random = randomOf(mix(id ^ 0x51ed270b))
  const reach = () => Math.round(distance * (0.5 + random() * 0.5) * (random() < 0.5 ? -1 : 1))
  const time = () => Math.round((240 / speed) * (0.7 + random() * 0.6) * 100) / 100
  const dx = reach(), dy = reach(), tx = time(), ty = time()
  return { dx, dy, tx, ty, startX: -Math.round(random() * tx * 2 * 100) / 100, startY: -Math.round(random() * ty * 2 * 100) / 100 }
}

/** A standee whose proportions aren't known yet: its width / height. */
export const STANDEE_DEFAULT_RATIO = 0.3711
/** A character with no height stands this tall (cm). */
export const STANDEE_DEFAULT_CM = 170
/** Standee layout: a crowded scene shrinks its standees down to this (times their size); past it they overlap. */
export const STANDEE_MIN_SCALE = 0.3
/** Standee layout: a standee's values get this width over the status bar when the room to its neighbours allows. */
export const STANDEE_INFO_W = 110

/**
 * Standee (plan 116): the characters' cutouts standing in a row on the scene's bottom, each sized by its height.
 * One as tall as `maxCm` (or the tallest, when one is taller) fills `total` % of the scene's height, the others
 * in proportion to their heights. `negative` (cm) only chooses what shows of each picture: its lowest part stays
 * under the scene and what is left fills the character's place, so more negative height draws it bigger. They spread
 * over the whole width, the same space between them and to the edges (one alone: the middle). When that space would
 * be under `crowdGap` (% of a standee's width; under 0: an overlap that deep is fine), all get smaller (so narrower),
 * down to STANDEE_MIN_SCALE; past it they overlap as much as it takes, the first and the last at the scene's edges.
 * `groupGap` (% of a standee's width): that much more between two neighbours of different groups, on top of the
 * space between any two, so each group reads as a cluster; where the scene has room to spare, the space between two
 * groups also grows with it (at 50 %: twice the space between two of a group more; at 100 %: three times).
 * A rect is what shows of the picture; its `slot`: the width its values get, never past the part of the scene that
 * is its own (overlapping: what its neighbours leave). Only the cards given count: each viewer's scene is laid out
 * with what it has.
 */
const clusterOf = (card: Card) => card.cluster ?? card.group?.id ?? null

function standeeRects(cards: Card[], width: number, height: number, total: number, maxCm: number, negative: number, crowdGap: number, groupGap = 0): Rect[] {
  const cm = (card: Card) => Math.max(1, card.standee?.height ?? STANDEE_DEFAULT_CM)
  const tallest = Math.max(maxCm, ...cards.map(cm))
  const room = Math.max(40, height * Math.max(1, Math.min(100, total)) / 100)
  const sizes = (scale: number) => cards.map((card) => {
    const h = (room * scale * cm(card)) / tallest // its place: by its height alone
    const shown = Math.max(cm(card) * 0.1, cm(card) - Math.max(0, negative)) // one shorter than the cut keeps its top
    const full = (h * cm(card)) / shown
    return { w: full * (card.standee?.ratio || STANDEE_DEFAULT_RATIO), h }
  })
  const count = cards.length
  const widths = (list: { w: number }[]) => list.reduce((sum, s) => sum + s.w, 0)
  // The space between neighbours: what is free, shared with the edges; none free: the overlap, the edges kept
  // Where a group ends and another starts (before card i), and the room each of those takes
  const breaks = cards.map((card, i) => i > 0 && clusterOf(card) !== clusterOf(cards[i - 1]))
  const breakCount = breaks.filter(Boolean).length
  const wider = Math.max(0, Math.min(100, groupGap)) / 50
  const apart = (list: { w: number }[]) => (Math.max(0, Math.min(100, groupGap)) / 100) * (widths(list) / Math.max(1, count))
  const spread = (list: { w: number }[]) => {
    const free = width - widths(list) - breakCount * apart(list)
    // With room to spare, a group's end also takes a larger share of it (`wider` shares more than a neighbour's)
    return free >= 0 || count < 2 ? free / (count + 1 + breakCount * wider) : free / (count - 1)
  }
  const least = (list: { w: number }[]) => (Math.max(-50, Math.min(50, crowdGap)) / 100) * (widths(list) / Math.max(1, count))
  let scale = 1
  let list = sizes(scale)
  while (spread(list) < least(list) && scale > STANDEE_MIN_SCALE) {
    scale = Math.max(STANDEE_MIN_SCALE, scale * 0.94)
    list = sizes(scale)
  }
  const gap = spread(list)
  const extra = apart(list)
  let left = gap >= 0 || count < 2 ? gap : 0
  return list.map((s, i) => {
    if (breaks[i]) left += extra + Math.max(0, gap) * wider
    const x = left
    left += s.w + gap
    const slot = gap >= 0 ? Math.min(Math.max(s.w, STANDEE_INFO_W), s.w + gap) : Math.max(24, s.w + gap)
    return { x: Math.round(x), y: Math.round(height - s.h), w: Math.round(s.w), h: Math.round(s.h), scale: 1, slot: Math.round(slot) }
  })
}

/** Boundary: cards never get smaller than this (times the card size: 25 %); past it the cluster spills. */
export const CLUSTER_MIN_SCALE = 0.25
/** Boundary: another split beats the balanced one only when its cards are within this of the biggest (10 %). */
const CLUSTER_SLACK = 1.1

/**
 * A boundary side's cluster: `n` cards in `cols` × `rows` at `scale`. Balanced (⌈√n⌉ columns) when it fits the
 * region at the card size; when it doesn't, of the splits whose cards are within 10 % of the biggest, the one
 * nearest the balanced split (a short, wide side can take a row at full size; a small shrink keeps the balance).
 */
export function clusterSplit(n: number, roomW: number, roomH: number, gap: number, size: number) {
  const balanced = Math.ceil(Math.sqrt(n))
  const fit = (cols: number, rows: number) => Math.max(0.001, Math.min(size,
    (roomW - (cols - 1) * gap) / (cols * CARD_W), (roomH - (rows - 1) * gap) / (rows * CARD_H)))
  const splits: { cols: number; rows: number; scale: number }[] = []
  for (let cols = 1; cols <= n; cols += 1) {
    const rows = Math.ceil(n / cols)
    // only splits without an empty column (5 cards in 4 columns is 3 columns' rows)
    if (Math.ceil(n / rows) === cols) splits.push({ cols, rows, scale: fit(cols, rows) })
  }
  const biggest = Math.max(...splits.map((s) => s.scale))
  const near = splits.filter((s) => s.scale * CLUSTER_SLACK >= biggest)
  near.sort((a, b) => Math.abs(a.cols - balanced) - Math.abs(b.cols - balanced) || b.scale - a.scale)
  const { cols, rows, scale } = near[0]
  return { cols, rows, scale: Math.max(Math.min(size, CLUSTER_MIN_SCALE), scale) }
}

/**
 * Boundary: player characters in a cluster in the middle of the left side, the others in one in the middle of the
 * right side (each side `width × (1 − neutral %) / 2`, its cards the sides margin from both its edges, under the top
 * margin). Full rows from the top, the last row centred (3 cards: a triangle); each row fills from the scene's edge
 * inwards. Each side shrinks its cards on its own to fit (`clusterSplit`). `scatter`: each card's own shift, either
 * way on x and y, kept on the scene.
 */
function boundaryRects(cards: Card[], size: number, width: number, height: number, gap: number, top: number,
  sides: number, neutral: number, scatter: number): Rect[] {
  const side = (width * (1 - Math.min(80, Math.max(0, neutral)) / 100)) / 2
  const roomW = Math.max(1, side - 2 * sides)
  const roomH = Math.max(1, height - top - PADDING)
  const groups = { player: [] as number[], other: [] as number[] }
  cards.forEach((c, i) => groups[c.side === 'player' ? 'player' : 'other'].push(i))
  const rects: Rect[] = new Array(cards.length)
  ;(['player', 'other'] as const).forEach((which) => {
    const indexes = groups[which]
    if (!indexes.length) return
    const right = which === 'other'
    const { cols, rows, scale } = clusterSplit(indexes.length, roomW, roomH, gap, size)
    const w = CARD_W * scale
    const h = CARD_H * scale
    const clusterW = cols * w + (cols - 1) * gap
    const clusterH = rows * h + (rows - 1) * gap
    const roomLeft = right ? width - side + sides : sides
    // Centred in the region; one that spills past it keeps to the scene's edge and the top margin
    const left = clusterW <= roomW ? roomLeft + (roomW - clusterW) / 2 : right ? roomLeft + roomW - clusterW : roomLeft
    const y0 = top + Math.max(0, (roomH - clusterH) / 2)
    indexes.forEach((cardIndex, k) => {
      const row = Math.floor(k / cols)
      const inRow = Math.min(cols, indexes.length - row * cols)
      const rowW = inRow * w + (inRow - 1) * gap
      const rowLeft = left + (clusterW - rowW) / 2
      const step = (k % cols) * (w + gap)
      const rect: Rect = { x: right ? rowLeft + rowW - w - step : rowLeft + step, y: y0 + row * (h + gap), w, h, scale }
      if (scatter > 0) {
        const { dx, dy } = scatterOffset(cards[cardIndex].id, scatter)
        // Kept on the scene: a margin smaller than the scatter doesn't push cards off its edges
        rect.x = Math.min(Math.max(0, rect.x + dx), Math.max(0, width - rect.w))
        rect.y = Math.max(0, rect.y + dy)
      }
      rects[cardIndex] = rect
    })
  })
  return rects
}

/** Rects per card id. Cards come already ordered by the server (and rotated, when the tab's flow rotates). */
export function computeLayout(cards: Card[], shape: Shape, width: number, height: number, gap = GAP, options: LayoutOptions = {}): Map<number, Rect> {
  const top = options.top ?? MARGIN
  const sides = options.sides ?? MARGIN
  const gapY = options.gapY ?? gap
  const size = options.size ?? 1
  const w = CARD_W * size
  const h = CARD_H * size
  let rects: Rect[]
  if (!cards.length) {
    rects = []
  } else if (shape === 'bar') {
    rects = barRects(cards, width, height, gap, options.currentId, gapY, top, size, options.currentSize ?? 1.7)
  } else if (shape === 'boundary') {
    rects = boundaryRects(cards, size, width, height, gap, top, sides, options.neutral ?? 0, options.scatter ?? 0)
  } else if (shape === 'scatter') {
    rects = scatterRects(cards, size, width, height, gap, top, sides, options.seed ?? 1234)
  } else if (shape === 'row') {
    rects = cards.map((_, i) => ({ x: sides + i * (w + gap), y: top, w, h, scale: size }))
  } else if (shape === 'standee') {
    rects = standeeRects(cards, width, height, options.standeeHeight ?? 75, options.standeeMax ?? 200, options.standeeNegative ?? 30, options.standeeGap ?? 0, options.standeeGroupGap ?? 0)
  } else if (shape === 'circle') {
    rects = circleRects(cards.length, w, h, size, width, height, gap, top)
  } else {
    // Free: cards not placed yet start where the grid would put them
    rects = gridRects(cards.length, w, h, size, width, gap, gapY, top, sides)
    if (shape === 'free') {
      rects = rects.map((slot, i) => {
        const p = cards[i].position
        return typeof p?.x === 'number' && typeof p?.y === 'number' ? { ...slot, x: p.x, y: p.y } : slot
      })
    }
  }
  return new Map(cards.map((c, i) => [c.id, rects[i]]))
}

/** Index of the slot whose centre is nearest to a point (drag to reorder, in any shape). */
export function nearestSlot(slots: Rect[], x: number, y: number): number {
  let best = 0
  let bestDistance = Infinity
  slots.forEach((r, i) => {
    const d = Math.hypot(r.x + r.w / 2 - x, r.y + r.h / 2 - y)
    if (d < bestDistance) {
      best = i
      bestDistance = d
    }
  })
  return best
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const copy = [...items]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

/**
 * Steps for the DM's quick value buttons (−X −Y OK +Y +X).
 * X is one order of magnitude below the value's scale (the max for counters): HP 230 → 10, 3300 → 100.
 * Y is 1 (up to 9 999; bigger values step by a hundredth of their scale). Small values get friendlier steps.
 */
export function quickSteps(current: number, max?: number | null): { big: number | null; small: number } {
  const scale = Math.max(Math.abs(max ?? 0), Math.abs(current), 1)
  if (scale < 5) return { big: null, small: 1 }
  if (scale < 10) return { big: 2, small: 1 }
  if (scale < 100) return { big: 5, small: 1 }
  const order = 10 ** Math.floor(Math.log10(scale))
  return { big: order / 10, small: scale >= 10000 ? order / 100 : 1 }
}

/**
 * What the DM typed in the value editor: "15" sets the value, "+3" / "-7" are relative to the current value, "=-7"
 * sets a negative one. With `changes` false the text is the value itself ("-7" is −7: a value shown or edited in
 * place). Returns null when the text isn't a number.
 */
export function parseValueInput(text: string, current: number, changes = true): number | null {
  const t = text.trim().replace(',', '.').replace(/−/g, '-')
  const set = /^=\s*(-?\d+(?:\.\d+)?)$/.exec(t)
  if (set) return Number(set[1])
  const match = /^([+-]?)\s*(\d+(?:\.\d+)?)$/.exec(t)
  if (!match) return null
  const n = Number(match[2])
  if (match[1] === '+') return changes ? current + n : n
  if (match[1] === '-') return changes ? current - n : -n
  return n
}

/** A sign alone (or "="): what's typed isn't a number yet, nor wrong. */
export const startsValue = (text: string) => /^[+\-−=]$/.test(text.trim())
