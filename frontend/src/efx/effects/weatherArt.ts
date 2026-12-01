import { hexA, mixHex, rng } from '../random'

const TAU = Math.PI * 2
const AMBER = ['#dd7947', '#e8ac49', '#a94139', '#dfc479', '#916d40', '#b3743c']
const PETALS = ['#ffb7c7', '#f4879c', '#ffd6d0', '#e891bc', '#f6e6ed', '#e06486']
export const LEAF_STYLES = ['maple', 'oak', 'birch', 'willow'] as const

function leafPath(c: CanvasRenderingContext2D, style: string) {
  c.beginPath()
  c.moveTo(0, 0.82)
  if (style === 'maple') {
    for (const [x, y] of [[-0.44, 0.5], [-0.86, 0.62], [-0.74, 0.28], [-1, -0.17], [-0.68, -0.11],
      [-0.65, -0.52], [-0.27, -0.23], [-0.3, -0.66], [0.02, -1], [0.27, -0.56], [0.24, -0.27],
      [0.68, -0.47], [0.66, -0.12], [1, -0.25], [0.74, 0.29], [0.82, 0.53], [0.36, 0.49]]) c.lineTo(x, y)
  } else if (style === 'oak') {
    c.bezierCurveTo(-0.84, 0.67, -0.49, 0.29, -0.34, 0.37)
    c.bezierCurveTo(-0.98, 0.03, -0.66, -0.31, -0.43, -0.17)
    c.bezierCurveTo(-0.79, -0.71, -0.43, -0.87, -0.23, -0.62)
    c.bezierCurveTo(-0.26, -1.14, 0.36, -1.1, 0.30, -0.62)
    c.bezierCurveTo(0.75, -0.84, 0.79, -0.42, 0.37, -0.22)
    c.bezierCurveTo(0.96, -0.26, 0.89, 0.15, 0.47, 0.25)
    c.bezierCurveTo(0.73, 0.4, 0.55, 0.7, 0, 0.82)
  } else if (style === 'willow') {
    c.bezierCurveTo(-0.54, 0.24, -0.1, -0.51, 0.58, -0.96)
    c.bezierCurveTo(0.27, -0.54, 0.65, 0.32, 0, 0.82)
  } else {
    c.bezierCurveTo(-0.58, 0.65, -0.92, 0.08, -0.53, -0.34)
    c.quadraticCurveTo(-0.23, -0.73, 0.13, -0.99)
    c.quadraticCurveTo(0.66, -0.48, 0.67, 0.04)
    c.quadraticCurveTo(0.63, 0.66, 0, 0.82)
  }
  c.closePath()
}

function paintEmber(c: CanvasRenderingContext2D, color: string, i: number, random: () => number) {
  const heat = i / 5
  const hot = mixHex(color, '#fff9d6', 0.48 + heat * 0.40)
  const edge = mixHex(color, '#a5260f', 0.49 - heat * 0.34)
  const halo = c.createRadialGradient(-0.13, -0.08, 0.02, -0.11, -0.07, 1.18)
  halo.addColorStop(0, hexA(color, 0.74))
  halo.addColorStop(0.34, hexA(color, 0.29 + heat * 0.32))
  halo.addColorStop(0.7, hexA(edge, 0.09 + heat * 0.05))
  halo.addColorStop(1, hexA(edge, 0))
  c.fillStyle = halo
  c.fillRect(-1.23, -1.23, 2.46, 2.46)

  const chip = c.createLinearGradient(-0.31, -0.30, 0.31, 0.32)
  chip.addColorStop(0, hot)
  chip.addColorStop(0.34 + heat * 0.20, color)
  chip.addColorStop(0.56 + heat * 0.12, edge)
  chip.addColorStop(0.84, '#451a16')
  chip.addColorStop(1, '#261314')
  c.fillStyle = chip
  c.beginPath()
  const count = 5 + i % 4
  for (let j = 0; j < count; j++) {
    const angle = j * TAU / count
    const r = 0.32 + random() * 0.18
    const x = r * Math.cos(angle) * (0.72 + heat * 0.31)
    const y = r * Math.sin(angle) * (0.70 + heat * 0.36)
    if (j === 0) c.moveTo(x, y)
    else c.lineTo(x, y)
  }
  c.closePath()
  c.fill()
  c.save()
  c.clip()
  c.fillStyle = hot
  c.globalAlpha = 0.57 + heat * 0.38
  c.beginPath()
  c.ellipse(-0.08, -0.14, 0.15 + heat * 0.085, 0.045 + heat * 0.045, -0.46 + i * 0.16, 0, TAU)
  c.fill()
  c.restore()
}

