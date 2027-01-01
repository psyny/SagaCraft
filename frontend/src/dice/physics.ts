/**
 * The throw (pure, deterministic): not real rigid-body physics, just enough to look like dice flying and rolling.
 * Dice are balls in a box (the Set): gravity, bounces on the floor and the walls, pushes between dice, spin that
 * rolls with the motion on the floor and slows down. The same seed gives the same throw on every screen.
 *
 * Landing on a value: the whole throw is simulated first; then each die gets a fixed rotation in its own frame (`landing`)
 * so that its last pose shows its value face up. Applied to every frame, the motion looks the same, just "painted" so
 * it lands right. See dice/DiceScene.tsx.
 *
 * Plan 147: a throw may have a landing zone (`Zone`: a character's card). Its dice are aimed at it, roll to it if
 * they land short, and once in it stay in it (its edges are walls for them).
 */
import type { Vec } from './geometry'

export type Quat = [number, number, number, number] // x, y, z, w

export function seeded(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const qnorm = (q: Quat): Quat => {
  const l = Math.hypot(...q) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
export const qconj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]

/** Rotate a vector by a quaternion. */
export function rotate(q: Quat, v: Vec): Vec {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qconj(q))
  return [r[0], r[1], r[2]]
}

/** The shortest rotation taking unit vector a onto unit vector b. */
export function fromTo(a: Vec, b: Vec): Quat {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  if (d < -0.999999) {
    const axis: Vec = Math.abs(a[0]) < 0.9 ? [0, -a[2], a[1]] : [-a[2], 0, a[0]]
    const l = Math.hypot(...axis)
    return [axis[0] / l, axis[1] / l, axis[2] / l, 0]
  }
  const c: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  return qnorm([c[0], c[1], c[2], 1 + d])
}

export interface DieStart {
  /** Where it sits in the tray (x, z on the floor). */
  x: number
  z: number
  /** Ball radius for floor contact (the die's inradius) and between dice. */
  rest: number
  reach: number
}

export interface Frame { p: Vec[]; q: Quat[] }

const UP: Vec = [0, 1, 0]
const G = -32
const DT = 1 / 60
const MAX_STEPS = 360

/** A die already resting on the Set (an earlier roll): the new ones bounce off it; it doesn't move. */
export interface Obstacle { p: Vec; reach: number }

/** Where a throw lands (plan 147): a box on the floor, its middle and half sizes (world units, the throw's frame). */
export interface Zone { x: number; z: number; hw: number; hd: number }

/** How much floor one die needs in a landing zone, over its own footprint (room to roll and to be read). */
const ZONE_ROOM = 1.5

/**
 * Pure: the landing zone for `count` dice by a card (`card`, which may lie partly outside the box): the card when
 * they fit, else grown about its middle, keeping its shape, until they do; never larger than the box, and moved to
 * lie inside it. Null when the card's middle is outside the box: nothing to land by.
 */
export function landingZone(card: Zone, count: number, w: number, d: number, reach = 0.95): Zone | null {
  if (Math.abs(card.x) > w / 2 || Math.abs(card.z) > d / 2) return null
  let hw = Math.max(card.hw, reach * 1.2), hd = Math.max(card.hd, reach * 1.2)
  const need = Math.max(1, count) * (2 * reach) ** 2 * ZONE_ROOM
  if (4 * hw * hd < need) { const k = Math.sqrt(need / (4 * hw * hd)); hw *= k; hd *= k }
  // Too wide or too deep for the box: what one side loses the other takes
  if (hw > w / 2) { hd = Math.max(hd, need / (4 * (w / 2))); hw = w / 2 }
  if (hd > d / 2) { hw = Math.min(w / 2, Math.max(hw, need / (4 * (d / 2)))); hd = d / 2 }
  const x = Math.max(-w / 2 + hw, Math.min(w / 2 - hw, card.x)), z = Math.max(-d / 2 + hd, Math.min(d / 2 - hd, card.z))
  return { x, z, hw, hd }
}

/** A box on the screen (px). */
export interface Box { x: number; y: number; w: number; h: number }
const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * Pure: where a landing zone of `w` x `h` goes beside a card: under it, else over it, else on its left, else on its
 * right: the first place that is inside `bounds` (slid along the card to fit) and on no other card; each side is
 * tried with the zone as given, then turned (`h` x `w`: a tall zone may only fit lying down). Null: no room beside
 * it (the dice land on the card). `above` (a standee: it stands on the scene's floor among others): over its head,
 * in one row with the others' (over the tallest one's head, or as high as the scene goes).
 */
