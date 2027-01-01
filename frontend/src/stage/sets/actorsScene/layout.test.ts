import {
  CARD_H, CARD_W, CLUSTER_MIN_SCALE, SCATTER_MIN_SCALE, cardSize, clusterSplit, columns, computeLayout, moveItem, nearestSlot, parseValueInput, quickSteps,
  floatOf, scatterOffset, STANDEE_DEFAULT_CM, STANDEE_DEFAULT_RATIO, STANDEE_INFO_W, STANDEE_MIN_SCALE, tabLayout, type Rect,
} from './layout'
import { tab } from './testTabs'
import { inStyle, tabView, type ActorsSceneContent, type Card, type CardAttribute, type CardStyle, type SceneTab } from './types'

const hp: CardAttribute = { key: 'hp', label: 'HP', type: 'counter', style: 'bar', region: 'bottom', current: 5, max: 10 }
const card = (id: number, opts: { position?: Card['position']; style?: CardStyle; attrs?: number; side?: Card['side'] } = {}): Card => ({
  id, resource_id: id, position: opts.position ?? {}, name: `C${id}`, type: 'npc', style: opts.style ?? 'face',
  side: opts.side ?? 'other', picture: null, defeated: false, attributes: Array.from({ length: opts.attrs ?? 1 }, (_, i) => ({ ...hp, key: `a${i}` })),
})
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i + 1))
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('card sizes', () => {
  it('are one size in the card ratio, whatever the style and the values shown', () => {
    expect(CARD_H).toBe(Math.round(CARD_W * 7 / 5))
    for (const style of ['face', 'full', 'none', 'informative'] as const)
      for (const attrs of [0, 1, 6]) expect(cardSize(card(1, { style, attrs }))).toEqual({ w: CARD_W, h: CARD_H })
  })

  it('follow the tab\'s card size', () => {
    const rects = computeLayout(cards(2), 'row', 900, 400, 14, { size: 1.5, sides: 0 })
    expect(rects.get(1)).toMatchObject({ x: 0, w: CARD_W * 1.5, h: CARD_H * 1.5, scale: 1.5 })
    expect(rects.get(2)!.x).toBe(CARD_W * 1.5 + 14)
  })
})

describe('turn bar', () => {
  it('puts every card in a bar on top and draws the current one, bigger, to the centre', () => {
    const rects = computeLayout(cards(4), 'bar', 1000, 520, 14, { currentId: 3 })
    const bar = [1, 2, 4].map((id) => rects.get(id)!)
    expect(new Set(bar.map((r) => r.y)).size).toBe(1)
    bar.forEach((r) => expect(r.scale).toBeLessThan(1))
    const drawn = rects.get(3)!
    expect(drawn.scale).toBeGreaterThan(1)
    expect(drawn.scale).toBeLessThanOrEqual(1.7) // its current turn card size (the default), if it fits
    expect(drawn.y).toBeGreaterThan(bar[0].y + bar[0].h)
    expect(Math.round(drawn.x + drawn.w / 2)).toBe(500)
    // Its place in the bar stays empty: the next card keeps its slot
    expect(rects.get(4)!.x - rects.get(2)!.x).toBeCloseTo(2 * (rects.get(2)!.x - rects.get(1)!.x))
  })

  it('draws the current card at its own size, never bigger than the room below the bar', () => {
    const small = computeLayout(cards(3), 'bar', 1200, 1400, 14, { currentId: 2, currentSize: 0.8 }).get(2)!
    expect(small.scale).toBeCloseTo(0.8)
    const huge = computeLayout(cards(3), 'bar', 1200, 500, 14, { currentId: 2, currentSize: 3 }).get(2)!
    expect(huge.y + huge.h).toBeLessThanOrEqual(500)
  })

  it('shrinks the bar to fit many cards', () => {
    const rects = [...computeLayout(cards(14), 'bar', 900, 520, 14).values()]
    expect(Math.max(...rects.map((r) => r.x + r.w))).toBeLessThanOrEqual(900)
  })
})