/** Procedural sprites painted once and reused by Stage and map weather. */
export function weatherSprites(kind: 'snow' | 'ash' | 'leaves' | 'petals' | 'glow' | 'ember', color: string, leaf = 'mixed') {
  return Array.from({ length: 6 }, (_, i) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const c = canvas.getContext('2d')!
    c.setTransform(26, 0, 0, 26, 32, 32)
    const rand = rng(i + 519)
    if (kind === 'snow' || kind === 'glow') {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1.21)
      g.addColorStop(0, hexA('#ffffff', kind === 'glow' ? 0.94 : 0.75))
      g.addColorStop(0.21, hexA(color, kind === 'glow' ? 0.8 : 0.65))
      g.addColorStop(0.56, hexA(color, 0.25))
      g.addColorStop(1, hexA(color, 0))
      c.fillStyle = g
      c.fillRect(-1.23, -1.23, 2.46, 2.46)
      if (kind === 'snow' && i >= 2) {
        c.strokeStyle = hexA(mixHex(color, '#ffffff', 0.51), 0.94)
        c.lineWidth = 0.055
        c.lineCap = 'round'
        c.beginPath()
        for (let j = 0; j < 6; j++) {
          c.rotate(TAU / 6)
          c.moveTo(0, 0); c.lineTo(0.82, 0)
          const base = 0.49 + 0.04 * i
          c.moveTo(base - 0.2, -0.18); c.lineTo(base, 0); c.lineTo(base - 0.2, 0.18)
          if (i > 3) { c.moveTo(0.26, -0.12); c.lineTo(0.41, 0); c.lineTo(0.26, 0.12) }
        }
        c.stroke()
      }
    } else if (kind === 'ember') {
      paintEmber(c, color, i, rand)
    } else if (kind === 'ash') {
      const base = color === '#cfd8ea' ? '#25202a' : color
      const g = c.createLinearGradient(-0.78, -0.78, 0.78, 0.65)
      g.addColorStop(0, mixHex(base, '#ab9197', 0.42))
      g.addColorStop(0.33, base)
      g.addColorStop(1, mixHex(base, '#0d0b11', 0.6))
      c.beginPath()
      for (let j = 0; j < 9; j++) {
        const a = j * TAU / 9, r = 0.49 + rand() * 0.55
        const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.78
        if (j) c.lineTo(x, y)
        else c.moveTo(x, y)
      }
      c.closePath()
      c.fillStyle = g
      c.fill()
      c.strokeStyle = hexA(mixHex(base, '#b6a4b6', 0.57), 0.68)
      c.lineWidth = 0.052
      c.stroke()
      c.beginPath()
      c.moveTo(-0.29, -0.19)
      c.lineTo(0.26, -0.39 + rand() * 0.16)
      c.strokeStyle = hexA(mixHex(base, '#dfb6a3', 0.44), 0.52)
      c.stroke()
    } else if (kind === 'leaves') {
      const base = mixHex(AMBER[i], color, color === '#cfd8ea' ? 0 : 0.42)
      leafPath(c, leaf === 'mixed' ? LEAF_STYLES[i % LEAF_STYLES.length] : leaf)
      const g = c.createLinearGradient(-0.62, -1, 0.59, 0.86)
      g.addColorStop(0, mixHex(base, '#ffe2a0', 0.45))
      g.addColorStop(0.59, base)
      g.addColorStop(1, mixHex(base, '#4b2424', 0.42))
      c.fillStyle = g; c.fill()
      c.strokeStyle = hexA('#391f1a', 0.44)
      c.lineWidth = 0.037; c.stroke()
      c.strokeStyle = hexA('#ffe2a0', 0.45)
      c.beginPath()
      c.moveTo(-0.12, 1.01); c.quadraticCurveTo(0.04, 0.48, 0.16, -0.69)
      c.moveTo(0.03, 0.35); c.lineTo(-0.37, 0.11)
      c.moveTo(0.07, 0.14); c.lineTo(0.43, -0.12)
      c.stroke()
    } else {
      const base = mixHex(PETALS[i], color, color === '#cfd8ea' ? 0 : 0.46)
      const g = c.createLinearGradient(-0.75, -0.65, 0.65, 0.56)
      g.addColorStop(0, mixHex(base, '#fff4e7', 0.64))
      g.addColorStop(0.51, base)
      g.addColorStop(1, mixHex(base, '#942a69', 0.47))
      c.beginPath()
      c.moveTo(-0.17, 0.83)
      c.bezierCurveTo(-1, 0.24, -0.87, -0.87, -0.21, -0.88)
      c.quadraticCurveTo(0.14, -1.01, 0.27, -0.64)
      c.quadraticCurveTo(0.42, -0.83, 0.73, -0.58)
      c.bezierCurveTo(1.01, -0.16, 0.52, 0.53, -0.17, 0.83)
      c.fillStyle = g; c.fill()
    }
    return canvas
  })
}