export function besideCard(card: Box, others: Box[], bounds: Box, w: number, h: number, gap = 6, above = false): Box | null {
  const slide = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
  if (above) {
    // One row for the whole scene: every standee's zone at the same height, over the tallest one's head (zones
    // may run into each other); with too little room there, as high as the scene goes. On the standee itself only
    // when that row would come down past the middle of it
    const top = Math.min(card.y, ...others.map((o) => o.y))
    for (const [zw, zh] of Math.abs(w - h) < 1 ? [[w, h]] : w >= h ? [[w, h], [h, w]] : [[h, w], [w, h]]) {
      if (zw > bounds.w || zh > bounds.h) continue
      const box: Box = { x: slide(card.x + card.w / 2 - zw / 2, bounds.x, bounds.x + bounds.w - zw), y: Math.max(bounds.y, top - gap - zh), w: zw, h: zh }
      if (box.y + box.h <= card.y + card.h / 2) return box
    }
    return null
  }
  const fits = (b: Box) => b.x >= bounds.x - 0.5 && b.y >= bounds.y - 0.5 && b.x + b.w <= bounds.x + bounds.w + 0.5 && b.y + b.h <= bounds.y + bounds.h + 0.5
    && !meets(b, card) && !others.some((o) => meets(b, o))
  for (let side = 0; side < 4; side++) {
    for (const [zw, zh] of Math.abs(w - h) < 1 ? [[w, h]] : [[w, h], [h, w]]) {
      if (zw > bounds.w || zh > bounds.h) continue
      const x = slide(card.x + card.w / 2 - zw / 2, bounds.x, bounds.x + bounds.w - zw), y = slide(card.y + card.h / 2 - zh / 2, bounds.y, bounds.y + bounds.h - zh)
      const box: Box = side === 0 ? { x, y: card.y + card.h + gap, w: zw, h: zh } : side === 1 ? { x, y: card.y - gap - zh, w: zw, h: zh }
        : side === 2 ? { x: card.x - gap - zw, y, w: zw, h: zh } : { x: card.x + card.w + gap, y, w: zw, h: zh }
      if (fits(box)) return box
    }
  }
  return null
}

/** Simulate a throw from the tray: the frames (every 1/60 s) until every die rests. Box: x in ±w/2, z in ±d/2. With
 *  a `zone`, the dice are thrown at it and stay in it. */