describe('boundary', () => {
  it('puts player characters on the left half and the others on the right', () => {
    const list = [card(1, { side: 'player' }), card(2), card(3, { side: 'player' }), card(4)]
    const rects = computeLayout(list, 'boundary', 1000, 500)
    expect(rects.get(1)!.x + CARD_W).toBeLessThanOrEqual(500)
    expect(rects.get(3)!.x + CARD_W).toBeLessThanOrEqual(500)
    expect(rects.get(2)!.x).toBeGreaterThanOrEqual(500)
    expect(rects.get(4)!.x).toBeGreaterThanOrEqual(500)
  })

  // 1200 × 616: each side 600 wide, its cards from 50 to 550 across and from 50 (top margin) to 600 (16 px padding)
  const player = (id: number) => card(id, { side: 'player' })
  const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

  it('puts a side\'s only card in the middle of its region, margins and neutral zone considered', () => {
    const rects = computeLayout([player(1), card(2)], 'boundary', 1200, 616)
    expect(centre(rects.get(1)!).x).toBeCloseTo(300)
    expect(centre(rects.get(1)!).y).toBeCloseTo(325)
    expect(centre(rects.get(2)!).x).toBeCloseTo(900)
    expect(rects.get(1)!.scale).toBe(1)
    // 40 %: each side 360 wide, its cards from 50 to 310 (left) and from 890 to 1150 (right)
    const narrow = computeLayout([player(1), card(2)], 'boundary', 1200, 616, 14, { neutral: 40 })
    expect(centre(narrow.get(1)!).x).toBeCloseTo(180)
    expect(centre(narrow.get(2)!).x).toBeCloseTo(1020)
  })

  it('grows each side as a centred cluster: two side by side, a third under their middle', () => {
    const two = computeLayout([player(1), player(2)], 'boundary', 1200, 616)
    expect(two.get(1)!.y).toBe(two.get(2)!.y)
    expect(two.get(2)!.x - two.get(1)!.x).toBeCloseTo(CARD_W + 14)
    expect((centre(two.get(1)!).x + centre(two.get(2)!).x) / 2).toBeCloseTo(300)
    expect(centre(two.get(1)!).y).toBeCloseTo(325)
    const three = computeLayout([player(1), player(2), player(3)], 'boundary', 1200, 616)
    const [a, b, c] = [1, 2, 3].map((id) => three.get(id)!)
    expect(a.y).toBe(b.y)
    expect(c.y).toBeCloseTo(a.y + CARD_H + 14)
    expect(centre(c).x).toBeCloseTo((centre(a).x + centre(b).x) / 2) // a triangle
    expect((a.y + c.y + c.h) / 2).toBeCloseTo(325)
  })

  it('keeps the cluster balanced: ⌈√n⌉ columns, the last row centred', () => {
    const rowsOf = (n: number) => {
      const rects = [...computeLayout(Array.from({ length: n }, (_, i) => player(i + 1)), 'boundary', 1600, 1400).values()]
      const ys = [...new Set(rects.map((r) => Math.round(r.y)))].sort((p, q) => p - q)
      rects.forEach((r) => expect(r.scale).toBe(1))
      return ys.map((y) => rects.filter((r) => Math.round(r.y) === y).length)
    }
    expect(rowsOf(4)).toEqual([2, 2])
    expect(rowsOf(5)).toEqual([3, 2])
    expect(rowsOf(7)).toEqual([3, 3, 1])
    expect(rowsOf(9)).toEqual([3, 3, 3])
    expect(rowsOf(10)).toEqual([4, 4, 2])
  })

  it('fills each row from the scene\'s edge inwards: the right side mirrors the left', () => {
    const rects = computeLayout([player(1), player(2), card(3), card(4)], 'boundary', 1200, 616)
    expect(rects.get(1)!.x).toBeLessThan(rects.get(2)!.x)
    expect(rects.get(3)!.x).toBeGreaterThan(rects.get(4)!.x)
    expect(rects.get(3)!.y).toBe(rects.get(1)!.y)
    expect(rects.get(1)!.x).toBeCloseTo(1200 - rects.get(3)!.x - CARD_W)
  })

  it('shrinks a crowded side\'s cards to fit its region, each side on its own, never below 25 %', () => {
    const list = [player(1), player(2), ...Array.from({ length: 30 }, (_, i) => card(i + 11))]
    const rects = computeLayout(list, 'boundary', 1200, 616)
    expect(rects.get(1)!.scale).toBe(1) // the party keeps its size
    const horde = [...rects].filter(([id]) => id > 10).map(([, r]) => r)
    horde.forEach((r) => {
      expect(r.scale).toBeLessThan(1)
      expect(r.x).toBeGreaterThanOrEqual(650 - 0.01)
      expect(r.x + r.w).toBeLessThanOrEqual(1150 + 0.01)
      expect(r.y).toBeGreaterThanOrEqual(50 - 0.01)
      expect(r.y + r.h).toBeLessThanOrEqual(600 + 0.01)
    })
    for (let i = 0; i < horde.length; i += 1)
      for (let j = i + 1; j < horde.length; j += 1) expect(overlaps(horde[i], horde[j])).toBe(false)
    const crowd = computeLayout(Array.from({ length: 200 }, (_, i) => card(i + 1)), 'boundary', 600, 400)
    expect(Math.min(...[...crowd.values()].map((r) => r.scale!))).toBe(CLUSTER_MIN_SCALE)
  })

  it('draws cards at the tab\'s card size when they fit', () => {
    expect(computeLayout([player(1)], 'boundary', 1200, 616, 14, { size: 1.5 }).get(1)!.scale).toBe(1.5)
    expect(computeLayout([player(1), player(2)], 'boundary', 1200, 616, 14, { size: 0.6 }).get(1)!.scale).toBe(0.6)
  })

  it('a short, wide side takes a row at full size rather than shrinking much; a small shrink keeps the balance', () => {
    const four = Array.from({ length: 4 }, (_, i) => player(i + 1))
    const wide = [...computeLayout(four, 'boundary', 1600, 400).values()]
    expect(new Set(wide.map((r) => r.y)).size).toBe(1)
    wide.forEach((r) => expect(r.scale).toBe(1))
    // 2 × 2 fits at 95 %: kept, a little smaller
    const close = [...computeLayout(four, 'boundary', 1600, 2 * CARD_H * 0.95 + 14 + 50 + 16).values()]
    expect(new Set(close.map((r) => Math.round(r.y))).size).toBe(2)
    close.forEach((r) => expect(r.scale).toBeCloseTo(0.95))
    expect(clusterSplit(4, 700, 2 * CARD_H * 0.95 + 14, 14, 1)).toMatchObject({ cols: 2, rows: 2 })
  })

  it('the neutral zone keeps the middle empty', () => {
    const many = [...Array.from({ length: 6 }, (_, i) => card(i + 1, { side: 'player' })), ...Array.from({ length: 6 }, (_, i) => card(i + 11))]
    const rects = computeLayout(many, 'boundary', 1200, 900, 14, { neutral: 40 }) // 40%: 480px in the middle
    for (const [id, r] of rects) {
      if (id < 10) expect(r.x + r.w).toBeLessThanOrEqual(360)
      else expect(r.x).toBeGreaterThanOrEqual(840)
    }
  })

  it('scatter shifts each card its own way, -that to +that many px on x and y, the same every time', () => {
    const list = [card(1, { side: 'player' }), card(2), card(3), card(4, { side: 'player' })]
    const tidy = computeLayout(list, 'boundary', 1000, 500, 14, { top: 40 })
    const scattered = computeLayout(list, 'boundary', 1000, 500, 14, { scatter: 30, top: 40 })
    expect(scattered).toEqual(computeLayout(list, 'boundary', 1000, 500, 14, { scatter: 30, top: 40 }))
    for (const [id, r] of scattered) {
      const before = tidy.get(id)!
      expect(Math.abs(r.x - before.x)).toBeLessThanOrEqual(30)
      expect(Math.abs(r.y - before.y)).toBeLessThanOrEqual(30)
    }
    expect(scatterOffset(7, 20)).toEqual(scatterOffset(7, 20))
    // Both ways: some cards move left or up, others right or down
    const shifts = Array.from({ length: 40 }, (_, i) => scatterOffset(i + 1, 30))
    for (const axis of ['dx', 'dy'] as const) {
      const values = shifts.map((o) => o[axis])
      expect(Math.min(...values)).toBeLessThan(0)
      expect(Math.max(...values)).toBeGreaterThan(0)
      expect(values.every((v) => v >= -30 && v <= 30)).toBe(true)
    }
  })

  it('scatter keeps cards on the scene when the margins are smaller than it', () => {
    const list = Array.from({ length: 12 }, (_, i) => card(i + 1, { side: i % 2 ? 'other' : 'player' }))
    const scattered = computeLayout(list, 'boundary', 1000, 800, 14, { scatter: 80, top: 0, sides: 0 })
    for (const r of scattered.values()) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(1000)
      expect(r.y).toBeGreaterThanOrEqual(0)
    }
  })

  it('scatter differs from card to card, even for neighbouring ids (the bug: they all moved alike)', () => {
    const shifts = Array.from({ length: 12 }, (_, i) => scatterOffset(100 + i, 60))
    expect(new Set(shifts.map((o) => o.dx)).size).toBeGreaterThan(6)
    expect(new Set(shifts.map((o) => o.dy)).size).toBeGreaterThan(6)
    const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
    expect(spread(shifts.map((o) => o.dx))).toBeGreaterThan(25)
    expect(spread(shifts.map((o) => o.dy))).toBeGreaterThan(25)
  })
})

