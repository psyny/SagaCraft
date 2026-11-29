/**
 * The tactical map's 3D objects (plans 65-67): the board's blocks, outlines and walls, a token's piece, routes and tinted
 * tiles (reach, the highlight's brush), in each look. Shared by the view (TacticalView.tsx) and `gpu-check.html`, which
 * builds every material here under each graphics backend (they're three.js's own shaders: standard, basic, lines,
 * sprites, shadows).
 *
 * Looks (plan 67: readable first): **board**, shaded blocks in their colours (what moving in costs, the fog) with dark
 * outlines; **radar**, flat black blocks whose outlines take those colours, walls and pieces as on the board but with a
 * lighter wire contour (pieces a little darker, their contour in their colour).
 */
import * as THREE from 'three'
import type { MapToken, TacticalStyle } from '../../api/types'
import { mix, stepped, type Board } from './board'

export const LOOKS = {
  board: { background: 0x17141c, outline: 0x120f16, outlineOpacity: 0.45, wall: 0x6f655b, reach: 0x82c8ff, tint: 0xf3c24f },
  radar: { background: 0x040506, outline: 0x000000, outlineOpacity: 1, wall: 0x6f655b, reach: 0x82c8ff, tint: 0xf3e04f },
} as const

/** How wide a block is (of its tile). */
const BLOCK = 0.97
/** A one-tile piece's disc: touching its block's edges (the inscribed circle, square or hex). */
export const DISC = BLOCK / 2

/** Lines along a shape's edges (radar's contours), in a colour. */
function contour(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.LineSegments {
  return new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), new THREE.LineBasicMaterial({ color }))
}

/** The board: a block per tile (instanced; its colour per instance), their outlines, the walls. `tiles` is the blocks'
 *  mesh (picking: its instance is the board's tile of that index). */
export function boardObjects(board: Board, look: TacticalStyle, shadows: boolean): { objects: THREE.Object3D[]; tiles: THREE.InstancedMesh | null } {
  const palette = LOOKS[look]
  const radar = look === 'radar'
  const objects: THREE.Object3D[] = []
  let tiles: THREE.InstancedMesh | null = null
  if (board.tiles.length) {
    const geometry = board.square ? new THREE.BoxGeometry(BLOCK, 1, BLOCK) : new THREE.CylinderGeometry(BLOCK / Math.sqrt(3), BLOCK / Math.sqrt(3), 1, 6)
    geometry.translate(0, 0.5, 0)
    const material = radar
      ? new THREE.MeshBasicMaterial({ color: 0x050505 })
      : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, flatShading: true })
    tiles = new THREE.InstancedMesh(geometry, material, board.tiles.length)
    const m = new THREE.Matrix4()
    board.tiles.forEach((tile, i) => {
      m.compose(new THREE.Vector3(tile.x, board.bottom, tile.z), new THREE.Quaternion(), new THREE.Vector3(1, Math.max(0.02, tile.top - board.bottom), 1))
      tiles!.setMatrixAt(i, m)
      if (!radar) tiles!.setColorAt(i, new THREE.Color(tile.color))
    })
    tiles.castShadow = shadows && !radar
    tiles.receiveShadow = shadows && !radar
    objects.push(tiles)
    // Outlines: each block's top (radar: its upright edges too, in its colour)
    const pos: number[] = []
    const colors: number[] = []
    const c = new THREE.Color()
    for (const tile of board.tiles) {
      const pts = tile.corners.map(([x, z]) => [tile.x + (x - tile.x) * BLOCK, tile.z + (z - tile.z) * BLOCK] as [number, number])
      c.set(tile.color)
      const push = (...xyz: number[]) => { pos.push(...xyz); colors.push(c.r, c.g, c.b) }
      pts.forEach(([x, z], i) => {
        const [x2, z2] = pts[(i + 1) % pts.length]
        push(x, tile.top + 0.002, z); push(x2, tile.top + 0.002, z2)
        if (radar) { push(x, board.bottom, z); push(x, tile.top, z) }
      })
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    if (radar) lines.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    objects.push(new THREE.LineSegments(lines, radar ? new THREE.LineBasicMaterial({ vertexColors: true })
      : new THREE.LineBasicMaterial({ color: palette.outline, transparent: true, opacity: palette.outlineOpacity })))
  }
  if (board.walls.length) {
    const geometry = new THREE.BoxGeometry(1, 1, 0.12)
    geometry.translate(0, 0.5, 0)
    const walls = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.95, flatShading: true }), board.walls.length)
    const m = new THREE.Matrix4()
    const edges: number[] = []
    const box = new THREE.EdgesGeometry(geometry).getAttribute('position')
    const v = new THREE.Vector3()
    board.walls.forEach((w, i) => {
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1]
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx))
      m.compose(new THREE.Vector3((w.a[0] + w.b[0]) / 2, w.base, (w.a[1] + w.b[1]) / 2), q, new THREE.Vector3(Math.hypot(dx, dz), w.top - w.base, 1))
      walls.setMatrixAt(i, m)
      if (radar) for (let k = 0; k < box.count; k++) { v.fromBufferAttribute(box, k).applyMatrix4(m); edges.push(v.x, v.y, v.z) }
    })
    walls.castShadow = shadows
    walls.receiveShadow = shadows
    objects.push(walls)
    if (radar) { // a lighter wire contour
      const lines = new THREE.BufferGeometry()
      lines.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3))
      objects.push(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: mix(`#${palette.wall.toString(16).padStart(6, '0')}`, '#ffffff', 0.45) })))
    }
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

