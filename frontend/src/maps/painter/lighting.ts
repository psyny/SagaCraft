import type { MapGrid, MapPaint, PaintPack, PaintLight } from '../../api/types'
import { inGrid, tileCenter } from '../geometry'
import { activeEffects, BOUND_CHANNELS, directions, ownEdges, rleDecode } from './data'
import { typeOf } from './pack'
import { featurePoint, seedOf } from './sprites'

export const LIGHT_PRESETS = ['steady', 'fireplace', 'torch', 'unstable', 'siren'] as const
export const LIGHT_SAMPLE_FLOATS = 19

interface LightSample { at: number; dx: number; dy: number; distance: number; power: number }
interface Footprint { key: string; samples: LightSample[] }
export type LightFootprints = Map<string, Footprint>

export function lightPoint(grid: MapGrid, light: Pick<PaintLight, 'tile' | 'offset'>): [number, number] {
  const [x, y] = tileCenter(grid, ...light.tile)
  return [x + light.offset[0] * grid.size, y + light.offset[1] * grid.size]
}

const rgb = (color: string) => [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16) / 255)

/** The static field's three bands retain the shared blocking, light directions, and contact shadows. */
export function lightField(paint: MapPaint, grid: MapGrid, pack: PaintPack): Uint8Array {
  return bakeLighting(paint, grid, pack).field
}