describe('layout settings', () => {
  it('the top margin moves the first cards down, in every layout', () => {
    for (const shape of ['grid', 'row', 'bar', 'free'] as const) {
      const rects = [...computeLayout(cards(3), shape, 1000, 600, 14, { top: 90 }).values()]
      expect(Math.min(...rects.map((r) => r.y))).toBe(90)
    }
    // Boundary: its clusters are centred in the room under the top margin
    const boundaryTop = (top: number) => Math.min(...[...computeLayout(cards(3), 'boundary', 1000, 900, 14, { top }).values()].map((r) => r.y))
    expect(boundaryTop(200)).toBeGreaterThan(boundaryTop(16))
    expect(boundaryTop(200)).toBeGreaterThanOrEqual(200)
    const low = [...computeLayout(cards(4), 'circle', 1000, 900, 14, { top: 200 }).values()]
    const high = [...computeLayout(cards(4), 'circle', 1000, 900, 14, { top: 16 }).values()]
    expect(Math.min(...low.map((r) => r.y))).toBeGreaterThan(Math.min(...high.map((r) => r.y)))
  })

  it('grid and turn bar take a vertical space of their own', () => {
    const cols = columns(900, 10)
    const grid = computeLayout(cards(cols + 1), 'grid', 900, 600, 10, { gapY: 70 })
    expect(grid.get(2)!.x - grid.get(1)!.x).toBe(CARD_W + 10)
    expect(grid.get(cols + 1)!.y - grid.get(1)!.y).toBe(CARD_H + 70)
    const near = computeLayout(cards(3), 'bar', 1000, 800, 14, { currentId: 2, gapY: 0 }).get(2)!
    const far = computeLayout(cards(3), 'bar', 1000, 800, 14, { currentId: 2, gapY: 120 }).get(2)!
    expect(far.y).toBeGreaterThan(near.y)
  })

  it('the sides margin keeps cards off the edges where layouts start from one', () => {
    for (const shape of ['grid', 'row', 'free'] as const) {
      const rects = [...computeLayout(cards(3), shape, 1000, 600, 14, { sides: 80 }).values()]
      expect(Math.min(...rects.map((r) => r.x))).toBe(80)
    }
    expect(columns(1000, 14, 80)).toBe(Math.floor((1000 - 160 + 14) / (CARD_W + 14)))
  })

  it('reads a tab\'s settings (older yes/no scatter counts as none)', () => {
    const tab = { spacing: 20, spacing_y: 30, margin_top: 60, margin_sides: 40, scatter: true, neutral: 10, card_size: 120, current_size: 200, turn: { actor_id: 3 } }
    expect(tabLayout(tab)).toEqual({ gap: 20, options: { currentId: 3, seed: 1234, gapY: 30, top: 60, sides: 40, scatter: 0, neutral: 10, size: 1.2, currentSize: 2, standeeHeight: 75, standeeMax: 200, standeeNegative: 30, standeeGap: 0, standeeGroupGap: 0 } })
  })
})

