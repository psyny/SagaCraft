import type { MapGrid, MapPaint, MapToken } from '../../api/types'
import { emptyPaint, rleEncode, withConnections, withEdges, withTiles, withTurned } from './data'
import { layersAt, mostPerTile, ownPerTile, PARTICLE_MOTIONS, PARTICLE_SHAPES, paintSprites, cutawayOpacity, spriteShape } from './sprites'
import { occupiedCharacterTiles } from './cutaways'
import { neighbours } from '../geometry'
import { packForMapKind, typeOf } from './pack'
import { densityHint } from './tools'
import { TEST_PACK } from './testPack'

const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 8, rows: 6, auto: false, unit_size: 5, unit: 'mi', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const PINE = { type: 'trees.pine', colors: ['#5d7c4c', '#2f4632', '#6b4e2e'] as [string, string, string] }
const CASTLE = { type: 'settlement.castle', colors: ['#c9c1b2', '#55607a', '#b23a3a'] as [string, string, string] }
const block = (c0: number, r0: number, w: number, h: number) => Array.from({ length: w * h }, (_, i) => [c0 + (i % w), r0 + Math.floor(i / w)] as [number, number])

describe("the painter's sprites (plan 48)", () => {
  it("read a sprite's shape from its SVG: its box, where it stands, whether it lights up at night", () => {
    expect(spriteShape(TEST_PACK.sprites['pine-1'])).toEqual({ w: 40, h: 64, ax: 0.5, ay: 0.94, night: false, glow: false })
    expect(spriteShape(TEST_PACK.sprites['keep-1'])?.night).toBe(true)
    expect(spriteShape('<svg></svg>')).toBeNull()
  })

  it('shows stumps and shorter walls beside visible characters on either grid', () => {
    const wall = typeOf(TEST_PACK, 'wall.castle')!
    const colors = wall.colors
    const pack = { ...TEST_PACK, types: TEST_PACK.types.map((t) => t === wall ? { ...wall, art: { ...wall.art, short: { height: 0.08 } } } : t) }
    const character: MapToken = { id: 'pc', kind: 'character', tile: [1, 1], size: 1, name: 'Scout', icon: null, color: '#fff', style: 'simple' }
    for (const type of ['square', 'hex'] as const) {
      const grid = { ...GRID, type }
      const paint = withEdges({ ...emptyPaint(), features: [{ id: 'oak', type: 'feature.oak', tile: [2, 2], size: 1, variant: 0, colors }] },
        grid, { type: wall.key, colors }, [[2, 2, 0], [5, 2, 0]])
      const local = paintSprites(paint, grid, pack, true)
      expect(local.filter((s) => s.box).every((s) => s.box?.plan)).toBe(true)
      const draw = (tokens: MapToken[]) => {
        const occupied = occupiedCharacterTiles(grid, tokens)
        return local.filter((sprite) => cutawayOpacity(sprite, occupied))
      }
      const [adjacent] = neighbours(grid, 2, 2)
      expect(draw([{ ...character, tile: adjacent }]).some((s) => s.name === 'stump')).toBe(true)
      expect(draw([{ ...character, kind: 'item', tile: adjacent }]).some((s) => s.name === 'stump')).toBe(false)
      const bordering = draw([{ ...character, tile: [3, 2] }])
      expect(bordering.find((s) => s.name === 'stump')).toMatchObject({ colors, h: 30 })
      expect(bordering.filter((s) => s.box).map((s) => Math.round(s.h)).sort((a, b) => a - b)).toEqual([8, 18])
      expect(draw([]).filter((s) => s.box).every((s) => Math.round(s.h) === 18)).toBe(true)
      expect(paintSprites(paint, grid, pack).every((s) => !s.cutaway)).toBe(true)
    }
    expect(occupiedCharacterTiles(GRID, [{ ...character, size: 2 }], { id: 'pc', tile: [3, 2] })).toEqual(new Set([19, 20, 27, 28]))
  })

  it('uses local art for a shared brush and lowers painted canopies near a character', () => {
    const pine = typeOf(TEST_PACK, PINE.type)!
    const pack = { ...TEST_PACK, types: [{
      ...pine,
      local_art: {
        layers: [{ sprites: ['pine-1'], height: [1.8, 1.8] as [number, number], spacing: 1, keep: 1, placement: 'tile' as const }],
        short: { sprite: 'stump', height: 0.45 },
      },
    }] }
    const localPack = packForMapKind(pack, 'local')
    const paint = withTiles(emptyPaint(), GRID, PINE, [[2, 2]], 'scenery')
    const sprites = paintSprites(paint, GRID, localPack, true)
    const clear = sprites.filter((s) => cutawayOpacity(s, new Set()))
    const near = sprites.filter((s) => cutawayOpacity(s, new Set([2 * GRID.cols + 3])))
    expect(clear.map((s) => [s.name, s.h])).toEqual([['pine-1', 180]])
    expect(near.map((s) => [s.name, s.h])).toEqual([['stump', 45]])
    expect(near[0].colors).toEqual(PINE.colors)
    expect(packForMapKind(pack, 'world').types[0].art).toBe(pine.art)
  })

  it('draws a tree base below a 20% canopy while any visible character footprint is near', () => {
    const oak = typeOf(TEST_PACK, 'feature.oak')!
    const pack = { ...TEST_PACK, types: [{
      ...oak, art: { ...oak.art, short: { sprite: 'stump', height: .33, canopy_opacity: .2 } },
    }] }
    const paint = { ...emptyPaint(), features: [{
      id: 'oak', type: oak.key, tile: [2, 2] as [number, number], size: 1.5, variant: 0, colors: oak.colors,
      angle: 60, flip: true, offset: [.2, -.1] as [number, number],
    }] }
    for (const type of ['square', 'hex'] as const) {
      const grid = { ...GRID, type }
      const [base, crown] = paintSprites(paint, grid, pack, true)
      expect(base.name).toBe('stump')
      expect(base).toMatchObject({ x: crown.x, y: crown.y, angle: crown.angle, flip: crown.flip })
      expect(base.depth).toBeLessThan(crown.depth)
      expect(cutawayOpacity(base, new Set())).toBe(0)
      expect(cutawayOpacity(crown, new Set())).toBe(1)
      const nearby = neighbours(grid, 2, 2).map(([c, r]) => r * grid.cols + c)
      for (const tile of [2 * grid.cols + 2, ...nearby]) {
        expect(cutawayOpacity(base, new Set([tile]))).toBe(1)
        expect(cutawayOpacity(crown, new Set([tile]))).toBe(.2)
      }
      const character: MapToken = { id: 'pc', kind: 'character', tile: [0, 0], size: 1,
        name: 'Scout', icon: null, color: '#fff', style: 'simple' }
      const duringDrag = occupiedCharacterTiles(grid, [character], { id: 'pc', tile: [2, 2] })
      expect(cutawayOpacity(crown, duringDrag)).toBe(.2)
      expect(cutawayOpacity(crown, occupiedCharacterTiles(grid, [character]))).toBe(1)
    }
  })

  it.each(['square', 'hex'] as const)('fits narrower door leaves and glazing between the wall jambs on a %s grid', (type) => {
    const grid = { ...GRID, type }
    const base = typeOf(TEST_PACK, 'wall.castle')!
    const trim = { ...base, art: { look: 'stone', thickness: 0.34, height: 0.22 } }
    const door = { ...trim, key: 'local.door', art: { ...trim.art, barrier: 'door' as const } }
    const window = { ...trim, key: 'local.window', art: { ...trim.art, barrier: 'window' as const } }
    const pack = { ...TEST_PACK, style: { ...TEST_PACK.style, strict_plan: true }, types: [door, window] }
    const at = (brush: typeof door | typeof window) => withEdges(emptyPaint(), grid, { type: brush.key, colors: brush.colors }, [[2, 2, 0]])
    const boxes = (paint: MapPaint) => paintSprites(paint, grid, pack, true).map((sprite) => ({
      x: sprite.x, y: sprite.y, box: sprite.box!,
    }))
    const paint = at(door)
    const closed = boxes(paint)
    const glazed = boxes(at(window))
    const flags = new Uint8Array(grid.cols * grid.rows)
    flags[2 * grid.cols + 2] = 1
    const open = boxes({ ...paint, bound_open: rleEncode(flags) })
    expect(closed).toHaveLength(3)
    expect(glazed).toHaveLength(3)
    const jambWidth = 0.34 * grid.size
    for (const pieces of [closed, open, glazed]) {
      expect(pieces.filter(({ box }) => box.thick === jambWidth)).toHaveLength(2)
    }
    const panel = (pieces: typeof closed) => pieces.find(({ box }) => box.thick < jambWidth)!
    const leaf = panel(closed), swung = panel(open), glass = panel(glazed)
    expect(leaf.box.thick).toBeLessThan(jambWidth / 2)
    expect(glass.box.thick).toBeLessThan(jambWidth / 2)
    expect(swung.box.thick).toBe(leaf.box.thick)
    expect([swung.x, swung.y]).toEqual([leaf.x, leaf.y])
    const span = (piece: typeof leaf) => [piece.box.qx - piece.x, piece.box.qy - piece.y] as const
    const [dx, dy] = span(leaf), [sx, sy] = span(swung)
    expect(Math.hypot(sx, sy)).toBeCloseTo(Math.hypot(dx, dy))
    expect(dx * sx + dy * sy).toBeCloseTo(0)
  })

  it('draws ground markings through a fence without cutting a gate in it', () => {
    const fence = typeOf(TEST_PACK, 'wall.fence')!
    const road = typeOf(TEST_PACK, 'road.dirt')!
    const stripe = { ...road, key: 'local.road-stripe', art: { look: 'lane_stripe' } }
    const pack = { ...TEST_PACK, style: { ...TEST_PACK.style, strict_plan: true }, types: [fence, road, stripe] }
    const paint = withEdges(emptyPaint(), GRID, { type: fence.key, colors: fence.colors }, [[1, 1, 0]])
    for (const [brush, segments] of [[road, 2], [stripe, 1]] as const) {
      const route = withConnections(paint, GRID, 'road', { type: brush.key, colors: brush.colors }, [[1, 1], [2, 1]], false)
      expect(paintSprites(route, GRID, pack, true).filter((sprite) => sprite.box)).toHaveLength(segments)
    }
  })

  it('scatter scenery over its tiles only, the same every time, nearest drawn last', () => {
    const paint = withTiles(emptyPaint(), GRID, PINE, block(2, 2, 3, 2), 'scenery')
    const sprites = paintSprites(paint, GRID, TEST_PACK)
    expect(sprites.length).toBeGreaterThan(30) // 6 tiles, about 16 a tile
    for (const s of sprites) {
      expect(s.name).toBe('pine-1')
      // within a third of a tile of the forest (its edges are organic)
      expect(s.x).toBeGreaterThan(200 - 40); expect(s.x).toBeLessThan(500 + 40)
      expect(s.y).toBeGreaterThan(200 - 40); expect(s.y).toBeLessThan(400 + 40)
    }
    expect(sprites.map((s) => s.depth)).toEqual([...sprites.map((s) => s.depth)].sort((a, b) => a - b))
    expect(paintSprites(paint, GRID, TEST_PACK)).toEqual(sprites)
    // another type painted elsewhere first (the palette's order changes): the trees stay where they were
    const other = withTiles(withTiles(emptyPaint(), GRID, CASTLE, [[7, 5]], 'scenery'), GRID, PINE, block(2, 2, 3, 2), 'scenery')
    expect(paintSprites(other, GRID, TEST_PACK).filter((s) => s.name === 'pine-1' && s.y < 450)).toEqual(sprites)
  })

  it('anchors a painted landmark once per connected area and a lone landmark on its tile', () => {
    const name = 'painted-castle'
    const castle = typeOf(TEST_PACK, CASTLE.type)!
    const pack = { ...TEST_PACK, types: TEST_PACK.types.map((type) => type === castle ? {
      ...type, art: { inset: 0.12, layers: [{ sprites: [name], placement: 'region' as const, spacing: 1, keep: 1,
        height: [0.8, 0.8] as [number, number] }] },
    } : type), painted_sprites: { [name]: { size: [80, 40] as [number, number], anchor: [0.5, 0.9] as [number, number],
      colors: CASTLE.colors, image: '', roles: '' } } }
    const paint = withTiles(emptyPaint(), GRID, CASTLE, [...block(1, 1, 2, 2), [5, 2], [6, 3]], 'scenery')
    const sprites = paintSprites(paint, GRID, pack)
    expect(sprites.map(({ x, y }) => [x, y])).toEqual([[200, 200], [550, 250], [650, 350]])
    expect(sprites.every((sprite) => sprite.name === name && sprite.w === 160 && sprite.ay === 0.9)).toBe(true)
  })

  it('stand boundaries on the edges between tiles: towers where they end, turn or meet, gates where a road goes through', () => {
    const WALL = { type: 'wall.castle', colors: ['#c9c1b2', '#55607a', '#b23a3a'] as [string, string, string] }
    let paint: MapPaint = withTiles(emptyPaint(), GRID, CASTLE, block(2, 1, 2, 2), 'scenery')
    // around the castle's four tiles: north, east, south, west (from either side of each edge)
    paint = withEdges(paint, GRID, WALL, [[2, 1, 6], [3, 0, 2], [3, 1, 0], [4, 2, 4], [2, 2, 2], [3, 2, 2], [2, 1, 4], [2, 2, 4]])
    paint = withConnections(paint, GRID, 'road', { type: 'road.dirt', colors: ['#c8a676', '#6b4e2e', '#9c7a4e'] }, [[3, 2], [4, 2], [5, 2]], false)
    const sprites = paintSprites(paint, GRID, TEST_PACK)
    const towers = sprites.filter((s) => s.name === 'castle-tower')
    expect(towers.map((t) => [Math.round(t.x), Math.round(t.y)]).sort()).toEqual([[200, 100], [200, 300], [400, 100], [400, 300]])
    const gates = sprites.filter((s) => s.name === 'castle-gate')
    expect(gates.map((g) => [Math.round(g.x), Math.round(g.y)])).toEqual([[400, 250]]) // on the east wall, (3,2)'s middle
    // its 8 edges, the one with the road in two pieces (the gate between them)
    const walls = sprites.filter((s) => s.box)
    expect(walls.length).toBe(9)
    for (const w of walls) {
      expect(w.box!.look).toBe(5) // castle
      expect(w.h).toBeCloseTo(18)
      expect([w.x, w.box!.qx].every((x) => x >= 200 && x <= 400)).toBe(true)
      expect([w.y, w.box!.qy].every((y) => y >= 100 && y <= 300)).toBe(true)
    }
    const east = walls.filter((w) => w.x === 400 && w.box!.qx === 400)
    expect(east.map((w) => [w.y, w.box!.qy].map(Math.round).sort((x, y) => x - y)).sort((x, y) => x[0] - y[0])).toEqual([[100, 200], [200, 237], [263, 300]])
    // its buildings stand inside (the castle's inset; no wobble), a keep clearing the small ones off its foot
    const inside = sprites.filter((s) => !s.box && !s.name.startsWith('castle-'))
    expect(inside.filter((s) => s.name === 'keep-1').length).toBeGreaterThanOrEqual(2)
    for (const s of inside) {
      expect(s.x).toBeGreaterThan(212); expect(s.x).toBeLessThan(388)
      expect(s.y).toBeGreaterThan(112); expect(s.y).toBeLessThan(288)
    }
    // a lone wall is one line: towers at its ends and where another meets it; none on the map's own edge
    const line = withEdges(emptyPaint(), GRID, WALL, [[0, 4, 2], [1, 4, 2], [2, 4, 2], [1, 4, 0], [0, 0, 4], [7, 5, 2]])
    const lone = paintSprites(line, GRID, TEST_PACK)
    expect(lone.filter((s) => s.box).length).toBe(4)
    expect(lone.filter((s) => s.name === 'castle-tower').map((t) => [Math.round(t.x), Math.round(t.y)]).sort())
      .toEqual([[0, 500], [200, 400], [200, 500], [300, 500]])
  })

  it('hang cliffs below their edge toward their low side; rivers fall over boundaries in their own look', () => {
    const CLIFF = { type: 'cliff.low', colors: ['#a89c88', '#5e554a', '#9aa868'] as [string, string, string] }
    const WALL = { type: 'wall.castle', colors: ['#c9c1b2', '#55607a', '#b23a3a'] as [string, string, string] }
    const FENCE = { type: 'wall.fence', colors: ['#a07a4c', '#5c4128', '#c9a878'] as [string, string, string] }
    const RIVER = { type: 'river.river', colors: ['#86b8cc', '#3f6f86', '#e2f2f7'] as [string, string, string] }
    let paint = withEdges(emptyPaint(), GRID, CLIFF, [[2, 2, 2], [3, 2, 2]])
    paint = withConnections(paint, GRID, 'river', RIVER, [[2, 2], [2, 3]], false)
    let sprites = paintSprites(paint, GRID, TEST_PACK)
    const pieces = sprites.filter((s) => s.box)
    expect(pieces.length).toBe(2) // whole: the fall is in front of the cliff, not a gap in it
    for (const p of pieces) {
      expect(p.box!.cliff).toBe(true)
      expect(p.box!.outY).toBeGreaterThan(0.5) // a new cliff faces us: its high ground is the tile above
      expect(Math.round(p.y)).toBe(312) // the face hangs H (0.12 of a tile) below the edge
    }
    const fall = sprites.find((s) => s.fall)!
    expect(paint.palette[fall.fall!.entry - 1].type).toBe('river.river') // the river's, not the cliff's
    expect([Math.round(fall.x), Math.round(fall.y), fall.fall!.mode, Math.round(fall.h)]).toEqual([250, 300, 0, 12]) // down the face
    expect(fall.depth).toBeGreaterThan(pieces[0].depth)
    expect(sprites.filter((s) => s.particle?.shape === PARTICLE_SHAPES.puff && s.particle.entry === fall.fall!.entry).length).toBe(3) // mist
    // turned (the high ground below): its face looks away, the drop isn't seen: white water
    sprites = paintSprites(withTurned(paint, GRID, [[2, 3, 6]]), GRID, TEST_PACK)
    expect(sprites.find((s) => s.box && Math.min(s.x, s.box.qx) < 260)!.box!.outY).toBeLessThan(-0.5)
    expect(sprites.find((s) => s.fall)!.fall!.mode).toBe(2)
    // over a wall: from its top to its foot; along an edge running up the screen: white water; through a fence: a gap
    paint = withEdges(emptyPaint(), GRID, WALL, [[5, 2, 2], [5, 4, 0]])
    paint = withEdges(paint, GRID, FENCE, [[0, 2, 2]])
    paint = withConnections(paint, GRID, 'river', RIVER, [[5, 2], [5, 3]], false)
    paint = withConnections(paint, GRID, 'river', RIVER, [[5, 4], [6, 4]], false)
    paint = withConnections(paint, GRID, 'river', RIVER, [[0, 2], [0, 3]], false)
    sprites = paintSprites(paint, GRID, TEST_PACK)
    const falls = sprites.filter((s) => s.fall).map((s) => [Math.round(s.x), Math.round(s.y), s.fall!.mode, Math.round(s.h)]).sort()
    expect(falls).toEqual([[550, 300, 1, 18], [600, 450, 2, 0]])
    expect(sprites.filter((s) => s.box && s.box.look === 1).length).toBe(2) // the fence, open for the river
  })

  it('lean slopes out toward their low side (plan 51): cones at their outer corners and ends, cascades down them', () => {
    const SLOPE = { type: 'cliff.slope_medium', colors: ['#a99678', '#655846', '#9aa868'] as [string, string, string] }
    const RIVER = { type: 'river.river', colors: ['#86b8cc', '#3f6f86', '#e2f2f7'] as [string, string, string] }
    // a one-tile mesa: its four sides (north and west turned: the tile is high)
    let paint = withEdges(emptyPaint(), GRID, SLOPE, [[2, 2, 2], [2, 2, 0], [2, 2, 6], [2, 2, 4]])
    paint = withTurned(paint, GRID, [[2, 2, 6], [2, 2, 4]])
    paint = withConnections(paint, GRID, 'river', RIVER, [[2, 2], [2, 3]], false)
    const sprites = paintSprites(paint, GRID, TEST_PACK)
    const sides = sprites.filter((s) => s.box && !s.box.cone)
    expect(sides.length).toBe(4)
    for (const s of sides) {
      expect(s.box!.look).toBe(9)
      expect(s.box!.run).toBeCloseTo(24)
      // outward: away from the tile's centre (250, 250)
      const mid = [(s.x + s.box!.qx) / 2, (s.y + s.box!.qy) / 2 - 16]
      expect((mid[0] - 250) * s.box!.outX + (mid[1] - 250) * s.box!.outY).toBeGreaterThan(0)
    }
    const cones = sprites.filter((s) => s.box?.cone)
    expect(cones.map((c) => [Math.round(c.x), Math.round(c.y - 16)]).sort()).toEqual([[200, 200], [200, 300], [300, 200], [300, 300]])
    // the river down its south side: a cascade, from the edge 16 down and 24 out (toward us)
    const fall = sprites.find((s) => s.fall)!.fall!
    expect([fall.mode, Math.round(fall.wx), Math.round(fall.wy), fall.slope]).toEqual([0, 0, 40, true])
    const local = paintSprites(paint, GRID, TEST_PACK, true)
    const localSides = local.filter((s) => s.box && !s.box.cone)
    expect(localSides.every((s) => s.box?.plan && s.box.joined === 3)).toBe(true)
    expect(local.filter((c) => c.box?.cone).map((c) => [c.x, c.y]).sort()).toEqual([[200, 200], [200, 300], [300, 200], [300, 300]])
    expect(local.find((s) => s.fall)?.fall?.wy).toBeCloseTo(24)
    // a lone slope line: its two ends rounded
    const line = paintSprites(withEdges(emptyPaint(), GRID, SLOPE, [[4, 4, 2], [5, 4, 2]]), GRID, TEST_PACK)
    expect(line.filter((s) => s.box?.cone).length).toBe(2)
  })

  it('light a fire on the sprites that have one (plan 53): a flame just in front of it, sparks rising, all lighting themselves', () => {
    const CAMP = { type: 'settlement.camp', colors: ['#d8b88a', '#8a5a3a', '#ff8a2a'] as [string, string, string] }
    const sprites = paintSprites(withTiles(emptyPaint(), GRID, CAMP, [[2, 2]], 'scenery'), GRID, TEST_PACK)
    const logs = sprites.filter((s) => s.name === 'pine-1')
    const flames = sprites.filter((s) => s.particle?.shape === PARTICLE_SHAPES.flame)
    const sparks = sprites.filter((s) => s.particle?.shape === PARTICLE_SHAPES.spark)
    expect(logs.length).toBeGreaterThan(0)
    expect(flames.length).toBe(logs.length)
    expect(sparks.length).toBe(logs.length * 2)
    const [log, flame] = [logs[0], flames.find((f) => Math.abs(f.x - logs[0].x) < 0.01)!]
    expect(flame.y).toBeCloseTo(log.y - 0.1 * log.h) // its foot on the logs
    expect(flame.h).toBeCloseTo(0.5 * log.h)
    expect(flame.depth).toBeGreaterThan(log.depth)
    for (const p of [...flames, ...sparks]) expect(p.particle!.glow).toBe(true)
    expect(flame.particle!.row).toBe(3) // the type's Fire colour
  })

  it('burn fire effects (plan 54): flames standing on their points, lighting themselves', () => {
    const FIRE = { type: 'lights.fire_sparse', colors: ['#ff7a22', '#6e625c', '#ffd27a'] as [string, string, string] }
    const flames = paintSprites(withTiles(emptyPaint(), GRID, FIRE, block(1, 1, 2, 2), 'effects'), GRID, TEST_PACK)
      .filter((s) => s.particle?.shape === PARTICLE_SHAPES.flame)
    expect(flames.length).toBeGreaterThan(4)
    for (const f of flames) {
      expect(f.particle!.lift).toBeCloseTo(f.h / 2) // its foot on the ground
      expect(f.w).toBeCloseTo(f.h * 0.8)
      expect(f.particle!.glow).toBe(true)
    }
  })

  it("scatter effects' particles over their tiles, in the sprites' depth order, each with its shape and motion", () => {
    const FLIES = { type: 'lights.fireflies', colors: ['#e8ff7a', '#9adf4a', '#ffffff'] as [string, string, string] }
    const MIST = { type: 'mists.ground', colors: ['#eef2f6', '#c3ccd6', '#ffffff'] as [string, string, string] }
    let paint = withTiles(emptyPaint(), GRID, PINE, block(2, 2, 3, 2), 'scenery')
    paint = withTiles(paint, GRID, FLIES, block(2, 2, 3, 2), 'effects')
    paint = withTiles(paint, GRID, MIST, [[6, 4]], 'effects')
    const sprites = paintSprites(paint, GRID, TEST_PACK)
    const flies = sprites.filter((s) => s.particle?.shape === PARTICLE_SHAPES.glow)
    const mist = sprites.filter((s) => s.particle?.shape === PARTICLE_SHAPES.puff)
    expect(flies.length).toBeGreaterThan(30) // 6 tiles, about 9 a tile
    expect(mist.length).toBeGreaterThan(3)
    for (const f of flies) {
      expect(f.x).toBeGreaterThan(200 - 40); expect(f.x).toBeLessThan(500 + 40)
      expect(f.particle).toMatchObject({ motion: PARTICLE_MOTIONS.wander, night: true, glow: true, twinkle: 0.8, row: 1 })
      expect(paint.palette[f.particle!.entry - 1].type).toBe('lights.fireflies')
      expect(f.particle!.lift).toBeGreaterThanOrEqual(4); expect(f.particle!.lift).toBeLessThanOrEqual(30)
    }
    for (const m of mist) expect(m.w).toBeCloseTo(m.h * 2.4)
    // with the trees, in one depth order
    expect(sprites.some((s) => s.name === 'pine-1')).toBe(true)
    expect(sprites.map((s) => s.depth)).toEqual([...sprites.map((s) => s.depth)].sort((a, b) => a - b))
    expect(paintSprites(paint, GRID, TEST_PACK)).toEqual(sprites)
  })

  it("put features' parts on their tile: sails spin, birds fly and flap over everything", () => {
    const paint: MapPaint = { ...emptyPaint(), features: [
      { id: 'f1', type: 'feature.windmill', tile: [1, 1], size: 1, variant: 0, colors: ['#e6d8b8', '#8a6a4a', '#8a4a3a'] },
      { id: 'f2', type: 'feature.birds', tile: [4, 4], size: 2, variant: 0, colors: ['#2e2a28', '#1a1716', '#c8902a'] },
      { id: 'f3', type: 'feature.nope', tile: [0, 0], size: 1, variant: 0, colors: ['#000000', '#000000', '#000000'] },
    ] }
    const sprites = paintSprites(paint, GRID, TEST_PACK)
    const [body, sails] = sprites.filter((s) => s.name.startsWith('windmill'))
    expect([body.name, body.x, body.y, body.h]).toEqual(['windmill', 150, 150, 60])
    expect([sails.name, sails.spin, sails.y]).toEqual(['windmill-sails', 0.12, 150 - 0.64 * 60])
    const birds = sprites.slice(-4)
    expect(birds.map((b) => b.name).sort()).toEqual(['bird-1', 'bird-1', 'bird-2', 'bird-2'])
    expect(birds.every((b) => b.motion === 2 && b.depth >= 1e9 && b.blink !== 0)).toBe(true)
  })

  it('stand features where the DM put them (plan 78): off their tile, at their size, mirrored and turned with their parts', () => {
    const paint: MapPaint = { ...emptyPaint(), features: [
      { id: 'f1', type: 'feature.windmill', tile: [1, 1], size: 1.5, variant: 0, colors: ['#e6d8b8', '#8a6a4a', '#8a4a3a'],
        offset: [0.25, 0], angle: 90, flip: true },
    ] }
    const [body, sails] = paintSprites(paint, GRID, TEST_PACK)
    // 0.6 tiles tall × 1.5 = 90 px; standing at (175, 150); the sails 0.64 of it above, turned a quarter: to the right
    expect(body).toMatchObject({ name: 'windmill', x: 175, y: 150, flip: true, ax: 0.5, angle: Math.PI / 2 })
    expect(body.h).toBeCloseTo(90)
    expect(sails.name).toBe('windmill-sails')
    expect(sails.x).toBeCloseTo(175 + 0.64 * 90)
    expect(sails.y).toBeCloseTo(150)
    expect([sails.spin, sails.angle]).toEqual([-0.12, Math.PI / 2]) // a mirror image spins the other way
    const still = paintSprites({ ...paint, features: [{ ...paint.features[0], angle: undefined, flip: undefined, offset: undefined }] }, GRID, TEST_PACK)
    expect(still[0]).not.toHaveProperty('angle')
    expect([still[0].x, still[0].flip]).toEqual([150, false])
  })

  it("stand one a tile at each tile's centre, a little off it by the layer's jitter (plan 78)", () => {
    const pine = typeOf(TEST_PACK, 'trees.pine')!
    const single = { ...pine, art: { layers: [{ sprites: ['pine-1'], spacing: 1, height: [1, 1] as [number, number], keep: 1, placement: 'tile' as const, jitter: 0.3 }] } }
    const pack = { ...TEST_PACK, types: TEST_PACK.types.map((t) => (t === pine ? single : t)) }
    const tiles = block(1, 1, 3, 2)
    const sprites = paintSprites(withTiles(emptyPaint(), GRID, PINE, tiles, 'scenery'), GRID, pack)
    expect(sprites).toHaveLength(6)
    for (const [c, r] of tiles) {
      expect(sprites.some((s) => Math.abs(s.x - (c * 100 + 50)) <= 15 && Math.abs(s.y - (r * 100 + 50)) <= 15)).toBe(true)
    }
    expect(sprites.some((s) => s.x % 100 !== 50 || s.y % 100 !== 50)).toBe(true)
  })

  it('keeps a mirrored attachment and both its animation frames on the same anchor and palette', () => {
    const colors: [string, string, string] = ['#6192a1', '#386b7c', '#f1e8d4']
    const body: [string, string, string] = ['#e6d8b8', '#8a6a4a', '#8a4a3a']
    const pack = {
      ...TEST_PACK,
      sprites: { ...TEST_PACK.sprites,
        'bird-1': TEST_PACK.sprites['bird-1'].replace('0.5 0.5', '0.25 0.5'),
        'bird-2': TEST_PACK.sprites['bird-2'].replace('0.5 0.5', '0.25 0.5') },
      types: TEST_PACK.types.map((type) => type.key === 'feature.windmill' ? {
        ...type, art: { ...type.art, variants: [[{ sprite: 'windmill' },
          { sprite: 'bird-1', at: [0.25, 0.1] as [number, number], flip: true, colors, frames: ['bird-1', 'bird-2'], fps: 2,
            spin: 0.12, spinAspect: 0.56 }]] },
      } : type),
    }
    const paint = { ...emptyPaint(), features: [
      { id: 'parts', type: 'feature.windmill', tile: [1, 1] as [number, number], size: 1, variant: 0, colors: body },
    ] }
    const [figure, first, second] = paintSprites(paint, GRID, pack)
    expect(figure.colors).toEqual(body)
    for (const frame of [first, second]) {
      expect(frame).toMatchObject({ colors, x: 165, y: 156, ax: 0.75, flip: true, spin: 0.12, spinAspect: 0.56 })
    }
    expect([first.blink, second.blink]).toEqual([2, -2])
  })

  it('stand as many a tile as their density says (plan 56): fewer in the same places, more on a finer grid; layers within their densities', () => {
    const tiles = block(1, 1, 4, 3)
    const at = (per_tile?: number) => paintSprites(withTiles(emptyPaint(), GRID, { ...PINE, per_tile }, tiles, 'scenery'), GRID, TEST_PACK)
    const own = at(), sparse = at(5), packed = at(64)
    expect(at(16).length).toBe(own.length) // its own: 16 a tile
    expect(sparse.length).toBeLessThan(own.length * 0.45)
    expect(sparse.length).toBeGreaterThan(own.length * 0.15)
    const places = new Set(own.map((s) => `${s.x},${s.y}`))
    expect(sparse.every((s) => places.has(`${s.x},${s.y}`))).toBe(true) // never moved
    expect(packed.length).toBeGreaterThan(own.length * 3.4)
    expect(packed.length).toBeLessThan(own.length * 4.6)
    const pine = typeOf(TEST_PACK, 'trees.pine')!, town = typeOf(TEST_PACK, 'settlement.town')!
    expect([ownPerTile(pine, false), ownPerTile(town, false), mostPerTile(TEST_PACK, pine), mostPerTile(TEST_PACK, town)]).toEqual([16, 12, 100, 50])
    expect(ownPerTile(pine, true)).toBeCloseTo(16 * Math.sqrt(3) / 2)
    // a town's cottages up to a city's density, its townhouses from there
    const TOWN = { type: 'settlement.town', colors: ['#e2d4b2', '#a9583a', '#5d6a82'] as [string, string, string] }
    const names = (per_tile: number) => new Set(paintSprites(withTiles(emptyPaint(), GRID, { ...TOWN, per_tile }, tiles, 'scenery'), GRID, TEST_PACK).map((s) => s.name))
    expect([...names(5)]).toEqual(['pine-1'])
    expect([...names(20)]).toEqual(['keep-1'])
    const city = layersAt(town, 30, false)
    expect(city.map((l) => l.index)).toEqual([1])
    expect(city[0].keep / (city[0].sx * city[0].sy)).toBeCloseTo(30)
    expect(densityHint(town, 25)).toBe('City · about 25 a tile')
    expect(densityHint(town, 1)).toBe('Village · about one a tile')
    expect(densityHint(pine, 0.3)).toBe('about one every 3 tiles')
  })

  it("make a river's waterfall as wide as its river (plan 56: its width)", () => {
    const WALL = { type: 'wall.castle', colors: ['#c9c1b2', '#55607a', '#b23a3a'] as [string, string, string] }
    const RIVER = { type: 'river.river', colors: ['#86b8cc', '#3f6f86', '#e2f2f7'] as [string, string, string] }
    const half = (width?: number) => {
      const paint = withEdges(withConnections(emptyPaint(), GRID, 'river', { ...RIVER, width }, [[2, 2], [3, 2]], false), GRID, WALL, [[2, 2, 0]])
      return paintSprites(paint, GRID, TEST_PACK).find((s) => s.fall)!.fall!.half
    }
    expect(half(3) - half()).toBeCloseTo(0.06 * 2 * 100 * 1.25)
  })
})
