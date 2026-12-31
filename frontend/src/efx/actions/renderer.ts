/**
 * Action effects (plan 141): one canvas draws every play showing now, whatever the number of characters (a WebGL
 * context each would run out: browsers keep few). A layer is a box drawn with its kind's shader, its light added
 * to what is already there.
 */
import { fragmentOf, MARGIN } from './layers'
import { phaseOf, type Resolved } from './resolve'

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'

export interface Box { left: number; top: number; width: number; height: number }
/** One play on one character: where its card is (the canvas's CSS pixels) and how far in it is. */
export interface Quad { box: Box; play: Resolved; elapsed: number }

export interface ActionRenderer {
  /** Draws these plays; `scale`: canvas pixels per CSS pixel. */
  draw: (quads: Quad[], scale: number) => void
  dispose: () => void
}

interface Program { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }

export function actionRenderer(canvas: HTMLCanvasElement): ActionRenderer | null {
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }) as WebGLRenderingContext | null
  } catch {
    gl = null
  }
  if (!gl || gl.isContextLost()) return null
  const g = gl
  const compile = (type: number, source: string) => {
    const s = g.createShader(type)
    if (!s) return null
    g.shaderSource(s, source)
    g.compileShader(s)
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
      console.warn('Action effect shader:', g.getShaderInfoLog(s))
      return null
    }
    return s
  }
  const vs = compile(g.VERTEX_SHADER, VERTEX)
  if (!vs) return null
  const buffer = g.createBuffer()
  g.bindBuffer(g.ARRAY_BUFFER, buffer)
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
  g.enable(g.BLEND)
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
  g.clearColor(0, 0, 0, 0)

  const programs = new Map<string, Program | null>()
  const programOf = (type: string): Program | null => {
    if (programs.has(type)) return programs.get(type)!
    let made: Program | null = null
    const source = fragmentOf(type)
    const fs = source ? compile(g.FRAGMENT_SHADER, source) : null
    if (fs) {
      const program = g.createProgram()!
      g.attachShader(program, vs)
      g.attachShader(program, fs)
      g.bindAttribLocation(program, 0, 'p')
      g.linkProgram(program)
      if (g.getProgramParameter(program, g.LINK_STATUS)) {
        const locations = new Map<string, WebGLUniformLocation | null>()
        made = { program, at: (name) => {
          if (!locations.has(name)) locations.set(name, g.getUniformLocation(program, name))
          return locations.get(name)!
        } }
      } else console.warn('Action effect shader:', g.getProgramInfoLog(program))
    }
    programs.set(type, made)
    return made
  }

  return {
    draw(quads, scale) {
      g.viewport(0, 0, canvas.width, canvas.height)
      g.clear(g.COLOR_BUFFER_BIT)
      g.enableVertexAttribArray(0)
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
      for (const { box, play, elapsed } of quads) {
        const cw = box.width * scale, ch = box.height * scale
        const w = cw * MARGIN, h = ch * MARGIN
        const x = (box.left + box.width / 2) * scale - w / 2
        const y = canvas.height - (box.top + box.height / 2) * scale - h / 2
        for (const layer of play.layers) {
          const phase = phaseOf(layer, elapsed, play.seconds)
          const made = phase && programOf(layer.type)
          if (!phase || !made) continue
          g.useProgram(made.program)
          g.viewport(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
          g.uniform2f(made.at('u_res'), Math.round(w), Math.round(h))
          g.uniform2f(made.at('u_origin'), Math.round(x), Math.round(y))
          g.uniform2f(made.at('u_card'), cw, ch)
          g.uniform1f(made.at('u_time'), phase.p * layer.length * play.seconds + layer.seed * 20)
          g.uniform1f(made.at('u_p'), phase.p)
          g.uniform1f(made.at('u_env'), phase.env)
          g.uniform1f(made.at('u_seed'), layer.seed)
          g.uniform1f(made.at('u_solid'), layer.solid ? 1 : 0)
          g.uniform3f(made.at('u_color'), layer.color[0], layer.color[1], layer.color[2])
          g.uniform4f(made.at('u_shift'), layer.shift[0], layer.shift[1], layer.shift[2], layer.shift[3])
          g.uniform4f(made.at('u_v'), layer.v[0], layer.v[1], layer.v[2], layer.v[3])
          g.uniform4f(made.at('u_w'), layer.w[0], layer.w[1], layer.w[2], layer.w[3])
          g.uniform4f(made.at('u_x'), layer.x[0], layer.x[1], layer.x[2], layer.x[3])
          g.drawArrays(g.TRIANGLES, 0, 3)
        }
      }
    },
    dispose() {
      for (const made of programs.values()) if (made) g.deleteProgram(made.program)
      g.deleteShader(vs)
      g.deleteBuffer(buffer)
      g.getExtension('WEBGL_lose_context')?.loseContext()  // browsers keep few contexts: give this one back now
    },
  }
}

/** For the GPU check: every layer's shader built and drawn once on this canvas. The kinds that failed. */
export function checkLayers(canvas: HTMLCanvasElement, types: string[]): string[] {
  const renderer = actionRenderer(canvas)
  if (!renderer) return ['webgl context']
  const failed: string[] = []
  const warn = console.warn
  for (const type of types) {
    let bad = false
    console.warn = (...args: unknown[]) => { bad = true; warn(...args) }
    renderer.draw([{ box: { left: 40, top: 30, width: 120, height: 160 }, elapsed: 0.6, play: { seconds: 2, layers: [
      { type, solid: false, start: 0, length: 1, color: [1, 0.6, 0.2], shift: [-0.2, 0.2, -0.4, 0.4], v: [0.7, 0.6, 0.5, 0.5], w: [0.6, 0.4, 0, 1], x: [0.5, 0.5, 0, 0], seed: 0.37 }] } }], 1)
    console.warn = warn
    if (bad) failed.push(type)
  }
  renderer.dispose()
  return failed
}
