/** Abstract light, in any layer (transparent): bokeh, aurora, silk (flowing ribbons), light rays, dust motes. The
 *  intensity is how much of it there is; size and speed shape it. Slower on the far layer and livelier in front
 *  gives depth. */
import { rgb, shader } from '../gl'
import { hexA, mixHex, rng } from '../random'
import { num, str, type EffectFactory } from './types'

const FRAGMENTS: Record<string, string> = {
  aurora: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float x = uv.x * 3.0 * u_res.x / u_res.y / 1.7;
  float t = u_time;
  vec3 col = vec3(0.0); float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y = 0.62 - fi * 0.07 + 0.1 * sin(x * 1.2 + t + fi * 2.1) + 0.09 * (fbm(vec2(x * 1.3 + t * 0.6 + fi * 3.0, t * 0.3)) - 0.5);
    float d = uv.y - y;
    float curtain = exp(-max(d, 0.0) * (14.0 - 8.0 * u_size)) * smoothstep(-0.03, 0.0, d);
    curtain *= 0.45 + 0.55 * fbm(vec2(x * 9.0 + fi * 5.0, uv.y * 1.5 - t * 1.5));
    col += mix(u_a, u_b, fi / 2.0 + 0.3 * (uv.y - y)) * curtain;
    a += curtain;
  }
  vec3 tint = col / max(0.0001, a);
  a = clamp(a * u_amount, 0.0, 1.0) * 0.95;
  gl_FragColor = vec4(tint * a, a);
}`,
  flow: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float t = u_time;
  float v = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float y = 0.5 + 0.2 * sin(uv.x * (2.0 + fi * 0.7) + t * (0.6 + fi * 0.15) + fi * 1.7) + 0.12 * (fbm(vec2(uv.x * 2.0 + fi, t * 0.2)) - 0.5);
    float d = abs(uv.y - y);
    v += exp(-d * (60.0 - 45.0 * u_size)) * 0.6 + exp(-d * 8.0) * 0.08;
  }
  vec3 col = mix(u_a, u_b, uv.x);
  float a = clamp(v * u_amount, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}`,
  rays: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 d = vec2((uv.x - 0.18) * u_res.x / u_res.y, uv.y - 1.15);
  float ang = atan(d.x, -d.y);
  float r = length(d);
  float t = u_time;
  float rays = pow(fbm(vec2(ang * (6.0 + 10.0 * (1.0 - u_size)), t)), 2.5) * 2.6;
  float a = clamp(rays * exp(-r * 0.9) * u_amount, 0.0, 1.0);
  vec3 col = mix(u_a, u_b, clamp(r * 0.6, 0.0, 1.0));
  gl_FragColor = vec4(col * a, a);
}`,
  caustics: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0) * mix(12.0, 3.0, u_size);
  float t = u_time * 1.9;
  p += vec2(sin(p.y * 1.33 + t), cos(p.x * 1.68 - t)) * 0.54;
  float cells = abs(sin(p.x * 2.4 + p.y * 1.4) + sin(p.y * 3.1 - p.x * 0.8 + t));
  float fine = (1.0 - smoothstep(0.025, 0.23, cells)) * smoothstep(0.24, 0.68, noise(p * 0.8 + t));
  float a = clamp((fine * 0.49 + exp(-cells * 2.4) * 0.16) * u_amount, 0.0, 1.0);
  vec3 col = mix(u_a, u_b, smoothstep(0.0, 1.0, uv.y + noise(p) * 0.21));
  gl_FragColor = vec4(col * a, a);
}`,
  ink: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0) * mix(5.0, 1.6, u_size);
  float t = u_time * 0.9;
  vec2 turn = vec2(fbm(p * 1.9 + t * 0.7), fbm(p * 1.7 - t * 0.5 + 27.0));
  vec2 fold = vec2(fbm(p * 2.0 + turn * 3.0), fbm(p * 2.2 - turn * 2.7 + 9.0));
  float pigment = fbm(p * 2.1 + fold * 4.3 - vec2(t * 0.45, t * 0.17));
  float veins = 1.0 - smoothstep(0.0, 0.08, abs(pigment - 0.59));
  float wash = smoothstep(0.28, 0.77, pigment) * 0.69 + veins * 0.09;
  float a = clamp(wash * u_amount, 0.0, 0.86);
  vec3 col = mix(u_a, u_b, smoothstep(0.35, 0.67, fold.x));
  gl_FragColor = vec4(col * a, a);
}`,
  prisms: `