describe('standees (plan 116)', () => {
  const standee = (id: number, height: number, ratio: number | null = 0.4): Card => ({ ...card(id), style: 'standee', standee: { ratio, height, facing: 'right' } })
  const lay = (list: Card[], width = 1000, options = {}) =>
    list.map((c) => computeLayout(list, 'standee', width, 800, 14, { standeeHeight: 50, standeeMax: 200, standeeNegative: 0, ...options }).get(c.id)!)

  it('stand on the bottom of the scene, sized by their height', () => {
    const [tall, short] = lay([standee(1, 200), standee(2, 100)])
    expect([tall.h, tall.w, short.h, short.w]).toEqual([400, 160, 200, 80])
    expect([tall.y + tall.h, short.y + short.h]).toEqual([800, 800])
  })

  it('a character taller than the tallest height takes its place', () => {
    const [giant, human] = lay([standee(1, 400), standee(2, 200)])
    expect([giant.h, human.h]).toEqual([400, 200])
    // Nobody that tall: the tallest height still fills the room
    expect(lay([standee(1, 100)])[0].h).toBe(200)
  })

  it('spread over the width, the same space between them and to the edges', () => {
    const [one] = lay([standee(1, 200)])
    expect(one.x + one.w / 2).toBe(500)
    const [a, b] = lay([standee(1, 200), standee(2, 200)])
    const left = a.x, between = b.x - (a.x + a.w), right = 1000 - (b.x + b.w)
    expect(Math.abs(left - between)).toBeLessThanOrEqual(1)
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1)
  })

  it('groups stand apart: more room between two groups than inside one', () => {
    const of = (id: number, group: number): Card => ({ ...standee(id, 200), group: { id: group, name: `G${group}` } })
    const list = [of(1, 1), of(2, 1), of(3, 2), of(4, 2)]
    const between = (rects: { x: number; w: number }[], i: number) => rects[i + 1].x - (rects[i].x + rects[i].w)
    const plain = lay(list)
    expect(Math.abs(between(plain, 0) - between(plain, 1))).toBeLessThanOrEqual(1)
    const apart = lay(list, 1000, { standeeGroupGap: 50 })
    expect(Math.abs(between(apart, 0) - between(apart, 2))).toBeLessThanOrEqual(1)
    // half a standee more, and (room to spare) the space between two of a group once more
    expect(Math.abs(between(apart, 1) - (2 * between(apart, 0) + apart[0].w / 2))).toBeLessThanOrEqual(3)
    expect(Math.abs(apart[0].x - (1000 - (apart[3].x + apart[3].w)))).toBeLessThanOrEqual(2) // still centred
    // Only where the cards are ordered by group
    const tab = { spacing: 0, turn: { actor_id: null }, standee_group_gap: 80 }
    expect(tabLayout({ ...tab, order_by: '@group' }).options.standeeGroupGap).toBe(80)
    expect(tabLayout({ ...tab, order_by: 'custom' }).options.standeeGroupGap).toBe(0)
    expect(tabLayout({ spacing: 0, turn: { actor_id: null }, order_by: '@group' }).options.standeeGroupGap).toBe(50)
  })

  it('get smaller when the scene is crowded, never under their smallest size', () => {
    const crowd = Array.from({ length: 8 }, (_, i) => standee(i + 1, 200))
    const rects = lay(crowd)
    expect(rects[0].h).toBeLessThan(400)
    expect(rects[0].h).toBeGreaterThanOrEqual(400 * STANDEE_MIN_SCALE - 1)
    expect(rects.every((r, i) => i === 0 || r.x >= rects[i - 1].x + rects[i - 1].w - 1)).toBe(true)
    // A crowded gap under 0 lets them overlap that much before they get smaller, and their values keep to what is their own
    const close = lay(crowd, 1000, { standeeGap: -50 })
    expect([close[0].h, close[0].x, close[7].x + close[7].w]).toEqual([400, 0, 1000])
    expect(close[0].slot).toBe(close[1].x - close[0].x)
    const mob = lay(Array.from({ length: 40 }, (_, i) => standee(i + 1, 200)))
    expect(mob[0].h).toBe(Math.round(400 * STANDEE_MIN_SCALE))
    expect(mob[39].x + mob[39].w).toBeLessThanOrEqual(1000 + mob[39].w)
  })

  it('a negative height leaves that many cm of each bottom out; each keeps its place, drawn bigger', () => {
    const [tall, short] = lay([standee(1, 200), standee(2, 100)], 1000, { standeeNegative: 50 })
    // 150 cm of the tallest show in its 400 px: the whole picture is 533 px tall, 213 wide
    expect([tall.h, tall.w, tall.y + tall.h]).toEqual([400, 213, 800])
    // 50 cm of the short one show in its 200 px: the whole picture is 400 px tall, 160 wide
    expect([short.h, short.w, short.y + short.h]).toEqual([200, 160, 800])
  })

  it('no standee of its own: the silhouette, at the default height', () => {
    const [plain] = lay([card(1)])
    expect(plain.h).toBe(Math.round(400 * STANDEE_DEFAULT_CM / 200))
    expect(plain.w).toBe(Math.round(plain.h * STANDEE_DEFAULT_RATIO))
    expect(plain.slot).toBe(Math.max(plain.w, STANDEE_INFO_W))
  })
})

