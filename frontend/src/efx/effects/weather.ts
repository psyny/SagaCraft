import { hexA, mixHex, rng } from '../random'
import { num, str, type EffectFactory } from './types'
import { weatherSprites } from './weatherArt'

interface Particle { x: number; y: number; z: number; seed: number; rotation: number; vx: number; vy: number; age: number; life: number; index: number }

const AMOUNT: Record<string, number> = {
  rain: 820, storm: 1000, snow: 520, hail: 440, sandstorm: 820, leaves: 96, wind: 48,
  embers: 150, ash: 160, fireflies: 58, petals: 105, spores: 165, sea_spray: 330, diamond_dust: 250,
}
const TAU = Math.PI * 2
const ease = (t: number) => Math.max(0, Math.min(1, t))

export const weather: EffectFactory = ({ canvas, params, seed }) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const key = str(params.kind, 'rain')
  const color = str(params.color, '#cfd8ea')
  const random = rng([...seed].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 3))
  const sprite = key === 'embers' ? 'ember' : key === 'leaves' || key === 'petals' || key === 'ash' || key === 'snow' ? key : 'glow'
  const glowTint = key === 'spores' && color === '#cfd8ea' ? '#b6dc91' : key === 'embers' && color === '#cfd8ea' ? '#ff8e43' : color
  const sprites = weatherSprites(sprite, glowTint, str(params.leaf_style, 'mixed'))
  const charTrail = mixHex(glowTint, '#8b2317', 0.58)
  const hotTrail = mixHex(glowTint, '#ffecd0', 0.57)
  const scale = Math.min(1.5, window.devicePixelRatio || 1)
  const rain = key === 'rain' || key === 'storm' || key === 'hail'
  const hover = key === 'fireflies' || key === 'spores' || key === 'diamond_dust'
  const blown = key === 'wind' || key === 'sandstorm'
  const up = key === 'embers' || key === 'sea_spray'
  let w = 1, h = 1, unit = 1, clock = 0, flash = 0, strikeIn = 5
  let strike: [number, number][][] = []
  let wind = 0, size = 1, speed = 1, chaos = 0, length = 0, depth = 0, opacity = 1
  const particles: Particle[] = []
  const padding = () => 34 * unit
  const newParticle = (first: boolean): Particle => {
    const z = random(), index = Math.floor(random() * sprites.length), age = random()
    const x = blown && !first ? (wind < 0 ? w + padding() : -padding()) : -padding() + random() * (w + padding() * 2)
    const y = first || hover || blown ? random() * h : up ? h + padding() * 0.2 : -padding() * (0.2 + random() * 0.75)
    return { x, y, z, seed: random() * TAU, rotation: random() * TAU, vx: 0, vy: 0, age: first ? age * 8 : 0,
      life: 5 + random() * 10, index }
  }

  function flow(x: number, y: number, t: number) {
    // Two travelling eddies. Their tangential velocities move streamlines around the centers.
    const cx = w * (0.29 + 0.15 * Math.sin(t * 0.14)), cy = h * (0.53 + 0.13 * Math.sin(t * 0.19))
    const dx = (x - cx) / h, dy = (y - cy) / h
    const dx2 = (x - w * (0.77 + Math.sin(t * 0.1) * 0.11)) / h, dy2 = (y - h * 0.41) / h
    const a = Math.exp(-(dx * dx + dy * dy) * 14)
    const b = Math.exp(-(dx2 * dx2 + dy2 * dy2) * 19)
    const curl = 0.35 + chaos * 1.48
    return [
      unit * (wind * 94 + 25 * Math.sin(y / h * 8 + t * 0.65) + (-dy * a + dy2 * b) * 1100 * curl),
      unit * (22 * Math.sin(x / h * 4.4 - t * 0.52) + (dx * a - dx2 * b) * 1100 * curl),
    ]
  }

  function move(p: Particle, dt: number) {
    const z = 1 + (p.z - 0.5) * depth * 1.24
    const flutter = Math.sin(clock * 1.7 + p.seed + p.y / h * 4)
    const breeze = Math.cos(clock * 0.57 + p.seed * 0.6 + p.x / h * 2)
    const windOffset = wind * (rain ? 390 : 55)
    if (blown) {
      const [vx, vy] = flow(p.x, p.y, clock)
      p.vx = (vx + (key === 'sandstorm' ? (wind < 0 ? -1 : 1) * 140 * unit : 0)) * z
      p.vy = vy * z
    } else {
      const sway = (8 + chaos * 43) * (flutter + breeze * 0.42)
      const tall = key === 'storm' ? 1050 : key === 'rain' ? 810 : key === 'hail' ? 710 : key === 'snow' ? 53 :
        key === 'ash' ? 21 : key === 'petals' ? 38 : 44
      p.vx = (windOffset + sway * (rain ? 1.45 : 1) + (up ? 36 * breeze : 0)) * unit * z
      p.vy = (hover ? 18 * breeze : up ? -(26 + 48 * p.z) * (key === 'sea_spray' ? 1.7 : 1) :
        tall * (0.52 + p.z * 0.91) + (rain ? 0 : flutter * (4 + chaos * 13))) * unit * z
    }
    p.age += dt * speed
    p.rotation += dt * speed * (0.5 + chaos * 2.9) * Math.cos(p.seed) * (0.58 + 0.6 * Math.abs(flutter))
    p.x += p.vx * dt * speed; p.y += p.vy * dt * speed
    const pad = padding() + (rain ? Math.abs(p.vx) * 0.09 : 0)
    if (p.y > h + pad && !up && !blown && !hover) return false
    if (up && (p.y < h * (key === 'sea_spray' ? 0.56 : 0.21) || p.age > p.life)) return false
    if (p.x < -pad) p.x = w + pad
    if (p.x > w + pad) p.x = -pad
    if (p.y < -pad && (hover || blown)) p.y = h + pad
    if (p.y > h + pad && (hover || blown)) p.y = -pad
    return true
  }

  function drawWind(p: Particle, a: number) {
    const points: [number, number][] = [[p.x, p.y]]
    const step = (0.085 + length * 0.29) * (0.74 + p.z * 0.6)
    for (let i = 0; i < 15; i++) {
      const [x, y] = points[i], [vx, vy] = flow(x, y, clock)
      points.push([x - vx * step, y - vy * step])
    }
    const [endX, endY] = points[points.length - 1]
    if (Math.hypot(endX - p.x, endY - p.y) < 2) return
    const ink = ctx!.createLinearGradient(endX, endY, p.x, p.y)
    ink.addColorStop(0, hexA(color, 0))
    ink.addColorStop(0.32, hexA(color, a * 0.39))
    ink.addColorStop(0.63, hexA(color, a * 0.76))
    ink.addColorStop(1, hexA(color, 0))
    ctx!.strokeStyle = ink
    ctx!.lineWidth = Math.max(0.45, unit * size * (0.65 + p.z * 1.7))
    ctx!.beginPath()
    points.forEach(([x, y], i) => i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y))
    ctx!.stroke()
  }

  function drawEmber(c: CanvasRenderingContext2D, p: Particle, r: number, amount: number) {
    const rise = ease((p.y / h - 0.21) * 3.25)
    const heat = (0.55 + 0.45 * Math.sin(clock * (3.1 + p.z * 2.9) + p.seed) ** 2) * (1 - 0.52 * ease(p.age / p.life))
    const a = amount * rise
    if (a < 0.005) return
    const trailTime = (0.025 + length * 0.24) * (0.55 + p.z * 1.16)
    const x = p.x - p.vx * trailTime
    const y = p.y - p.vy * trailTime
    // The trace starts hot near the head and falls away as the cinder cools.
    const trail = c.createLinearGradient(x, y, p.x, p.y)
    trail.addColorStop(0, hexA(charTrail, 0))
    trail.addColorStop(0.31, hexA(charTrail, a * heat * 0.38))
    trail.addColorStop(0.78, hexA(glowTint, a * heat * 0.68))
    trail.addColorStop(1, hexA(hotTrail, a * heat * 0.88))
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo((p.x + x) * 0.5 + Math.cos(p.seed + clock * 0.77) * r * length * 1.7, (p.y + y) * 0.5, p.x, p.y)
    const width = Math.max(0.45, r * (0.65 + p.z * 1.45))
    c.strokeStyle = trail
    c.globalAlpha = 0.23
    c.lineWidth = width * 2.6
    c.stroke()
    c.globalAlpha = 1
    c.lineWidth = width
    c.stroke()

    const head = r * (2.9 + p.z ** 2 * 5.4)
    c.save()
    c.globalAlpha = a * (0.5 + heat * 0.5)
    c.translate(p.x, p.y)
    c.rotate(p.rotation)
    c.scale(0.67 + Math.abs(Math.sin(p.rotation + p.seed)) * 0.33, 1)
    c.drawImage(sprites[p.index], -head, -head, head * 2, head * 2)
    c.restore()
  }

  function drawStorm(dt: number, strength: number, amount: number) {
    if (strength <= 0 || amount <= 0) { flash = 0; return }
    strikeIn -= dt * (0.26 + strength * amount * 2)
    if (strikeIn <= 0) {
      strikeIn = 6 + random() * 13
      flash = 1
      let x = w * (0.15 + random() * 0.68), y = -8
      const main: [number, number][] = [[x, y]]
      const end = h * (0.42 + random() * 0.39)
      while (y < end) { x += (random() - 0.5) * 58 * unit; y += (17 + random() * 35) * unit; main.push([x, y]) }
      const [bx, by] = main[Math.floor(main.length * 0.4)]
      strike = [main, [[bx, by], [bx - 31 * unit, by + 37 * unit], [bx - 17 * unit, by + 70 * unit], [bx - 58 * unit, by + 122 * unit]]]
    }
    if (flash < 0.012) return
    ctx!.fillStyle = hexA('#b9ccf8', flash * strength * 0.15)
    ctx!.fillRect(0, 0, w, h)
    for (let i = 0; i < strike.length; i++) {
      ctx!.strokeStyle = hexA('#e9eeff', flash * (i ? 0.43 : 0.92) * strength)
      ctx!.lineWidth = (i ? 1.1 : 2.1) * unit
      ctx!.beginPath()
      strike[i].forEach(([x, y], j) => j ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y))
      ctx!.stroke()
    }
    flash *= Math.exp(-dt * 7.4)
  }

  return {
    scale,
    resize(width, height) {
      const x = width / w, y = height / h
      for (const p of particles) { p.x *= x; p.y *= y }
      w = width; h = height; unit = Math.max(0.37, h / 720)
    },
    frame(_seconds, k, dt) {
      wind = num(params.wind, 15) / 100
      size = num(params.size, 100) / 100
      speed = num(params.speed, 100) / 100
      chaos = num(params.chaos, 30) / 100
      length = num(params.length, 50) / 100
      depth = num(params.depth, 50) / 100
      opacity = num(params.opacity, 85) / 100
      clock += dt * speed
      const total = Math.round((AMOUNT[key] ?? AMOUNT.rain) * Math.min(1.55, Math.max(0.47, w / h / 1.78)))
      while (particles.length < total) particles.push(newParticle(true))
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, w, h)
      if (!k || !opacity) { flash = 0; return }
      if (key === 'sandstorm' || key === 'sea_spray') {
        const haze = ctx.createLinearGradient(0, h, 0, 0)
        haze.addColorStop(0, hexA(color, (key === 'sandstorm' ? 0.36 : 0.19) * k * opacity))
        haze.addColorStop(1, hexA(color, key === 'sandstorm' ? 0.1 * k * opacity : 0))
        ctx.fillStyle = haze
        ctx.fillRect(0, 0, w, h)
      }
      ctx.lineCap = 'round'
      const visible = Math.min(total, Math.ceil(total * k + 3))
      for (let i = 0; i < visible; i++) {
        let p = particles[i]
        if (!move(p, dt)) p = particles[i] = newParticle(false)
        const amount = ease((k - i / total) * 10 + 0.04) * ease(k * 14)
        const d = 1 + (p.z - 0.53) * depth * 1.55
        const a = (0.48 + p.z * 0.52) * opacity * amount
        const r = unit * size * d
        if (a <= 0.001) continue
        if (key === 'wind') {
          drawWind(p, a * (0.24 + 0.56 * ease(p.z * 2)))
        } else if (key === 'embers') {
          drawEmber(ctx, p, r, a)
        } else if (rain || key === 'sandstorm') {
          const trail = (0.010 + length * 0.061) * (key === 'hail' ? 0.43 : key === 'sandstorm' ? 1.7 : 1)
          ctx.strokeStyle = hexA(color, a * 0.55)
          ctx.lineWidth = Math.max(0.45, r * 1.15)
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.vx * trail, p.y - p.vy * trail)
          ctx.stroke()
          if (key === 'hail') {
            ctx.globalAlpha = a * 0.8
            const dot = r * 2.9
            ctx.drawImage(sprites[p.index], p.x - dot, p.y - dot, dot * 2, dot * 2)
            ctx.globalAlpha = 1
          }
        } else {
          const radius = r * (key === 'snow' ? (2.0 + 4.7 * p.z ** 2) : key === 'ash' ? 1.9 + 5.2 * p.z ** 1.6 :
            hover ? (key === 'fireflies' ? 5.7 : 2.3) + p.z * 3.4 : key === 'sea_spray' ? 1.9 + 3 * p.z : 4.9 + p.z * 5.2)
          const pulse = hover ? (0.21 + 0.79 * (0.5 + 0.5 * Math.sin(clock * (0.83 + p.z * 1.26) + p.seed)) ** 2) : 1
          const rise = up ? ease((p.y / h - 0.55) * 7) : 1
          ctx.save()
          ctx.globalAlpha = a * pulse * rise * (key === 'ash' ? 0.72 : 1)
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          if (key === 'leaves' || key === 'ash' || key === 'petals') ctx.scale(0.17 + 0.83 * Math.abs(Math.cos(p.rotation + p.seed)), 1)
          ctx.drawImage(sprites[p.index], -radius, -radius, radius * 2, radius * 2)
          if (key === 'diamond_dust' && pulse > 0.65 && p.index === 1) {
            ctx.strokeStyle = hexA(mixHex(glowTint, '#ffffff', 0.66), 0.64)
            ctx.lineWidth = 0.6
            ctx.beginPath(); ctx.moveTo(-radius * 1.46, 0); ctx.lineTo(radius * 1.46, 0)
            ctx.moveTo(0, -radius * 1.46); ctx.lineTo(0, radius * 1.46); ctx.stroke()
          }
          ctx.restore()
        }
      }
      if (key === 'storm') drawStorm(dt, num(params.lightning, 45) / 100, k)
    },
    dispose() { particles.length = 0 },
  }
}
