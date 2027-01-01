import { d100Faces, dieMesh, dot, faceLabel, polyhedron, type Vec } from './geometry'
import { besideCard, landing, landingZone, qmul, rotate, simulate } from './physics'

describe('dice shapes', () => {
  it.each([2, 4, 6, 8, 10, 12, 20])('d%i: one face per value, flat, facing out; opposite faces add up', (sides) => {
    const p = polyhedron(sides)
    expect(p.faces.map((f) => f.value).filter(Boolean).sort((a, b) => a - b)).toEqual(Array.from({ length: sides }, (_, i) => i + 1))
    for (const f of p.faces.filter((x) => x.value)) {
      const vs = f.verts.map((i) => p.vertices[i])
      const c = vs.reduce((s, v) => [s[0] + v[0] / vs.length, s[1] + v[1] / vs.length, s[2] + v[2] / vs.length] as Vec, [0, 0, 0] as Vec)
      expect(dot(f.normal, c)).toBeGreaterThan(0) // outward
      const d = dot(vs[0], f.normal)
      for (const v of vs) expect(dot(v, f.normal)).toBeCloseTo(d, 5) // flat
      const opposite = p.faces.find((g) => dot(g.normal, f.normal) < -0.999)
      expect(opposite && opposite.value + f.value).toBe(sides + 1)
    }
  })
  it('makes a mesh with rounded edges and an atlas cell per face (and one plain)', () => {
    const m = dieMesh(20, { chamfer: 0.1 })
    expect(m.positions.length).toBe(m.normals.length)
    expect(m.uvs.length / 2).toBe(m.positions.length / 3)
    expect(m.ups.length).toBe(m.positions.length) // each vertex's face's up (Fire's flames climb it)
    expect(m.cells).toBe(21)
    expect(m.inradius).toBeGreaterThan(0.7)
    expect(dieMesh(6, { chamfer: 0 }).positions.length).toBe(6 * 2 * 9) // sharp: just the faces
  })
  it('labels a d100 as two d10s', () => {
    expect(d100Faces(100)).toEqual([10, 10])
    expect(d100Faces(47)).toEqual([4, 7])
    expect([faceLabel(100, 10, 'tens'), faceLabel(100, 4, 'tens'), faceLabel(100, 10, 'units')]).toEqual(['00', '40', '0'])
  })
})