describe('scene shapes', () => {
  it('grid rows are one card tall, from the top margin', () => {
    const cols = columns(900)
    const list = cards(cols + 1)
    list[1] = card(2, { attrs: 3 })
    const rects = computeLayout(list, 'grid', 900, 400)
    expect(rects.get(cols + 1)!.y).toBe(50 + CARD_H + 14)
    expect(rects.get(1)!.w).toBe(CARD_W)
  })

  it('spacing sets the gap between cards and grows the circle', () => {
    const row = computeLayout(cards(2), 'row', 900, 400, 40)
    expect(row.get(2)!.x - row.get(1)!.x).toBe(CARD_W + 40)
    const radius = (gap: number) => {
      const r = [...computeLayout(cards(4), 'circle', 900, 420, gap).values()]
      return Math.hypot(r[0].x - r[2].x, r[0].y - r[2].y)
    }
    expect(radius(80)).toBeGreaterThan(radius(14))
  })

  it('a row lines cards up without overlapping', () => {
    const mixed = [card(1, { style: 'full' }), card(2, { style: 'none' }), card(3, { attrs: 2 })]
    const row = [...computeLayout(mixed, 'row', 900, 400).values()]
    expect(new Set(row.map((r) => r.y)).size).toBe(1)
    expect(overlaps(row[0], row[1]) || overlaps(row[1], row[2])).toBe(false)
  })

  it('circle cards never overlap, even when many', () => {
    for (const n of [2, 3, 6, 12]) {
      const rects = [...computeLayout(cards(n), 'circle', 900, 420).values()]
      for (let i = 0; i < rects.length; i += 1)
        for (let j = i + 1; j < rects.length; j += 1) expect(overlaps(rects[i], rects[j])).toBe(false)
      rects.forEach((r) => {
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.y).toBeGreaterThanOrEqual(0)
      })
    }
  })

  it('free uses saved positions, grid slots otherwise', () => {
    const rects = computeLayout([card(1, { position: { x: 300, y: 40 } }), card(2)], 'free', 900, 400)
    expect(rects.get(1)).toMatchObject({ x: 300, y: 40, w: CARD_W })
    expect(rects.get(2)!.x).toBe(50 + CARD_W + 14)
  })

  it('finds the nearest slot to reorder', () => {
    const slots = [...computeLayout(cards(4), 'row', 900, 400).values()]
    expect(nearestSlot(slots, slots[2].x + 10, slots[2].y + 10)).toBe(2)
    expect(nearestSlot(slots, 99999, 0)).toBe(3)
  })

  it('moves items', () => {
    expect(moveItem([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4])
  })
})

