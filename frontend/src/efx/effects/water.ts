import { rgb, shader } from '../gl'
import { hexA, mixHex } from '../random'

export const WATER_FRAGMENT = `
uniform vec3 u_water, u_light;
uniform vec2 u_flow;
uniform float u_roughness, u_coast, u_aspect;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float distance = 1.0 - uv.y;
  vec2 p = vec2((uv.x - 0.5) * u_aspect * 2.1, 2.0) / (0.42 + distance * 2.5);
  p -= u_flow;
  float wave = sin(p.y * 24.0 + sin(p.x * 3.8) * 0.87 + noise(p * vec2(1.4, 1.8)) * 5.0);
  float crossWave = sin(p.y * 52.0 - p.x * 2.1 + noise(p * 3.2) * 5.5 - u_time * 3.0);
  float ripples = wave * 0.58 + crossWave * 0.42;
  float broken = smoothstep(0.42, 0.76, noise(p * vec2(5.1, 1.9)));
  float highlight = smoothstep(0.68, 0.96, ripples) * broken * (0.13 + u_roughness * 0.64);
  float sheen = exp(-abs(uv.x - 0.69 + ripples * 0.012) * (6.0 + uv.y * 4.0));
  float foam = u_coast * smoothstep(0.87, 0.99, wave) * smoothstep(0.5, 0.81, noise(p * 2.5));
  vec3 look = mix(u_water * 0.64, mix(u_water, u_light, 0.32), uv.y);
  look += (u_light * sheen + vec3(0.32, 0.42, 0.48)) * highlight + u_light * foam * 0.24;
  look *= 0.91 + ripples * 0.13 * u_roughness;
  float alpha = mix(0.75, 0.47, uv.y) + 0.16 * highlight;
  gl_FragColor = vec4(look * alpha, alpha);
}`

export function waterSurface(water: string, light: string) {
  const canvas = document.createElement('canvas')
  const surface = shader(canvas, WATER_FRAGMENT, true)
  const tint = rgb(water), reflection = rgb(light)
  let clock = 0, flowX = 0, flowY = 0
  return {
    resize(width: number, height: number) {
      canvas.width = Math.max(2, Math.round(width * 0.62))
      canvas.height = Math.max(2, Math.round(height * 0.31))
    },
    draw(ctx: CanvasRenderingContext2D, width: number, height: number, dt: number, current: number, direction: number, ripples: number, coast: boolean) {
      if (height <= 0) return
      const step = dt * current * 0.82
      const angle = direction * Math.PI / 180
      clock += step
      flowX += Math.sin(angle) * step
      flowY -= Math.cos(angle) * step
      if (surface) {
        surface.draw({ u_time: clock, u_flow: [flowX, flowY], u_water: tint, u_light: reflection, u_roughness: ripples,
          u_coast: Number(coast), u_aspect: width / height })
        ctx.drawImage(canvas, 0, 0, width, height)
        return
      }
      const wash = ctx.createLinearGradient(0, 0, 0, height)
      wash.addColorStop(0, hexA(mixHex(water, light, 0.5), 0.55))
      wash.addColorStop(1, hexA(water, 0.8))
      ctx.fillStyle = wash
      ctx.fillRect(0, 0, width, height)
      for (let i = 1; i < 90; i++) {
        const depth = ((i / 90 - flowY * 0.08) % 1 + 1) % 1
        const x = (((i * 0.618 + flowX * (0.02 + depth * 0.06)) % 1 + 1) % 1) * width
        ctx.fillStyle = hexA(light, (0.15 + ripples * 0.35) * (0.55 + Math.sin(i * 12.4 + clock) * 0.4))
        ctx.fillRect(x, height * depth ** 2, 3 + depth * 54 * (0.5 + ripples), 1)
      }
    },
    dispose() { surface?.dispose() },
  }
}
