/**
 * The tactical map's 3D objects (plans 65, 66): the board's blocks, difficult terrain's insets, outlines and walls, a
 * token's piece, routes and tinted tiles (reach, the highlight's brush), in each look. Shared by the view
 * (TacticalView.tsx) and `gpu-check.html`, which builds every material here under each graphics backend (they're
 * three.js's own shaders: standard, basic, lines, sprites, shadows).
 */
import * as THREE from 'three'
import type { MapToken, TacticalStyle } from '../../api/types'
import { mix, stepped, type Board } from './board'

export const LOOKS = {
  board: { background: 0x17141c, outline: 0x120f16, outlineOpacity: 0.45, wall: 0x6f655b, reach: 0x82c8ff, tint: 0xf3c24f },
  radar: { background: 0x030d0a, outline: 0x39f5c3, outlineOpacity: 0.9, wall: 0xff4d6d, reach: 0x39f5c3, tint: 0xf3e04f },
} as const

/** How wide a block is (of its tile) and the inner part of difficult terrain that sinks. */
const BLOCK = 0.97
const INSET = 0.7

/** The board: a block per tile (instanced; its colour per instance), difficult terrain's rims (the inner part sunk by
 *  the board's depth), their outlines, the walls. `tiles` is the blocks' mesh (picking: its instance is the board's
 *  tile of that index). */
export function boardObjects(board: Board, look: TacticalStyle, shadows: boolean): { objects: THREE.Object3D[]; tiles: THREE.InstancedMesh | null } {
  const palette = LOOKS[look]
  const objects: THREE.Object3D[] = []
  let tiles: THREE.InstancedMesh | null = null
  const depth = board.depth > 0.001 ? board.depth : 0
  const sunk = (t: Board['tiles'][number]) => (t.difficult && depth ? depth : 0)
  const material = () => look === 'radar'
    ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, flatShading: true })
  const tint = (color: string) => new THREE.Color(look === 'radar' ? mix('#06231b', color, 0.18) : color)
  if (board.tiles.length) {
    const geometry = board.square ? new THREE.BoxGeometry(BLOCK, 1, BLOCK) : new THREE.CylinderGeometry(BLOCK / Math.sqrt(3), BLOCK / Math.sqrt(3), 1, 6)
    geometry.translate(0, 0.5, 0)
    tiles = new THREE.InstancedMesh(geometry, material(), board.tiles.length)
    const m = new THREE.Matrix4()
    board.tiles.forEach((tile, i) => {
      m.compose(new THREE.Vector3(tile.x, board.bottom, tile.z), new THREE.Quaternion(), new THREE.Vector3(1, Math.max(0.02, tile.top - sunk(tile) - board.bottom), 1))
      tiles!.setMatrixAt(i, m)
      tiles!.setColorAt(i, tint(tile.color))
    })
    tiles.castShadow = shadows
    tiles.receiveShadow = shadows
    objects.push(tiles)
    // Difficult terrain: a rim at the tile's top around its sunk inner part
    const rough = board.tiles.filter((t) => sunk(t))
    if (rough.length) {
      const first = rough[0]
      const at = (k: number) => first.corners.map(([x, z]) => new THREE.Vector2((x - first.x) * k, -(z - first.z) * k))
      const shape = new THREE.Shape(at(BLOCK))
      shape.holes.push(new THREE.Path(at(BLOCK * INSET).reverse()))
      const frame = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
      frame.rotateX(-Math.PI / 2)
      const rims = new THREE.InstancedMesh(frame, material(), rough.length)
      const m2 = new THREE.Matrix4()
      rough.forEach((tile, i) => {
        m2.compose(new THREE.Vector3(tile.x, tile.top - depth, tile.z), new THREE.Quaternion(), new THREE.Vector3(1, depth, 1))
        rims.setMatrixAt(i, m2)
        rims.setColorAt(i, tint(tile.color))
      })
      rims.castShadow = shadows
      rims.receiveShadow = shadows
      objects.push(rims)
    }
    // Outlines: each block's top (radar: its upright edges too); difficult terrain's inner edge, at the top and sunk
    const pos: number[] = []
    const loop = (tile: Board['tiles'][number], k: number, y: number) => {
      const pts = tile.corners.map(([x, z]) => [tile.x + (x - tile.x) * k, tile.z + (z - tile.z) * k] as [number, number])
      pts.forEach(([x, z], i) => { const [x2, z2] = pts[(i + 1) % pts.length]; pos.push(x, y, z, x2, y, z2) })
      return pts
    }
    for (const tile of board.tiles) {
      const pts = loop(tile, BLOCK, tile.top + 0.002)
      if (look === 'radar') for (const [x, z] of pts) pos.push(x, board.bottom, z, x, tile.top, z)
      if (sunk(tile)) { loop(tile, BLOCK * INSET, tile.top + 0.002); loop(tile, BLOCK * INSET, tile.top - depth + 0.002) }
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    objects.push(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: palette.outline, transparent: true, opacity: palette.outlineOpacity })))
  }
  if (board.walls.length) {
    const geometry = new THREE.BoxGeometry(1, 1, 0.12)
    geometry.translate(0, 0.5, 0)
    const wallMaterial = look === 'radar'
      ? new THREE.MeshBasicMaterial({ color: palette.wall, transparent: true, opacity: 0.45 })
      : new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.95, flatShading: true })
    const walls = new THREE.InstancedMesh(geometry, wallMaterial, board.walls.length)
    const m = new THREE.Matrix4()
    board.walls.forEach((w, i) => {
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1]
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx))
      m.compose(new THREE.Vector3((w.a[0] + w.b[0]) / 2, w.base, (w.a[1] + w.b[1]) / 2), q, new THREE.Vector3(Math.hypot(dx, dz), w.top - w.base, 1))
      walls.setMatrixAt(i, m)
    })
    walls.castShadow = shadows
    walls.receiveShadow = shadows
    objects.push(walls)
  }
  return { objects, tiles }
}