describe('quick value steps', () => {
  it('follows one order of magnitude below the scale', () => {
    expect(quickSteps(230)).toEqual({ big: 10, small: 1 })
    expect(quickSteps(3300)).toEqual({ big: 100, small: 1 })
    expect(quickSteps(12, 230)).toEqual({ big: 10, small: 1 })
  })

  it('is friendly for small and very large values', () => {
    expect(quickSteps(3)).toEqual({ big: null, small: 1 })
    expect(quickSteps(7)).toEqual({ big: 2, small: 1 })
    expect(quickSteps(31)).toEqual({ big: 5, small: 1 })
    expect(quickSteps(45000)).toEqual({ big: 1000, small: 100 })
  })

  it('parses typed values', () => {
    expect(parseValueInput('15', 20)).toBe(15)
    expect(parseValueInput('-7', 20)).toBe(13)
    expect(parseValueInput('+3', 20)).toBe(23)
    expect(parseValueInput('abc', 20)).toBeNull()
    // the value itself (shown, stepped, edited in place): a sign is its own
    expect(parseValueInput('-7', 20, false)).toBe(-7)
    expect(parseValueInput('+3', 20, false)).toBe(3)
    expect(parseValueInput('=-7', 20)).toBe(-7)
    expect(parseValueInput('\u22124', 20)).toBe(16)
    expect(parseValueInput('-', 20)).toBeNull()
  })
})

