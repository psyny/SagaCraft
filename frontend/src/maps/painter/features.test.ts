import type { MapGrid, PaintFeature } from '../../api/types'
import { angleTo, boxCorners, clampSize, featureAt, featureBox, handleAt, inBox, knobPoint, snapAngle, snapPoint } from './features'
import { emptyPaint } from './data'
import { paintSprites } from './sprites'
import { TEST_PACK } from './testPack'

const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 6, rows: 4, auto: false, unit_size: 5, unit: 'mi', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const COLORS: [string, string, string] = ['#e6d8b8', '#8a6a4a', '#8a4a3a']
const mill = (changes: Partial<PaintFeature> = {}): PaintFeature => ({ id: 'f1', type: 'feature.windmill', tile: [1, 1], size: 1, variant: 0, colors: COLORS, ...changes })
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5))

describe("features' geometry (plan 78)", () => {
  it("boxes a feature's look: its parts at its size, around where it stands", () => {
    // the windmill (30×50, standing at 0.5 0.96; 0.6 tiles tall) and its sails (50×50 at their centre, 0.9 of it, 0.64 up)
    const box = featureBox(GRID, TEST_PACK, mill())!
    close([box.x, box.y, box.angle], [150, 150, 0])
    close([box.x0, box.x1, box.y0, box.y1], [-27, 27, -38.4 - 27, 0.04 * 60])
    const big = featureBox(GRID, TEST_PACK, mill({ size: 2, offset: [0.25, -0.5] }))!
    close([big.x, big.y, big.x0, big.y1], [175, 100, -54, 0.04 * 120])
    // mirrored: its left and right swap (here the same: centred); turned: its corners turn around its point
    const turned = featureBox(GRID, TEST_PACK, mill({ angle: 90 }))!
    close(boxCorners(turned)[0], [150 + 65.4, 150 - 27]) // the top left: now right of its point
    expect(inBox(turned, [200, 150])).toBe(true)
    expect(inBox(turned, [150, 100])).toBe(false)
    expect(featureBox(GRID, TEST_PACK, mill({ type: 'feature.nope' }))).toBeNull()
  })

  it('uses a measured plan-view footprint for both art and selection handles', () => {
    const type = {
      ...TEST_PACK.types.find((t) => t.key === 'feature.windmill')!,
      key: 'local.car',
      art: { height: 3.1, aspect: .42, variants: [[{ sprite: 'windmill' }]] },
    }
    const pack = { ...TEST_PACK, types: [type] }
    const feature = mill({ type: 'local.car', angle: 90 })
    const box = featureBox(GRID, pack, feature)!
    const [sprite] = paintSprites({ ...emptyPaint(), features: [feature] }, GRID, pack, true)
    close([box.x1 - box.x0, box.y1 - box.y0], [130.2, 310])
    close([sprite.w, sprite.h], [box.x1 - box.x0, box.y1 - box.y0])
  })

  it('finds the feature under a point: the one in front (nearer the bottom), overhead ones first', () => {
    const back = mill({ id: 'back', tile: [1, 1] })
    const front = mill({ id: 'front', tile: [1, 1], offset: [0, 0.2] })
    expect(featureAt(GRID, TEST_PACK, [back, front], [150, 120])?.id).toBe('front')
    expect(featureAt(GRID, TEST_PACK, [front, back], [150, 120])?.id).toBe('front')
    expect(featureAt(GRID, TEST_PACK, [back, front], [400, 300])).toBeNull()
    const birds: PaintFeature = { id: 'birds', type: 'feature.birds', tile: [1, 1], size: 2, variant: 0, colors: COLORS }
    expect(featureAt(GRID, TEST_PACK, [birds, front], [150, 145])?.id).toBe('birds')
  })

  it("snaps a point to a tile's centre, to its edges and corners too, or not at all", () => {
    expect(snapPoint(GRID, [180, 120], 'tiles')).toEqual({ tile: [1, 1], offset: [0, 0] })
    expect(snapPoint(GRID, [194, 196], 'edges')).toEqual({ tile: [1, 1], offset: [0.5, 0.5] }) // a corner
    expect(snapPoint(GRID, [150, 108], 'edges')).toEqual({ tile: [1, 1], offset: [0, -0.5] }) // an edge's middle
    expect(snapPoint(GRID, [160, 140], 'edges')).toEqual({ tile: [1, 1], offset: [0, 0] })
    expect(snapPoint(GRID, [181, 122], 'free')).toEqual({ tile: [1, 1], offset: [0.31, -0.28] })
    expect(snapPoint(GRID, [-10, 50], 'free')).toBeNull()
    const hex: MapGrid = { ...GRID, type: 'hex' }
    const spot = snapPoint(hex, [150, 150], 'edges')!
    expect(Math.hypot(...spot.offset)).toBeLessThanOrEqual(0.75)
  })

  it('turns by 15° (free: by tenths) and sizes from 25% to 400%; the knob above the box turns it, the corners size it', () => {
    expect([snapAngle(37), snapAngle(37.04, true), snapAngle(-15), snapAngle(360)]).toEqual([30, 37, 345, 0])
    expect([clampSize(0.1), clampSize(1.234), clampSize(9)]).toEqual([0.25, 1.25, 4])
    const box = featureBox(GRID, TEST_PACK, mill())!
    const knob = knobPoint(GRID, box)
    close(knob, [150, 150 - 65.4 - 40])
    expect(handleAt(GRID, box, knob)).toBe('turn')
    expect(handleAt(GRID, box, boxCorners(box)[2])).toBe('size')
    expect(handleAt(GRID, box, [150, 120])).toBeNull()
    expect(angleTo(box, [250, 150])).toBeCloseTo(90)
    expect(angleTo(box, [150, 50])).toBeCloseTo(0)
  })
})