/** Where a token's piece stands (world): its centre, its ground (its tiles' highest top), its base (the ground plus its
 *  elevation) and its scale (1: one tile). `footprint`: a big token's tiles' outline (world x, z), its base's shape. */
export interface PieceAt { x: number; z: number; ground: number; base: number; scale: number; footprint?: [number, number][] | null }

/** A thick dashed line from one height to another, straight down (small cylinders). */
function dashes(from: number, to: number, color: THREE.Color): THREE.Group {
  const group = new THREE.Group()
  const length = Math.abs(from - to)
  const geometry = new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10)
  const material = new THREE.MeshBasicMaterial({ color })
  for (let y = 0.02; y + 0.13 <= length + 1e-6; y += 0.22) {
    const dash = new THREE.Mesh(geometry, material)
    dash.position.y = Math.max(from, to) - y - 0.065
    group.add(dash)
  }
  if (!group.children.length) { geometry.dispose(); material.dispose() }
  return group
}

/** A token's piece, built around its base (the group stands at `x, base, z`): a pedestal (a disc; size 2 and up: a slab
 *  the shape of its tiles) and a stem in its colour, its face on top (a sprite: it always faces the camera); picked, a
 *  gold ring at its base; elevated, thick dashes down to a ring on its tile (marked `userData.elevation`, hidden while it
 *  glides). Every part carries `userData.tokenId`. */