export function simulate(dice: DieStart[], w: number, d: number, seed: number, obstacles: Obstacle[] = [], zone?: Zone | null): Frame[] {
  const rnd = seeded(seed)
  const range = (a: number, b: number) => a + (b - a) * rnd()
  const p: Vec[] = dice.map((s) => [s.x, s.rest + 0.2, s.z])
  const v: Vec[] = dice.map((s) => {
    if (!zone) return [range(-0.35, 0.35) * w, range(9, 14), -range(1.1, 1.7) * d]
    // Aimed: its first flight ends most of the way to a place in the zone, its bounces take it the rest
    const tx = zone.x + range(-0.6, 0.6) * zone.hw, up = range(9, 14), tz = zone.z + range(-0.6, 0.6) * zone.hd
    const flight = (2 * up) / -G
    return [((tx - s.x) * 0.7) / flight, up, ((tz - s.z) * 0.7) / flight]
  })
  const held = dice.map(() => false) // in its zone: it stays there
  const q: Quat[] = dice.map(() => qnorm([range(-1, 1), range(-1, 1), range(-1, 1), range(-1, 1)]))
  const spin: Vec[] = dice.map(() => [range(-18, 18), range(-18, 18), range(-18, 18)])
  const still = dice.map(() => 0)
  const frames: Frame[] = []
  for (let step = 0; step < MAX_STEPS; step++) {
    for (let i = 0; i < dice.length; i++) {
      if (still[i] > 20) continue
      const r = dice[i].rest
      v[i][1] += G * DT
      for (let k = 0; k < 3; k++) p[i][k] += v[i][k] * DT
      // Floor: bounce, friction, and roll with the motion
      if (p[i][1] < r) {
        p[i][1] = r
        v[i][1] = Math.abs(v[i][1]) > 1.5 ? -v[i][1] * 0.42 : 0
        v[i][0] *= 0.9
        v[i][2] *= 0.9
        if (zone && !held[i]) { // short of its zone (or past it): it rolls there
          const tx = zone.x - p[i][0], tz = zone.z - p[i][2], far = Math.hypot(tx, tz) || 1
          v[i][0] += (tx / far) * 0.9
          v[i][2] += (tz / far) * 0.9
        }
        const roll: Vec = [v[i][2] / r, 0, -v[i][0] / r] // up × v, over the radius
        for (let k = 0; k < 3; k++) spin[i][k] = spin[i][k] * 0.75 + roll[k] * 0.25
      }
      // Walls
      const hx = w / 2 - dice[i].reach, hz = d / 2 - dice[i].reach
      if (p[i][0] < -hx || p[i][0] > hx) { p[i][0] = Math.max(-hx, Math.min(hx, p[i][0])); v[i][0] *= -0.6 }
      if (p[i][2] < -hz || p[i][2] > hz) { p[i][2] = Math.max(-hz, Math.min(hz, p[i][2])); v[i][2] *= -0.6 }
      if (zone) {
        // The zone's own walls, for a die that is in it (softer than the Set's: it came to stop here)
        const zx = Math.max(0.05, zone.hw - dice[i].reach), zz = Math.max(0.05, zone.hd - dice[i].reach)
        const ox = p[i][0] - zone.x, oz = p[i][2] - zone.z
        if (!held[i] && Math.abs(ox) <= zx && Math.abs(oz) <= zz) held[i] = true
        if (held[i]) {
          if (Math.abs(ox) > zx) { p[i][0] = zone.x + Math.sign(ox) * zx; v[i][0] *= -0.45 }
          if (Math.abs(oz) > zz) { p[i][2] = zone.z + Math.sign(oz) * zz; v[i][2] *= -0.45 }
        }
      }
      for (let k = 0; k < 3; k++) spin[i][k] *= 0.992
      // Spin: q' = q + ½ ω q dt
      const dq = qmul([spin[i][0], spin[i][1], spin[i][2], 0], q[i])
      q[i] = qnorm([q[i][0] + dq[0] * DT / 2, q[i][1] + dq[1] * DT / 2, q[i][2] + dq[2] * DT / 2, q[i][3] + dq[3] * DT / 2])
      const speed = Math.hypot(...v[i]) + Math.hypot(...spin[i]) * 0.05
      still[i] = p[i][1] <= r + 1e-3 && speed < 0.6 && (!zone || held[i]) ? still[i] + 1 : 0
      if (still[i] > 20) { v[i] = [0, 0, 0]; spin[i] = [0, 0, 0] }
    }
    // Dice push each other apart (and trade some speed)
    for (let i = 0; i < dice.length; i++) {
      for (let j = i + 1; j < dice.length; j++) {
        const min = dice[i].reach + dice[j].reach
        const dx: Vec = [p[j][0] - p[i][0], p[j][1] - p[i][1], p[j][2] - p[i][2]]
        const dist = Math.hypot(...dx)
        if (dist >= min || dist === 0) continue
        const n: Vec = [dx[0] / dist, dx[1] / dist, dx[2] / dist]
        const push = (min - dist) / 2
        for (let k = 0; k < 3; k++) { p[i][k] -= n[k] * push; p[j][k] += n[k] * push }
        const rel = (v[j][0] - v[i][0]) * n[0] + (v[j][1] - v[i][1]) * n[1] + (v[j][2] - v[i][2]) * n[2]
        if (rel < 0) {
          for (let k = 0; k < 3; k++) { v[i][k] += n[k] * rel * 0.85; v[j][k] -= n[k] * rel * 0.85 }
          still[i] = still[j] = 0
        }
      }
    }
    // Dice already on the Set: pushed off them (they stay put), bouncing back
    for (let i = 0; i < dice.length; i++) {
      for (const o of obstacles) {
        const min = dice[i].reach + o.reach
        const dx: Vec = [p[i][0] - o.p[0], p[i][1] - o.p[1], p[i][2] - o.p[2]]
        const dist = Math.hypot(...dx)
        if (dist >= min || dist === 0) continue
        const n: Vec = [dx[0] / dist, dx[1] / dist, dx[2] / dist]
        for (let k = 0; k < 3; k++) p[i][k] += n[k] * (min - dist)
        const into = v[i][0] * n[0] + v[i][1] * n[1] + v[i][2] * n[2]
        if (into < 0) {
          for (let k = 0; k < 3; k++) v[i][k] -= n[k] * into * 1.6
          still[i] = 0
        }
      }
    }
    frames.push({ p: p.map((x) => [...x] as Vec), q: q.map((x) => [...x] as Quat) })
    if (still.every((s) => s > 20)) break
  }
  return frames
}

/** The fixed rotation (in the die's frame) that makes its last pose show `faceNormal` straight up; with `faceUp` (the
 * way the face's number points), also turned about that normal so the number reads upright: pointing to `screenUp`. */
export function landing(last: Quat, faceNormal: Vec, faceUp?: Vec, screenUp: Vec = [0, 0, -1]): Quat {
  const up = rotate(qconj(last), UP) // which way "up" is in the die's own frame at the end
  const land = fromTo(faceNormal, up)
  if (!faceUp) return land
  const w = rotate(qmul(last, land), faceUp) // where the number points at rest (level)
  const angle = Math.atan2(w[2] * screenUp[0] - w[0] * screenUp[2], w[0] * screenUp[0] + w[2] * screenUp[2])
  const s = Math.sin(angle / 2)
  return qmul(land, [faceNormal[0] * s, faceNormal[1] * s, faceNormal[2] * s, Math.cos(angle / 2)])
}