export function bakeLighting(paint: MapPaint, grid: MapGrid, pack: PaintPack, cache: LightFootprints = new Map()) {
  const { cols, rows, size } = grid
  const count = cols * rows
  const field = new Uint8Array(count * 12)
  const opened = rleDecode(paint.bound_open, count)
  const own = ownEdges(grid)
  const steps = [directions(grid, 0), directions(grid, 1)]
  const square = grid.type !== 'hex'
  const channel = (at: number, band = 0) => (at + band * count) * 4
  const byte = (value: number) => Math.round(Math.max(0, Math.min(value, 1)) * 255)
  own.forEach((direction, k) => {
    const edges = rleDecode(paint[BOUND_CHANNELS[k]], count)
    edges.forEach((entry, at) => {
      if (!entry) return
      const barrier = typeOf(pack, paint.palette[entry - 1]?.type)?.art.barrier
      if (!barrier || (barrier === 'door' && opened[at] & (1 << k))) return
      const c = at % cols, r = Math.floor(at / cols)
      const [dc, dr] = steps[r % 2][direction]
      if (!inGrid(grid, [c + dc, r + dr])) return
      const other = (r + dr) * cols + c + dc
      const reverse = (direction + (square ? 4 : 3)) % (square ? 8 : 6)
      field[channel(at, 1) + 3] |= 1 << direction
      field[channel(other, 1) + 3] |= 1 << reverse
      if (barrier !== 'window') {
        field[channel(at) + 3] |= 1 << direction
        field[channel(other) + 3] |= 1 << reverse
      }
    })
  })

  const occlusion = new Float32Array(count)
  const contacts = new Float32Array(count)
  for (const feature of paint.features) {
    const shape = typeOf(pack, feature.type)?.art.occlusion
    if (!shape?.radius) continue
    const [c, r] = feature.tile
    const [x, y] = featurePoint(grid, feature)
    const radius = shape.radius * feature.size
    const range = Math.ceil(radius + 1)
    const strength = Math.min(.72, shape.height * feature.size * .32)
    for (let row = Math.max(0, r - range); row <= Math.min(rows - 1, r + range); row++) {
      for (let col = Math.max(0, c - range); col <= Math.min(cols - 1, c + range); col++) {
        const [cx, cy] = tileCenter(grid, col, row)
        const dx = (x - cx) / size, dy = (y - cy) / size
        const distance = Math.hypot(dx, dy)
        const coverage = Math.max(0, 1 - distance / (radius + .45))
        const at = row * cols + col
        occlusion[at] = Math.max(occlusion[at], strength * coverage)
        const contact = strength * Math.max(0, 1 - distance / (radius + 1))
        if (contact > contacts[at]) {
          contacts[at] = contact
          field.set([byte(dx / 16 + .5), byte(dy / 16 + .5), byte(radius / 8), byte(strength)], channel(at, 2))
        }
      }
    }
  }

  const effects = activeEffects(paint, count, pack)
  const terrain = rleDecode(paint.tiles, count)
  const routes = (kind: 'road' | 'river') => {
    const types = rleDecode(paint[`${kind}_kinds`], count)
    rleDecode(paint[`${kind}s`], count).forEach((links, at) => { if (!links) types[at] = 0 })
    return types
  }
  const sources = [effects, terrain, routes('river'), routes('road')]
  const lights = paint.palette.map((entry) => {
    const art = typeOf(pack, entry.type)?.art
    const profile = art?.light ? { ...art.light, color: 0 } : art?.emission
    if (!profile) return null
    const color = rgb(entry.colors[profile.color])
    return { ...profile, rgb: color, strength: Math.max(...color) }
  })

  const energy = new Float32Array(count * 7)
  const visited = new Uint32Array(count)
  const queue = new Uint32Array(count)
  const distance = new Uint8Array(count)
  const transmission = new Float32Array(count)
  let tag = 0
  const reach = (start: number, x: number, y: number, radius: number, cutoff: number, visit: (sample: LightSample) => void) => {
    tag++
    queue[0] = start
    distance[start] = 0
    transmission[start] = 1
    visited[start] = tag
    let length = 1
    for (let head = 0; head < length; head++) {
      const at = queue[head], c = at % cols, r = Math.floor(at / cols)
      const [cx, cy] = tileCenter(grid, c, r)
      const dx = (x - cx) / size, dy = (y - cy) / size
      const direct = Math.hypot(dx, dy)
      const walked = distance[at]
      const aroundCorner = Math.max(0, walked - direct * (square ? 1.45 : 1.20))
      const power = Math.max(0, 1 - (direct + aroundCorner * .68) / radius) ** 1.5 * transmission[at]
      if (power <= cutoff) continue
      visit({ at, dx, dy, distance: direct / radius, power })
      if (walked >= Math.ceil(radius * 1.7)) continue
      const pass = transmission[at] * (at === start ? 1 : 1 - occlusion[at])
      const mask = field[channel(at) + 3]
      const neighbors = steps[r % 2]
      for (let d = 0; d < neighbors.length; d += square ? 2 : 1) {
        if (mask & (1 << d)) continue
        const [dc, dr] = neighbors[d]
        if (!inGrid(grid, [c + dc, r + dr])) continue
        const to = (r + dr) * cols + c + dc
        if (visited[to] === tag) continue
        visited[to] = tag
        queue[length++] = to
        distance[to] = walked + 1
        transmission[to] = pass
      }
    }
  }
  for (const tiles of sources) tiles.forEach((entry, at) => {
    const light = lights[entry - 1]
    if (!light) return
    const [x, y] = tileCenter(grid, at % cols, Math.floor(at / cols))
    reach(at, x, y, light.radius, .015 / light.intensity, (sample) => {
      const power = sample.power * light.intensity
      const offset = sample.at * 7
      for (let i = 0; i < 3; i++) energy[offset + i] += light.rgb[i] * power
      const weight = light.strength * power
      energy[offset + 3] += sample.dx * weight
      energy[offset + 4] += sample.dy * weight
      energy[offset + 5] += light.height * weight
      energy[offset + 6] += weight
    })
  })

  // Cache each source's propagation independently. Only walls or occluders inside its reach can change a mask.
  const placed = paint.lights ?? []
  const ids = new Set(placed.map((light) => light.id))
  for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id)
  const sourcesToDraw: { light: PaintLight; samples: LightSample[] }[] = []
  for (const light of placed) {
    const [col, row] = light.tile
    if (!light.on || !inGrid(grid, light.tile)) continue
    const [x, y] = lightPoint(grid, light)
    const range = Math.ceil(light.radius) + 2
    const signature = [cols, rows, grid.type, col, row, ...light.offset, light.radius].join(',')
    let geometry = ''
    for (let r = Math.max(0, row - range); r <= Math.min(rows - 1, row + range); r++) {
      for (let c = Math.max(0, col - range); c <= Math.min(cols - 1, col + range); c++) {
        const at = r * cols + c
        geometry += String.fromCharCode(field[channel(at) + 3], Math.round(occlusion[at] * 65535))
      }
    }
    const key = signature + ':' + geometry
    let footprint = cache.get(light.id)
    if (footprint?.key !== key) {
      const samples: LightSample[] = []
      reach(row * cols + col, x, y, light.radius, .003, (sample) => samples.push(sample))
      footprint = { key, samples }
      cache.set(light.id, footprint)
    }
    sourcesToDraw.push({ light, samples: footprint.samples })
  }
  for (let at = 0; at < count; at++) {
    const offset = at * 7
    const weight = energy[offset + 6] || 1
    for (let i = 0; i < 3; i++) field[channel(at) + i] = byte(energy[offset + i])
    field[channel(at, 1)] = byte(.5 + energy[offset + 3] / weight / 16)
    field[channel(at, 1) + 1] = byte(.5 + energy[offset + 4] / weight / 16)
    field[channel(at, 1) + 2] = byte(energy[offset + 5] / weight / 4)
  }
  const samples = new Float32Array(sourcesToDraw.reduce((count, source) => count + source.samples.length, 0) * LIGHT_SAMPLE_FLOATS)
  let at = 0
  let animated = false
  for (const { light, samples: footprint } of sourcesToDraw) {
    const animation = LIGHT_PRESETS.indexOf(light.animation)
    const seed = seedOf(light.id)
    const colors = light.colors.flatMap(rgb)
    animated ||= animation > 0
    for (const sample of footprint) {
      samples.set([sample.at % cols, Math.floor(sample.at / cols), sample.distance, sample.power * light.intensity,
        sample.dx, sample.dy, light.height, light.phase, animation, (seed & 1023) / 1024, ...colors], at)
      at += LIGHT_SAMPLE_FLOATS
    }
  }
  return { field, samples, animated }
}