describe('the throw', () => {
  const dice = [0, 1, 2].map((i) => ({ x: -2 + i * 2, z: 4, rest: 0.8, reach: 1 }))
  it('lands in its zone, wherever that is (plan 147)', () => {
    for (const [x, z] of [[-9, -5], [10, 3], [0, 0], [-11, 6]]) {
      for (const count of [1, 4, 12]) {
        const thrown = Array.from({ length: count }, (_, i) => ({ x: -6 + i, z: 7, rest: 0.8, reach: 0.95 }))
        const zone = landingZone({ x, z, hw: 2.5, hd: 3.5 }, count, 30, 18)!
        const frames = simulate(thrown, 30, 18, 7 + count, [], zone)
        expect(frames.length).toBeLessThan(360) // they came to rest
        for (const p of frames[frames.length - 1].p) {
          expect(Math.abs(p[0] - zone.x)).toBeLessThanOrEqual(zone.hw + 0.5)
          expect(Math.abs(p[2] - zone.z)).toBeLessThanOrEqual(zone.hd + 0.5)
        }
      }
    }
  })
  it('puts the zone under the card, else over it, left, right, else nowhere beside it', () => {
    const scene = { x: 0, y: 0, w: 400, h: 300 }
    const card = { x: 150, y: 100, w: 100, h: 100 }
    expect(besideCard(card, [], scene, 100, 80)).toEqual({ x: 150, y: 206, w: 100, h: 80 })
    expect(besideCard(card, [{ x: 150, y: 210, w: 100, h: 90 }], scene, 100, 80)).toEqual({ x: 150, y: 14, w: 100, h: 80 }) // a card under it
    expect(besideCard(card, [], { ...scene, h: 250 }, 100, 100)).toEqual({ x: 44, y: 100, w: 100, h: 100 }) // no room under nor over
    expect(besideCard(card, [{ x: 40, y: 100, w: 100, h: 100 }], { ...scene, h: 250 }, 100, 100)).toEqual({ x: 256, y: 100, w: 100, h: 100 })
    expect(besideCard({ ...card, x: 0 }, [], scene, 160, 80)).toEqual({ x: 0, y: 206, w: 160, h: 80 }) // slid inside the scene
    expect(besideCard(card, [{ x: 0, y: 0, w: 140, h: 300 }, { x: 260, y: 0, w: 140, h: 300 }], { ...scene, h: 250 }, 100, 100)).toBeNull()
    expect(besideCard(card, [], scene, 500, 80)).toBeNull()
    expect(besideCard(card, [], scene, 80, 180)).toEqual({ x: 110, y: 206, w: 180, h: 80 }) // too tall under it: lying down
  })
  it('standees: one row of zones over the tallest head, as high as the scene goes, else on the standee', () => {
    const scene = { x: 0, y: 0, w: 400, h: 300 }
    const standee = { x: 150, y: 200, w: 60, h: 100 }
    expect(besideCard(standee, [], scene, 100, 80, 6, true)).toEqual({ x: 130, y: 114, w: 100, h: 80 })
    // A taller one anywhere in the scene: the same height for both, over its head
    const tall = { x: 300, y: 150, w: 60, h: 150 }
    expect(besideCard(standee, [tall], scene, 100, 80, 6, true)).toEqual({ x: 130, y: 64, w: 100, h: 80 })
    expect(besideCard(tall, [standee], scene, 100, 80, 6, true)?.y).toBe(64)
    // Too little room over the tallest: at the scene's top (over the shorter ones all the same)
    expect(besideCard(standee, [{ ...tall, y: 50, h: 250 }], scene, 100, 80, 6, true)).toEqual({ x: 130, y: 0, w: 100, h: 80 })
    expect(besideCard({ ...standee, y: 20, h: 280 }, [], scene, 250, 200, 6, true)).toBeNull() // down past its middle: on it
    expect(besideCard(standee, [], scene, 80, 100, 6, true)).toEqual({ x: 130, y: 114, w: 100, h: 80 }) // lying down
  })
  it('makes the zone the card, larger for more dice, inside the box', () => {
    const card = { x: 13, z: -7, hw: 2.5, hd: 3.5 }
    const one = landingZone(card, 1, 30, 18)!
    expect([one.hw, one.hd]).toEqual([2.5, 3.5])
    expect([one.x, one.z]).toEqual([12.5, -5.5]) // moved inside
    const many = landingZone(card, 12, 30, 18)!
    expect(many.hw * many.hd).toBeGreaterThan(one.hw * one.hd)
    expect(many.hw / many.hd).toBeCloseTo(2.5 / 3.5, 5)
    expect(landingZone({ ...card, x: 16 }, 1, 30, 18)).toBeNull() // the card isn't on the Set
    const huge = landingZone(card, 200, 30, 18)!
    expect([huge.hw, huge.hd, huge.x, huge.z]).toEqual([15, 9, 0, 0])
  })
  it('is the same on every screen, stays in the box and comes to rest', () => {
    const a = simulate(dice, 16, 10, 42)
    expect(simulate(dice, 16, 10, 42)).toEqual(a)
    expect(simulate(dice, 16, 10, 43)).not.toEqual(a)
    for (const f of a) for (const p of f.p) {
      expect(Math.abs(p[0])).toBeLessThanOrEqual(8)
      expect(Math.abs(p[2])).toBeLessThanOrEqual(5)
      expect(p[1]).toBeGreaterThanOrEqual(0.8 - 1e-9)
    }
    expect(a.length).toBeLessThan(360) // rested before the end
  })
  it('throws new dice around the ones already resting on the Set (they don\'t move)', () => {
    const before = simulate(dice, 16, 10, 5)
    const resting = before[before.length - 1].p.map((p) => ({ p, reach: 1 }))
    const frames = simulate(dice, 16, 10, 9, resting)
    for (const p of frames[frames.length - 1].p) {
      for (const o of resting) expect(Math.hypot(p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2])).toBeGreaterThan(2 - 0.05)
    }
    expect(simulate(dice, 16, 10, 9, resting)).toEqual(frames) // still the same on every screen
  })
  it('lands a die on any face', () => {
    const frames = simulate(dice, 16, 10, 7)
    const last = frames[frames.length - 1].q[0]
    for (const f of polyhedron(20).faces) {
      const up = rotate(qmul(last, landing(last, f.normal)), f.normal)
      expect(up[1]).toBeCloseTo(1, 5)
    }
  })
  it.each([2, 4, 6, 8, 10, 12, 20])('d%i lands each value straight up, flat on the floor (rough ones too)', (sides) => {
    const frames = simulate(dice, 16, 10, 11)
    const last = frames[frames.length - 1].q[1]
    for (const rough of [0, 0.11]) {
      const m = dieMesh(sides, { chamfer: 0.04, rough })
      expect(m.faces.map((f) => f.value).sort((a, b) => a - b)).toEqual(Array.from({ length: sides }, (_, i) => i + 1))
      for (const f of m.faces) {
        expect(rotate(qmul(last, landing(last, f.normal)), f.normal)[1]).toBeCloseTo(1, 5)
        // Turned so its number reads upright (its top to the screen's top, here -z), still face up
        const q = qmul(last, landing(last, f.normal, f.up, [0, 0, -1]))
        expect(rotate(q, f.normal)[1]).toBeCloseTo(1, 5)
        const top = rotate(q, f.up)
        expect(top[2] / Math.hypot(top[0], top[2])).toBeCloseTo(-1, 5)
      }
    }
  })
  it('makes a d4 a crystal and a d2 a coin: they rest flat on a numbered face, the others plain', () => {
    const crystal = polyhedron(4)
    expect(crystal.faces).toHaveLength(12) // 4 long faces, 8 tip faces
    expect(crystal.faces.filter((f) => f.value).every((f) => Math.abs(f.normal[1]) < 1e-6)).toBe(true) // around the long axis
    const coin = polyhedron(2)
    expect(coin.faces.filter((f) => f.value).map((f) => [f.value, Math.round(f.normal[1])])).toEqual(expect.arrayContaining([[1, 1], [2, -1]]))
    for (const sides of [2, 4]) {
      const m = dieMesh(sides, { chamfer: 0.08 })
      expect(m.faces.map((f) => f.value).sort()).toEqual(Array.from({ length: sides }, (_, i) => i + 1))
      expect(m.cells).toBe(sides + 1) // a cell per number, and the plain one
      // It lies on the face opposite its value: as low as that face
      expect(m.inradius).toBeLessThanOrEqual(0.6)
    }
  })
})