export function tokenPiece(token: Pick<MapToken, 'id' | 'color'>, at: PieceAt, look: TacticalStyle, shadows: boolean, picked: boolean,
  face: THREE.Texture): { piece: THREE.Group; face: THREE.SpriteMaterial } {
  const { x, z, ground, base, scale, footprint } = at
  const radius = 0.34 * scale
  const color = new THREE.Color(token.color && token.color !== '#000000' ? token.color : '#cfc7b4')
  const piece = new THREE.Group()
  piece.position.set(x, base, z)
  piece.userData.tokenId = token.id
  const pedestalMaterial = look === 'radar' ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1 })
  let pedestal: THREE.Mesh
  let reach = radius
  if (footprint && footprint.length > 2) {
    const shape = new THREE.Shape(footprint.map(([px, pz]) => new THREE.Vector2((px - x) * 0.94, -(pz - z) * 0.94)))
    const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false })
    slab.rotateX(-Math.PI / 2)
    pedestal = new THREE.Mesh(slab, pedestalMaterial)
    reach = Math.max(...footprint.map(([px, pz]) => Math.hypot(px - x, pz - z))) * 0.94
  } else {
    pedestal = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, 0.14, 32), pedestalMaterial)
    pedestal.position.y = 0.07
  }
  const stemHeight = 0.25 * scale
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, stemHeight, 12),
    look === 'radar' ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color: 0x2a2532, roughness: 0.7 }))
  stem.position.y = 0.14 + stemHeight / 2
  const faceSize = 0.82 * Math.min(scale, 2.4)
  const material = new THREE.SpriteMaterial({ map: face, transparent: true, depthTest: true })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(faceSize, faceSize, 1)
  sprite.position.y = 0.14 + stemHeight + faceSize / 2
  for (const o of [pedestal, stem, sprite]) { o.userData.tokenId = token.id; o.castShadow = shadows }
  piece.add(pedestal, stem, sprite)
  if (picked) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(reach * 1.12, reach * 1.12 + 0.09, 48), new THREE.MeshBasicMaterial({ color: 0xf3c24f, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.01
    piece.add(ring)
  }
  if (base > ground + 0.01) { // elevated: thick dashes down to the ground, and a ring on its tile
    const line = dashes(0, ground - base, color)
    const ring = new THREE.Mesh(new THREE.RingGeometry(reach * 0.75, reach, 48), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = ground - base + 0.01
    for (const o of [line, ring]) o.userData.elevation = true
    piece.add(line, ring)
  }
  return { piece, face: material }
}

/** Tiles tinted (the reachable ones, the highlight's brush): a plate on each (its points: the tiles' tops). */
export function tilePlates(points: THREE.Vector3[], square: boolean, color: number, opacity = 0.38): THREE.InstancedMesh {
  const geometry = square ? new THREE.BoxGeometry(0.9, 0.04, 0.9) : new THREE.CylinderGeometry(0.9 / Math.sqrt(3), 0.9 / Math.sqrt(3), 0.04, 6)
  const plates = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), points.length)
  const m = new THREE.Matrix4()
  points.forEach((p, i) => { m.makeTranslation(p); plates.setMatrixAt(i, m) })
  return plates
}

/** The tiles a planned token can still reach. */
export const reachPlates = (points: THREE.Vector3[], square: boolean, look: TacticalStyle) => tilePlates(points, square, LOOKS[look].reach)

/** A route over the tiles' tops: a tube along its steps (climbing on the tile it leaves, dropping on the tile it
 *  reaches), a dot on each tile, a bigger one at its end; steps from `over` on (past its allowance) red. */
export function routeObjects(points: THREE.Vector3[], color: string | null | undefined, over?: number): THREE.Object3D[] {
  const objects: THREE.Object3D[] = []
  const tint = new THREE.Color(color && color !== '#000000' ? color : '#f3c24f')
  const path = new THREE.CurvePath<THREE.Vector3>()
  const corners = stepped(points.map((p) => [p.x, p.y, p.z] as [number, number, number])).map(([x, y, z]) => new THREE.Vector3(x, y, z))
  for (let i = 1; i < corners.length; i++) path.add(new THREE.LineCurve3(corners[i - 1], corners[i]))
  if (path.curves.length) {
    const tube = new THREE.TubeGeometry(path, Math.max(8, Math.ceil(path.getLength() * 12)), 0.05, 8, false)
    objects.push(new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: tint })))
  }
  points.slice(1).forEach((p, i) => {
    const late = over !== undefined && i >= over
    const dot = new THREE.Mesh(new THREE.SphereGeometry(i === points.length - 2 ? 0.14 : 0.08, 16, 12), new THREE.MeshBasicMaterial({ color: late ? 0xe2604f : tint }))
    dot.position.copy(p)
    objects.push(dot)
  })
  return objects
}
