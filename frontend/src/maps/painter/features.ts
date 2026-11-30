/**
 * Features' geometry for the Features tool (plan 78): a feature's box on the map (its look's parts at its size,
 * mirrored, turned around where it stands), the feature under a point (the nearest in front), where a point snaps
 * (tiles' centres; centres, edges' middles and corners; free), and the box's handles (corners: size; the knob above
 * it: turn).
 */
import type { MapGrid, PaintFeature, PaintPack } from '../../api/types'
import { inGrid, tileAt, tileCenter, tilePolygon, type Point, type Tile } from '../geometry'
import { typeOf } from './pack'
import { featurePoint, packSpriteShape } from './sprites'

/** How placing and moving snap: to tiles' centres, also to edges' middles and corners, or not at all. */
export type FeatureSnap = 'tiles' | 'edges' | 'free'

/** What's needed to draw a feature's box (a placed one, or the next one to paint). */
export type FeatureShape = Pick<PaintFeature, 'type' | 'tile' | 'size' | 'variant' | 'angle' | 'flip' | 'offset'>

/** A feature's box: where it stands (map px) and its turn (radians, clockwise); around that point before the turn,
 *  its left, top, right and bottom (map px). */
export interface FeatureBox { x: number; y: number; angle: number; x0: number; y0: number; x1: number; y1: number }

const mod = (n: number, m: number) => ((n % m) + m) % m

export function featureBox(grid: MapGrid, pack: PaintPack | null, f: FeatureShape): FeatureBox | null {
  const type = typeOf(pack, f.type)
  const variants = type?.art.variants
  if (!pack || !type || !variants?.length) return null
  const H = (type.art.height ?? 0.5) * f.size * grid.size
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const part of variants[mod(f.variant, variants.length)]) {
    const shape = packSpriteShape(pack, part.sprite)
    const h = (part.size ?? 1) * H
    const w = h * (type.art.aspect ?? (shape ? shape.w / shape.h : 1))
    const ax = shape ? (part.flip ? 1 - shape.ax : shape.ax) : 0.5
    const ay = shape ? shape.ay : 1
    const [atx, aty] = part.at ?? [0, 0]
    // (a flock: its birds scattered around it; sprites.ts)
    const [sx, sy] = (part.count ?? 1) > 1 ? [H * 2, H * 1.5] : [0, 0]
    x0 = Math.min(x0, atx * H - ax * w - sx); x1 = Math.max(x1, atx * H + (1 - ax) * w + sx)
    y0 = Math.min(y0, aty * H - ay * h - sy); y1 = Math.max(y1, aty * H + (1 - ay) * h + sy)
  }
  if (!Number.isFinite(x0)) return null
  if (f.flip) [x0, x1] = [-x1, -x0]
  const [x, y] = featurePoint(grid, f)
  return { x, y, angle: ((f.angle ?? 0) * Math.PI) / 180, x0, y0, x1, y1 }
}

/** A point around a box's point, before its turn, on the map. */
export function boxPoint(box: FeatureBox, lx: number, ly: number): Point {
  const c = Math.cos(box.angle), s = Math.sin(box.angle)
  return [box.x + lx * c - ly * s, box.y + lx * s + ly * c]
}

/** A map point in a box's own frame (around its point, before its turn). */
export function boxLocal(box: FeatureBox, [px, py]: Point): Point {
  const dx = px - box.x, dy = py - box.y
  const c = Math.cos(box.angle), s = Math.sin(box.angle)
  return [dx * c + dy * s, -dx * s + dy * c]
}

/** The box's four corners on the map (top left, top right, bottom right, bottom left). */
export const boxCorners = (box: FeatureBox): Point[] =>
  [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].map(([lx, ly]) => boxPoint(box, lx, ly))

/** Is a point in a box (`margin` map px around it)? */
export function inBox(box: FeatureBox, point: Point, margin = 0): boolean {
  const [lx, ly] = boxLocal(box, point)
  return lx >= box.x0 - margin && lx <= box.x1 + margin && ly >= box.y0 - margin && ly <= box.y1 + margin
}

/** The handles' size and the turn knob's distance above the box (map px). */
export const handleSize = (grid: MapGrid) => grid.size * 0.09
export const knobReach = (grid: MapGrid) => grid.size * 0.4

/** The turn knob: above the middle of the box's top, turning with it. */
export const knobPoint = (grid: MapGrid, box: FeatureBox): Point => boxPoint(box, (box.x0 + box.x1) / 2, box.y0 - knobReach(grid))

/** A selected feature's handle under a point: a corner (size) or the knob (turn). */
export function handleAt(grid: MapGrid, box: FeatureBox, point: Point): 'turn' | 'size' | null {
  const reach = handleSize(grid) * 1.8
  const near = ([x, y]: Point) => Math.hypot(x - point[0], y - point[1]) <= reach
  if (near(knobPoint(grid, box))) return 'turn'
  return boxCorners(box).some(near) ? 'size' : null
}

/** The feature under a point: of those whose box holds it, the one drawn in front (overhead ones, then the nearest,
 *  then the last placed). */
export function featureAt(grid: MapGrid, pack: PaintPack | null, features: PaintFeature[], point: Point): PaintFeature | null {
  let best: PaintFeature | null = null
  let bestDepth = -Infinity
  features.forEach((f, i) => {
    const box = featureBox(grid, pack, f)
    if (!box || !inBox(box, point, grid.size * 0.04)) return
    const depth = (typeOf(pack, f.type)?.art.overhead ? 1e9 : 0) + box.y + i * 1e-6
    if (depth > bestDepth) { bestDepth = depth; best = f }
  })
  return best
}

const round3 = (v: number) => Math.round(v * 1000) / 1000

/** Where a point puts a feature: its tile and offset from the tile's centre (tile sizes), snapped (null: off the
 *  grid). */
export function snapPoint(grid: MapGrid, [px, py]: Point, snap: FeatureSnap): { tile: Tile; offset: [number, number] } | null {
  const tile = tileAt(grid, px, py)
  if (!inGrid(grid, tile)) return null
  const [cx, cy] = tileCenter(grid, tile[0], tile[1])
  if (snap === 'tiles') return { tile, offset: [0, 0] }
  let [x, y] = [px, py]
  if (snap === 'edges') {
    const corners = tilePolygon(grid, tile[0], tile[1])
    const spots: Point[] = [[cx, cy], ...corners, ...corners.map((a, i) => {
      const b = corners[(i + 1) % corners.length]
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point
    })]
    let best = Infinity
    for (const [sx, sy] of spots) {
      const d = Math.hypot(sx - px, sy - py)
      if (d < best) { best = d; [x, y] = [sx, sy] }
    }
  }
  const limit = 0.75
  const clamp = (v: number) => Math.max(-limit, Math.min(limit, round3(v)))
  return { tile, offset: [clamp((x - cx) / grid.size), clamp((y - cy) / grid.size)] }
}

/** A turn in degrees, [0, 360), by 15° (free: by tenths). */
export function snapAngle(degrees: number, free = false): number {
  return mod(free ? Math.round(degrees * 10) / 10 : Math.round(degrees / 15) * 15, 360)
}

/** The angle (degrees, clockwise from up) from a feature's point to a pointer: the knob's turn. */
export const angleTo = (box: FeatureBox, [px, py]: Point) => (Math.atan2(py - box.y, px - box.x) * 180) / Math.PI + 90

/** A size from 0.25 to 4, by twentieths. */
export const clampSize = (size: number) => Math.max(0.25, Math.min(4, Math.round(size * 20) / 20))