/** A token's piece, built around its base (the group stands at `x, base, z`): a pedestal (size 1: a disc touching its
 *  tile's edges; size 2 and up: a slab the shape of its tiles) and a short stem in its colour, its face on top (a
 *  sprite: it always faces the camera); picked, a gold ring at its base; elevated, thick dashes down to its base's
 *  shape on the ground (marked `userData.elevation`, hidden while it glides). Radar: a little darker, with a contour
 *  in its colour. Every part carries `userData.tokenId`. */
export function tokenPiece(token: Pick<MapToken, 'id' | 'color'>, at: PieceAt, look: TacticalStyle, shadows: boolean, picked: boolean,
  face: THREE.Texture): { piece: THREE.Group; face: THREE.SpriteMaterial } {
  const { x, z, ground, base, scale, footprint } = at
  const radar = look === 'radar'
  const color = new THREE.Color(token.color && token.color !== '#000000' ? token.color : '#cfc7b4')
  const body = radar ? color.clone().multiplyScalar(0.45) : color
  const piece = new THREE.Group()
  piece.position.set(x, base, z)
  piece.userData.tokenId = token.id
  // Its base's shape (local x, z), for the pedestal and its mark on the ground
  const outline = footprint && footprint.length > 2
    ? footprint.map(([px, pz]) => [(px - x) * 0.94, (pz - z) * 0.94] as [number, number])
    : Array.from({ length: 48 }, (_, i) => [Math.cos((i / 48) * Math.PI * 2) * DISC, Math.sin((i / 48) * Math.PI * 2) * DISC] as [number, number])
  const shape = new THREE.Shape(outline.map(([px, pz]) => new THREE.Vector2(px, -pz)))
  const reach = Math.max(...outline.map(([px, pz]) => Math.hypot(px, pz)))
  const pedestalGeometry = footprint && footprint.length > 2
    ? new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2)
    : new THREE.CylinderGeometry(DISC * 0.92, DISC, 0.14, 48).translate(0, 0.07, 0)
  const pedestal = new THREE.Mesh(pedestalGeometry, new THREE.MeshStandardMaterial({ color: body, roughness: 0.6, metalness: 0.1 }))
  const stemHeight = 0.25 * scale
  const stemGeometry = new THREE.CylinderGeometry(0.045, 0.06, stemHeight, 12)
  const stem = new THREE.Mesh(stemGeometry, new THREE.MeshStandardMaterial({ color: radar ? body : 0x2a2532, roughness: 0.7 }))
  stem.position.y = 0.14 + stemHeight / 2
  const faceSize = 0.82 * Math.min(scale, 2.4)
  const material = new THREE.SpriteMaterial({ map: face, transparent: true, depthTest: true })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(faceSize, faceSize, 1)
  sprite.position.y = 0.14 + stemHeight + faceSize / 2
  for (const o of [pedestal, stem, sprite]) { o.userData.tokenId = token.id; o.castShadow = shadows }
  piece.add(pedestal, stem, sprite)
  if (radar) {
    const edges = contour(pedestalGeometry, color)
    const stemEdges = contour(stemGeometry, color)
    stemEdges.position.copy(stem.position)
    piece.add(edges, stemEdges)
  }
  if (picked) { // a gold band around its base, in its base's shape
    const scaled = (k: number) => outline.map(([px, pz]) => new THREE.Vector2(px * k, -pz * k))
    const band = new THREE.Shape(scaled(1 + 0.11 / Math.max(0.1, reach)))
    band.holes.push(new THREE.Path(scaled(1.02).reverse()))
    const ring = new THREE.Mesh(new THREE.ShapeGeometry(band).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf3c24f, side: THREE.DoubleSide }))
    ring.position.y = 0.01
    piece.add(ring)
  }
  if (base > ground + 0.01) { // elevated: thick dashes down to its base's shape on the ground
    const line = dashes(0, ground - base, color)
    const mark = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }))
    mark.position.y = ground - base + 0.015
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(outline.map(([px, pz]) => new THREE.Vector3(px, 0, pz))),
      new THREE.LineBasicMaterial({ color }))
    edge.position.y = ground - base + 0.02
    for (const o of [line, mark, edge]) o.userData.elevation = true
    piece.add(line, mark, edge)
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
