/**
 * What a map's weather falls onto (plan 87), made from its painting (pure, deterministic; memoised by the caller):
 *
 * - **Things**: what the painter stands on the map (maps/painter/sprites.ts: scenery, features, boundaries' walls),
 *   not particles, glows, waterfalls nor overhead things (birds, clouds). A drop over one lands on its top:
 *   - world maps (seen from the front and a little above): a picture's crown is a dome over its foot (as wide as the
 *     picture), so a drop lands higher near its middle; seen on the screen, the landings cover the picture;
 *   - local maps (seen from straight above): the picture's footprint, at its height;
 *   - walls (boxes): their top, along their edge.
 * - **Liquids**: terrain types that are fluid (`art.fluid`: water, or lava by `art.liquid`), and rivers along their
 *   channels (from a tile's middle to each joined edge, as wide as drawn).
 * - What **hides** the ground behind it, on world maps: a standing picture's body (an ellipse in it) and a wall's face,
 *   for ground points behind their foot.
 *
 * Heights are the weather's (maps/weather/weatherSim.ts): a height z goes 0.75 z up the screen, while the painter
 * draws a picture's height straight up; a top `rise` map px up the screen is at z = rise / 0.75.
 */
import type { MapGrid, MapPaint, PaintPack } from '../../api/types'
import { inGrid, tileAt, tileCenter } from '../geometry'
import { directions, rleDecode } from '../painter/data'
import { typeOf } from '../painter/pack'
import { paintSprites, type Sprite } from '../painter/sprites'
import type { Landing, LandingKind, WeatherSurface } from './weatherSim'

/** A thing's top, where drops land: a dome (world maps) or a flat footprint (local maps), or a wall's top. */
interface Top {
  x: number; y: number
  /** Dome: its radius; footprint: its half sizes and turn. */
  rx: number; ry: number; angle: number
  /** Dome: the crown's top (map px up the screen) and its middle; footprint, wall: its height (map px). */
  top: number; middle: number
  dome: boolean
  /** A wall: to (qx, qy), half its thickness in rx. */
  wall?: { qx: number; qy: number }
}

/** What hides the ground behind it (world maps): a picture's body (an ellipse, map px) or a wall's face; its foot. */
interface Hider { x: number; y: number; rx: number; ry: number; foot: number; wall?: { qx: number; qy: number; h: number } }

const LIQUID: Record<string, LandingKind> = { 1: 'water', 2: 'lava' }
const OBLIQUE = 0.75

/** Buckets on a square lattice of the grid's size, so a lookup checks only what's near. */
class Buckets<T> {
  private cells = new Map<number, T[]>()
  constructor(private grid: MapGrid) {}
  private key(cx: number, cy: number) { return (cy + 2048) * 8192 + (cx + 2048) }
  private cell(v: number, o: number) { return Math.floor((v - o) / this.grid.size) }
  add(item: T, x0: number, y0: number, x1: number, y1: number) {
    const { grid } = this
    for (let cy = this.cell(y0, grid.y); cy <= this.cell(y1, grid.y); cy++) {
      for (let cx = this.cell(x0, grid.x); cx <= this.cell(x1, grid.x); cx++) {
        const k = this.key(cx, cy)
        const list = this.cells.get(k)
        if (list) list.push(item)
        else this.cells.set(k, [item])
      }
    }
  }
  at(x: number, y: number): T[] { return this.cells.get(this.key(this.cell(x, this.grid.x), this.cell(y, this.grid.y))) ?? [] }
}

/** The distance from p to the segment a-b, and where along it (0..1). */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}

/** Is the sprite a thing drops land on? Pictures and walls; not particles, glows, waterfalls, nor what flies or drifts
 *  overhead; nor what's too small to matter (grass tufts). */
function solid(s: Sprite, grid: MapGrid): boolean {
  if (s.particle || s.glow || s.fall) return false
  if (s.box) return s.h > grid.size * 0.02
  if (s.depth >= 1e8 || s.motion !== 0) return false
  return Math.max(s.w, s.h) > grid.size * 0.15
}

