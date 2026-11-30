import { LIGHT_SAMPLE_FLOATS } from './lighting'

const vertex = `
attribute vec4 aSample;    // tile, radial distance, unanimated power
attribute vec4 aSource;    // source offset in tiles, elevation, siren phase
attribute vec2 aAnimation; // preset, stable seed
attribute vec3 aSpot;
attribute vec3 aFalloff;
attribute vec3 aAmbient;
uniform vec2 uCount;
uniform float uBand;
uniform float uTime;
varying vec4 vColor;

float noise1(float time) {
  float at = floor(time), blend = fract(time);
  float a = fract(sin(at * 157.3) * 43758.5);
  float b = fract(sin((at + 1.0) * 157.3) * 43758.5);
  return mix(a, b, blend * blend * (3.0 - 2.0 * blend));
}

float flicker() {
  if (uTime <= 0.0 || aAnimation.x < 0.5) return 1.0;
  float t = uTime;
  float seed = aAnimation.y * 47.0;
  if (aAnimation.x < 1.5) return 0.88 + 0.21 * noise1(t * 1.45 + seed);
  if (aAnimation.x < 2.5) return 0.70 + 0.29 * noise1(t * 6.2 + seed) + 0.09 * noise1(t * 13.1 - seed);
  if (aAnimation.x < 3.5) {
    float dip = step(0.69, noise1(t * 2.1 + seed)) * smoothstep(0.34, 0.81, noise1(t * 14.9 - seed));
    return 0.94 + 0.06 * noise1(t * 8.2 + seed) - 0.78 * dip;
  }
  float phase = fract(t * 1.6 + aSource.w * 0.5);
  return 0.08 + 0.92 * (smoothstep(0.0, 0.055, phase) - smoothstep(0.30, 0.43, phase));
}

void main() {
  float power = aSample.w * flicker();
  vec3 direct = mix(aSpot, aFalloff, smoothstep(0.10, 0.95, aSample.z)) * power;
  if (uBand < 0.5) vColor = vec4(direct, 0.0);
  else if (uBand < 1.5) vColor = vec4(aAmbient * power, 0.0);
  else {
    float weight = max(direct.r, max(direct.g, direct.b)) * 0.45;
    vColor = vec4((0.5 + aSource.xy / 44.0) * weight, aSource.z * 0.25 * weight, weight);
  }
  vec2 cell = aSample.xy + vec2(0.5, uCount.y * uBand + 0.5);
  gl_Position = vec4(cell / (uCount * vec2(1.0, 3.0)) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`

const fragment = `
precision mediump float;
varying vec4 vColor;
void main() { gl_FragColor = vColor; }
`

const attributes: [string, number, number][] = [
  ['aSample', 4, 0], ['aSource', 4, 4], ['aAnimation', 2, 8],
  ['aSpot', 3, 10], ['aFalloff', 3, 13], ['aAmbient', 3, 16],
]

/** Recombine cached per-light samples into a small light field on the GPU. */
export class PlacedLightPass {
  readonly texture: WebGLTexture
  private readonly frame: WebGLFramebuffer
  private readonly buffer: WebGLBuffer
  private readonly program: WebGLProgram
  private readonly countUniform: WebGLUniformLocation | null
  private readonly bandUniform: WebGLUniformLocation | null
  private readonly timeUniform: WebGLUniformLocation | null
  private sampleCount = 0
  private animated = false
  private lastTime: number | null = null
  private cols = 0
  private rows = 0

  constructor(private readonly gl: WebGLRenderingContext) {
    this.program = gl.createProgram()!
    const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const
    for (const [type, source] of shaders) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(this.program, shader)
      gl.deleteShader(shader)
    }
    attributes.forEach(([name], index) => gl.bindAttribLocation(this.program, index, name))
    gl.linkProgram(this.program)
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(this.program)
      gl.deleteProgram(this.program)
      throw new Error(error || 'The placed lights shader did not build')
    }
    this.countUniform = gl.getUniformLocation(this.program, 'uCount')
    this.bandUniform = gl.getUniformLocation(this.program, 'uBand')
    this.timeUniform = gl.getUniformLocation(this.program, 'uTime')
    this.texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST)
    for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE)
    this.frame = gl.createFramebuffer()!
    this.buffer = gl.createBuffer()!
  }

  get active() { return this.sampleCount > 0 }

  upload(cols: number, rows: number, samples: Float32Array, animated: boolean) {
    const { gl } = this
    this.sampleCount = samples.length / LIGHT_SAMPLE_FLOATS
    this.animated = animated
    this.lastTime = null
    if (!this.active) return
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols
      this.rows = rows
      gl.bindTexture(gl.TEXTURE_2D, this.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows * 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, samples, gl.STATIC_DRAW)
  }

  draw(time: number) {
    const frame = this.animated ? time : 0
    if (!this.active || this.lastTime === frame) return
    this.lastTime = frame
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.viewport(0, 0, this.cols, this.rows * 3)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(this.program)
    gl.uniform2f(this.countUniform, this.cols, this.rows)
    gl.uniform1f(this.timeUniform, frame)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    attributes.forEach(([, components, offset], index) => {
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index, components, gl.FLOAT, false, LIGHT_SAMPLE_FLOATS * 4, offset * 4)
    })
    for (let band = 0; band < 3; band++) {
      gl.uniform1f(this.bandUniform, band)
      gl.drawArrays(gl.POINTS, 0, this.sampleCount)
    }
    attributes.forEach((_, index) => gl.disableVertexAttribArray(index))
    gl.disable(gl.BLEND)
  }

  dispose() {
    this.gl.deleteFramebuffer(this.frame)
    this.gl.deleteTexture(this.texture)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.program)
  }
}