describe('card styles per tab', () => {
  const looked = (id: number) => ({
    ...card(id, { style: 'face' }),
    looks: { full: { style: 'full' as const, picture: null, attributes: [] }, informative: { style: 'informative' as const, picture: null, attributes: [] } },
  })
  const content = (tabs: SceneTab[]): ActorsSceneContent => ({ active_tab: tabs[0].id, tab: tabs[0], tabs, cards: [looked(1), looked(2)] })

  it('draws each tab\'s cards in its own style (the DM building another tab sees that one\'s)', () => {
    const scene = content([tab({ id: 1, card_ids: [1, 2] }), tab({ id: 2, card_style: 'full', card_ids: [1, 2] })])
    expect(tabView(scene, 1).cards.map((c) => c.style)).toEqual(['face', 'face'])
    expect(tabView(scene, 2).cards.map((c) => c.style)).toEqual(['full', 'full'])
  })

  it('draws the card in evidence in its tab\'s evidence style, when that look came', () => {
    const c = looked(1)
    expect(inStyle(c, 'informative').style).toBe('informative')
    expect(inStyle(c, 'face')).toBe(c)
    expect(inStyle(c, 'none')).toBe(c) // not sent: as it is
  })
})

describe('scatter (plan 114)', () => {
  const spread = (n: number, seed = 1234, w = 1200, h = 700) => [...computeLayout(cards(n), 'scatter', w, h, 14, { seed }).values()]

  it('spreads the cards over the room, none over another, the same for the same seed', () => {
    const rects = spread(6)
    expect(rects).toHaveLength(6)
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)))
    rects.forEach((r) => { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(1200); expect(r.y + r.h).toBeLessThanOrEqual(700) })
    expect(spread(6)).toEqual(rects)
    expect(spread(6, 99)).not.toEqual(rects)
    expect(new Set(rects.map((r) => r.y)).size).toBeGreaterThan(2) // not in a row
  })

  it('makes the cards smaller when the room is full', () => {
    const few = spread(4), many = spread(30)
    expect(few[0].scale).toBe(1)
    expect(many[0].scale!).toBeLessThan(1)
    expect(many[0].scale!).toBeGreaterThanOrEqual(SCATTER_MIN_SCALE * 0.9)
    many.forEach((a, i) => many.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)))
    expect(spread(400)).toHaveLength(400) // past the smallest size they overlap, all still placed
  })

  it('reads the seed from the tab', () => {
    expect(tabLayout(tab({ seed: 5 })).options.seed).toBe(5)
  })
})

describe('float (plan 114)', () => {
  it('is off when the distance or the speed is 0', () => {
    expect(floatOf(1, 0, 50)).toBeNull()
    expect(floatOf(1, 20, 0)).toBeNull()
  })

  it('gives each card its own drift, within the distance, faster with more speed', () => {
    const all = Array.from({ length: 30 }, (_, i) => floatOf(i + 1, 20, 50)!)
    all.forEach((f) => { expect(Math.abs(f.dx)).toBeLessThanOrEqual(20); expect(Math.abs(f.dy)).toBeGreaterThanOrEqual(10); expect(f.startX).toBeLessThanOrEqual(0) })
    expect(new Set(all.map((f) => `${f.dx},${f.dy},${f.tx}`)).size).toBeGreaterThan(20)
    expect(all.some((f) => f.dx < 0) && all.some((f) => f.dx > 0)).toBe(true)
    expect(floatOf(3, 20, 50)).toEqual(all[2])
    expect(floatOf(3, 20, 100)!.tx).toBeLessThan(all[2].tx)
  })
})