uniform vec3 u_a, u_b; uniform float u_amount, u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (uv - vec2(0.21, 0.58)) * vec2(u_res.x / u_res.y, 1.0);
  p.x += 0.16 * sin(u_time);
  float angle = atan(p.y, p.x);
  float r = length(p);
  float radius = mix(0.28, 0.91, u_size);
  float a = 0.0;
  vec3 color = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float j = float(i);
    float d = (r - radius - 0.133 * j - sin(angle * 3.0 + u_time + j) * 0.042) * 28.0;
    float line = exp(-d * d) * pow(noise(vec2(angle * 5.2 + j * 5.0, u_time * 0.8)), 1.6);
    float hue = clamp(0.5 + d * 0.4 + 0.23 * sin(angle * 2.0 + j), 0.0, 1.0);
    color += mix(u_a, u_b, hue) * line;
    a += line;
  }
  gl_FragColor = vec4(color * u_amount * 0.75, a * u_amount * 0.75);
}`,
}

function glStyle(style: string): EffectFactory {
  return ({ canvas, params }) => {
    const s = shader(canvas, FRAGMENTS[style], true)
    if (!s) return null
    let phase = 0
    const a = rgb(params.color_a, '#f2c46d'), b = rgb(params.color_b, '#7a5cff')
    return {
      scale: 0.5,
      frame(_seconds, k, dt) {
        phase += dt * num(params.speed, 30) / 100 * 0.69
        s.draw({ u_time: phase, u_a: a, u_b: b, u_amount: k, u_size: num(params.size, 50) / 100 })
      },
      dispose: s.dispose,
    }
  }
}


const TAU = Math.PI * 2
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const APERTURES = ['round', 'hex', 'octagon', 'cat', 'ring', 'heart', 'star']

function aperture(c: CanvasRenderingContext2D, shape: string, r: number) {
  c.beginPath()
  if (shape === 'hex' || shape === 'octagon' || shape === 'star') {
    const n = shape === 'hex' ? 6 : shape === 'star' ? 10 : 8
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n - Math.PI * 0.5
      const radius = r * (shape === 'star' && i % 2 ? 0.46 : 1)
      if (i) c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius)
      else c.moveTo(Math.cos(a) * radius, Math.sin(a) * radius)
    }
  } else if (shape === 'cat') {
    c.moveTo(-r, 0)
    c.bezierCurveTo(-r * 0.38, -r * 0.76, r * 0.38, -r * 0.76, r, 0)
    c.bezierCurveTo(r * 0.38, r * 0.76, -r * 0.38, r * 0.76, -r, 0)
  } else if (shape === 'heart') {
    c.moveTo(0, r * 0.88)
    c.bezierCurveTo(-r * 1.56, -r * 0.14, -r * 1.06, -r * 1.24, 0, -r * 0.49)
    c.bezierCurveTo(r * 1.06, -r * 1.24, r * 1.56, -r * 0.14, 0, r * 0.88)
  } else {
    c.arc(0, 0, r, 0, TAU)
  }
  c.closePath()
}

function bokehSprite(shape: string, color: string, soft: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 112
  const c = canvas.getContext('2d')!
  c.translate(56, 56)
  const rim = mixHex(color, '#fff8ee', 0.55)
  if (soft) {
    for (let i = 11; i >= 0; i--) {
      aperture(c, shape, 26 + i * 2.4)
      c.fillStyle = hexA(color, (0.027 + (11 - i) * 0.007) * (shape === 'ring' ? 0.55 : 1))
      c.fill()
    }
  } else {
    const gradient = c.createRadialGradient(-6, 1, 0, 0, 0, 38)
    gradient.addColorStop(0, hexA(color, shape === 'ring' ? 0.015 : 0.26))
    gradient.addColorStop(0.64, hexA(color, shape === 'ring' ? 0.055 : 0.17))
    gradient.addColorStop(0.86, hexA(color, shape === 'ring' ? 0.23 : 0.29))
    gradient.addColorStop(0.96, hexA(rim, shape === 'ring' ? 0.83 : 0.62))
    gradient.addColorStop(1, hexA(color, 0.29))
    aperture(c, shape, 39)
    c.fillStyle = gradient
    c.fill()
    c.lineWidth = 0.92
    c.strokeStyle = hexA(rim, 0.55)
    c.stroke()
    if (shape === 'ring' || shape === 'round') {
      c.strokeStyle = hexA('#fbddff', 0.61)
      c.beginPath(); c.arc(0, 0, 37, Math.PI * 0.99, Math.PI * 1.62); c.stroke()
      c.strokeStyle = hexA('#a8efff', 0.53)
      c.beginPath(); c.arc(0, 0, 36.6, Math.PI * 0.12, Math.PI * 0.52); c.stroke()
    }
  }
  return canvas
}

interface Mote { x: number; y: number; z: number; phase: number; color: number; shape: number; angle: number }

const particles: EffectFactory = ({ canvas, params, seed }) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const style = str(params.style, 'bokeh')
  const dust = style === 'dust', stars = style === 'constellation'
  const random = rng([...seed].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 7))
  const a = str(params.color_a, '#f2c46d'), b = str(params.color_b, '#7a5cff')
  const colors = [a, mixHex(a, b, 0.43), b, mixHex(a, '#fff4e0', 0.39)]
  const apertureStyle = str(params.aperture, 'round')
  const shapes = apertureStyle === 'mixed' ? APERTURES : [apertureStyle]
  const sprites = dust || stars ? [] : shapes.map((shape) => colors.map((c) => ({
    sharp: bokehSprite(shape, c, false), soft: bokehSprite(shape, c, true),
  })))
  const scale = Math.min(1.5, window.devicePixelRatio || 1)
  let w = 1, h = 1, time = 0
  const count = dust ? 175 : stars ? 68 : 87
  const motes: Mote[] = Array.from({ length: count }, () => ({
    x: -0.15 + random() * 1.3, y: -0.15 + random() * 1.3, z: random(), phase: random() * TAU,
    color: Math.floor(random() * colors.length), shape: Math.floor(random() * shapes.length), angle: (random() - 0.5) * 1.1,
  }))
  return {
    scale,
    resize(width, height) { w = width; h = height },
    frame(_seconds, k, dt) {
      const size = num(params.size, 50) / 100, speed = num(params.speed, 30) / 100
      const focus = num(params.focus, 48) / 100, depth = num(params.depth, 65) / 100
      const bloom = num(params.bloom, 45) / 100, spread = num(params.scatter, 85) / 100
      time += dt * speed
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'screen'
      const visible: { x: number; y: number; a: number; color: string }[] = []
      for (let i = 0; i < count; i++) {
        const m = motes[i]
        const alpha = clamp((k - i / count) * 8 + 0.10) * clamp(k * 12)
        if (alpha < 0.001) continue
        const z = 0.62 + m.z * depth * 1.64
        m.x += Math.cos(m.phase + time * 0.27) * dt * speed * (0.012 + m.z * 0.03)
        m.y -= (0.006 + m.z * 0.018) * dt * speed
        if (m.x < -0.15) m.x += 1.3
        if (m.x > 1.15) m.x -= 1.3
        if (m.y < -0.15) m.y += 1.3
        const x = w * (0.5 + (m.x - 0.5) * (stars || dust ? 1 : 0.43 + 0.66 * spread))
        const y = h * (0.54 + (m.y - 0.54) * (stars || dust ? 1 : 0.36 + 0.66 * spread))
        const pulse = 0.57 + 0.43 * Math.sin(time * (0.85 + m.z * 0.7) + m.phase)
        const color = colors[m.color]
        if (dust || stars) {
          const r = Math.max(0.55, h * 0.0029) * (0.32 + m.z * 0.87) * (0.54 + size * 1.45)
          ctx.fillStyle = hexA(color, alpha * pulse * (stars ? 0.94 : 0.7))
          ctx.beginPath()
          ctx.arc(x, y, r, 0, TAU)
          ctx.fill()
          if (stars) visible.push({ x, y, a: alpha * pulse, color })
          continue
        }
        const sprite = sprites[m.shape][m.color]
        const r = Math.max(4.5, h * 0.058) * (0.52 + size * 1.95) * (0.16 + z * m.z ** 1.35)
        const sharp = clamp(focus + (1 - m.z) * 0.29 - depth * m.z * 0.49)
        const angle = shapes[m.shape] === 'cat' ? Math.atan2(y - h * 0.5, x - w * 0.5) + Math.PI * 0.5 : m.angle + Math.sin(time * 0.65 + m.phase) * 0.19
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle)
        ctx.globalAlpha = alpha * pulse * (0.24 + (1 - sharp) * 0.32 + bloom * 0.38)
        ctx.drawImage(sprite.soft, -r * 1.16, -r * 1.16, r * 2.32, r * 2.32)
        ctx.globalAlpha = alpha * pulse * sharp * 0.79
        ctx.drawImage(sprite.sharp, -r, -r, r * 2, r * 2)
        ctx.restore()
      }
      if (stars) {
        const reach = Math.min(w, h) * (0.13 + size * 0.09)
        ctx.lineWidth = Math.max(0.65, h * 0.001)
        for (let i = 0; i < visible.length; i++) {
          const p = visible[i]
          for (let j = i + 1; j < visible.length; j++) {
            const q = visible[j], distance = Math.hypot(p.x - q.x, p.y - q.y)
            if (distance > reach || distance < reach * 0.12) continue
            ctx.strokeStyle = hexA(p.color, (1 - distance / reach) * Math.min(p.a, q.a) * 0.44)
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke()
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    },
    dispose() {},
  }
}

export const abstract: EffectFactory = (env) => {
  const style = str(env.params.style, 'bokeh')
  return style in FRAGMENTS ? glStyle(style)(env) : particles(env)
}
