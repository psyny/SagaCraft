import { rleDecode } from './data'
import { typeOf } from './pack'
import { TEST_PACK } from './testPack'
import { brushPicture, sceneOf } from './thumbnails'

const type = (key: string) => typeOf(TEST_PACK, key)!
const painted = (encoded: string) => [...rleDecode(encoded, 9)].filter(Boolean).length

describe("the brush picker's pictures (plan 79)", () => {
  it('paint each kind its way: a patch, a road across, a wall with a corner, a feature alone and framed', () => {
    const terrain = sceneOf(TEST_PACK, type('ground.grass'))!
    expect(painted(terrain.paint.tiles)).toBe(9)
    expect(terrain.light.night).toBe(0) // by day
    expect(painted(sceneOf(TEST_PACK, type('trees.pine'))!.paint.scenery)).toBe(9)
    const road = sceneOf(TEST_PACK, type('road.dirt'))!
    expect(painted(road.paint.roads)).toBe(3)
    const wall = sceneOf(TEST_PACK, type('wall.castle'))!
    expect(painted(wall.paint.bounds_0) + painted(wall.paint.bounds_1)).toBe(4) // two along, two down
    const mill = sceneOf(TEST_PACK, type('feature.windmill'))!
    expect(mill.paint.features).toHaveLength(1)
    // framed by its box (54 × 67.8 px at a 64 px tile... here scaled by the picture's tile): square, around it
    expect(mill.view.w).toBe(mill.view.h)
    expect(mill.view.x).toBeLessThan(96)
    expect(mill.view.x + mill.view.w).toBeGreaterThan(96)
    // effects seen only at night: at night
    expect(sceneOf(TEST_PACK, type('lights.fireflies'))!.light.night).toBeGreaterThan(0.5)
    expect(sceneOf(TEST_PACK, type('mists.ground'))!.light.night).toBe(0)
  })

  it('draw nothing without WebGL (the card shows the colours)', async () => {
    expect(await brushPicture(TEST_PACK, type('ground.grass'), 'world')).toBeNull()
  })
})