export function weatherSurface(paint: MapPaint | null, grid: MapGrid, pack: PaintPack | null, local: boolean,
  sprites?: Sprite[]): WeatherSurface {
  const n = grid.cols * grid.rows
  const liquid = new Uint8Array(n)
  const rivers = new Uint8Array(n)
  const riverKind = new Uint8Array(n)
  const riverWidth: number[] = []
  if (paint && pack && grid.type !== 'none') {
    const liquidOf = (entry: number): number => {
      const type = typeOf(pack, paint.palette[entry - 1]?.type)
      if (!type) return 0
      return type.art.liquid === 'lava' || type.art.look === 'lava' ? 2 : 1
    }
    const tiles = rleDecode(paint.tiles, n)
    const fluid = paint.palette.map((e, i) => (typeOf(pack, e.type)?.art.fluid ? liquidOf(i + 1) : 0))
    for (let i = 0; i < n; i++) liquid[i] = tiles[i] ? fluid[tiles[i] - 1] ?? 0 : 0
    const masks = rleDecode(paint.rivers, n)
    const kinds = rleDecode(paint.river_kinds, n)
    for (let i = 0; i < n; i++) {
      if (!masks[i] || !kinds[i]) continue
      rivers[i] = masks[i]
      riverKind[i] = liquidOf(kinds[i])
      const entry = paint.palette[kinds[i] - 1]
      const width = (typeOf(pack, entry?.type)?.art.width ?? 0.06) * (entry?.width ?? 1)
      riverWidth[i] = Math.max(0.05, width * 1.4) * grid.size
    }
  }

  const tops = new Buckets<Top>(grid)
  const hiders = new Buckets<Hider>(grid)
  for (const s of sprites ?? paintSprites(paint, grid, pack, local)) {
    if (!solid(s, grid)) continue
    if (s.box) {
      const half = Math.max(s.box.thick / 2, grid.size * 0.04)
      const top: Top = { x: s.x, y: s.y, rx: half, ry: half, angle: 0, top: s.h, middle: 0, dome: false, wall: { qx: s.box.qx, qy: s.box.qy } }
      tops.add(top, Math.min(s.x, s.box.qx) - half, Math.min(s.y, s.box.qy) - half, Math.max(s.x, s.box.qx) + half, Math.max(s.y, s.box.qy) + half)
      if (!local && Math.abs(s.box.qx - s.x) > half) {
        hiders.add({ x: s.x, y: s.y, rx: 0, ry: 0, foot: Math.max(s.y, s.box.qy), wall: { qx: s.box.qx, qy: s.box.qy, h: s.h } },
          Math.min(s.x, s.box.qx), Math.min(s.y, s.box.qy) - s.h, Math.max(s.x, s.box.qx), Math.max(s.y, s.box.qy))
      }
      continue
    }
    // the picture's middle (its box around its anchor), turned with it
    const angle = s.angle ?? 0
    const ox = (0.5 - s.ax) * s.w, oy = (0.5 - s.ay) * s.h
    const cx = s.x + ox * Math.cos(angle) - oy * Math.sin(angle), cy = s.y + ox * Math.sin(angle) + oy * Math.cos(angle)
    if (local) {
      // seen from above: its footprint, at its height (its light height, else most of a tile)
      const rx = s.w * 0.45, ry = s.h * 0.45
      const r = Math.max(rx, ry)
      tops.add({ x: cx, y: cy, rx, ry, angle, top: (s.lightHeight || 0.8) * grid.size, middle: 0, dome: false }, cx - r, cy - r, cx + r, cy + r)
      continue
    }
    // standing: its crown a dome over its foot, as wide as the picture; its top at the picture's top
    const R = s.w * 0.45
    const rise = s.ay * s.h
    tops.add({ x: s.x, y: s.y, rx: R, ry: R, angle: 0, top: rise, middle: Math.max(0, rise - R), dome: true }, s.x - R, s.y - R, s.x + R, s.y + R)
    // its body hides the ground behind its foot
    const brx = s.w * 0.42, bry = s.h * 0.46
    hiders.add({ x: cx, y: cy, rx: brx, ry: bry, foot: s.y }, cx - brx, cy - bry, cx + brx, Math.min(cy + bry, s.y))
  }

  const groundAt = (x: number, y: number): LandingKind => {
    const [c, r] = tileAt(grid, x, y)
    if (!inGrid(grid, [c, r])) return 'ground'
    const i = r * grid.cols + c
    if (liquid[i]) return LIQUID[liquid[i]]
    if (rivers[i]) {
      const [tx, ty] = tileCenter(grid, c, r)
      const dirs = directions(grid, r)
      for (let d = 0; d < dirs.length; d++) {
        if (!(rivers[i] & (1 << d))) continue
        const [nx, ny] = tileCenter(grid, c + dirs[d][0], r + dirs[d][1])
        if (toSegment(x, y, tx, ty, (tx + nx) / 2, (ty + ny) / 2) <= riverWidth[i]) return LIQUID[riverKind[i]] ?? 'water'
      }
    }
    return 'ground'
  }

  const thingAt = (x: number, y: number): number | null => {
    let best: number | null = null
    for (const t of tops.at(x, y)) {
      let z: number | null = null
      if (t.wall) {
        if (toSegment(x, y, t.x, t.y, t.wall.qx, t.wall.qy) <= t.rx) z = local ? t.top : t.top / OBLIQUE
      } else if (t.dome) {
        const d = Math.hypot(x - t.x, y - t.y)
        if (d <= t.rx) z = (t.middle + Math.sqrt(Math.max(0, t.rx * t.rx - d * d)) * Math.min(1, t.top / Math.max(t.rx, 1e-6))) / OBLIQUE
      } else {
        const c = Math.cos(-t.angle), s = Math.sin(-t.angle)
        const lx = (x - t.x) * c - (y - t.y) * s, ly = (x - t.x) * s + (y - t.y) * c
        if ((lx / t.rx) ** 2 + (ly / t.ry) ** 2 <= 1) z = t.top
      }
      if (z !== null && (best === null || z > best)) best = z
    }
    return best
  }

  return {
    at(x: number, y: number, things = true): Landing {
      if (things) {
        const z = thingAt(x, y)
        if (z !== null) return { on: 'thing', z }
      }
      return { on: groundAt(x, y), z: 0 }
    },
    hidden(x: number, y: number): boolean {
      if (local) return false
      for (const h of hiders.at(x, y)) {
        if (y >= h.foot) continue
        if (h.wall) {
          const { qx, qy } = h.wall
          const t = (x - h.x) / (qx - h.x)
          if (t < 0 || t > 1) continue
          const wy = h.y + (qy - h.y) * t
          if (y < wy && y >= wy - h.wall.h) return true
        } else if (((x - h.x) / h.rx) ** 2 + ((y - h.y) / h.ry) ** 2 <= 1) {
          return true
        }
      }
      return false
    },
  }
}
