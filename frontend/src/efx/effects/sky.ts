import { rgb, shader } from '../gl'
import { num, str, type EffectFactory } from './types'

const TIMES = {
  dawn: { top: '#334e89', mid: '#c78caa', horizon: '#ffca97', body: '#fff0c4', night: 0.28 },
  day: { top: '#245296', mid: '#5796c6', horizon: '#c4e2e3', body: '#fff8d9', night: 0 },
  dusk: { top: '#141a45', mid: '#694c80', horizon: '#f59b6d', body: '#ffe8a7', night: 0.52 },
  night: { top: '#050817', mid: '#101a36', horizon: '#293555', body: '#e5edff', night: 1 },
}

const STYLE: Record<string, number> = { cumulus: 0, cirrus: 1, storm: 2, layered: 3, flat: 4 }

const FRAGMENT = `
uniform vec3 u_top, u_mid, u_horizon, u_body_color, u_cloud;
uniform vec3 u_body;
uniform vec4 u_cloud_shape; // style, scale, elevation, cover
uniform vec2 u_cloud_clock;
uniform float u_show, u_moon, u_phase, u_glow, u_stars, u_night;

// Broad, shallow cloud banks. The flatter underside and overlapping upper lobes give density somewhere to gather.
vec2 cloudBank(vec2 p, float seed, float develop, float cover, float storm, float sunSide) {
  float cell = floor(p.x);
  vec2 result = vec2(-2.0, 0.0);
  p.y += (noise(vec2(p.x * 0.52 + seed, 9.8)) - 0.5) * (1.08 + 0.47 * storm);
  float lobes = noise(vec2(p.x * 4.2 + seed, develop * 0.31));
  float curls = fbm(p * vec2(4.7, 2.4) + vec2(seed, develop * 0.19));
  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    float shape = hash(vec2(id, seed));
    float form = hash(vec2(id + 73.1, seed));
    float x = id + 0.25 + shape * 0.54;
    float y = (form - 0.5) * mix(1.44, 0.92, storm) + 0.11 * sin(develop * 0.7 + form * 11.0);
    vec2 delta = p - vec2(x, y);
    delta.y -= 0.13 * sin(delta.x * 2.9 + form * 5.0);
    float upper = 0.57 + form * 0.30 + lobes * (0.43 - storm * 0.16);
    float lower = 0.32 + shape * 0.18 + storm * 0.17;
    vec2 q = delta / vec2(0.48 + shape * 0.43 + storm * 0.35, delta.y > 0.0 ? upper : lower);
    float occupied = smoothstep(shape * 0.79 - 0.16, shape * 0.79 + 0.25, cover);
    vec2 plume = (delta - vec2((form - 0.46) * 0.61, -0.24)) / vec2(0.80 + shape * 0.35, 0.23 + storm * 0.12);
    float body = 1.0 - dot(q, q);
    float fringe = 0.52 - dot(plume, plume) * 0.79 + (curls - 0.5) * 0.54;
    float density = max(body, fringe) - (1.0 - occupied) * 1.39;
    float light = 0.45 + q.y * 0.33 + q.x * sunSide * 0.17 + (curls - 0.51) * 0.56;
    result.y = mix(result.y, light, smoothstep(-0.13, 0.13, density - result.x));
    result.x = max(result.x, density);
  }
  return vec2(result.x + (curls - 0.5) * 0.58, result.y);
}

// Storybook clouds (style 4): rows of round puffs on a flat base, cut sharp. x: how far inside (its edge at 0), y: the
// height above the cloud's base (for the shade band underneath)
vec2 puffs(vec2 q, float seed, float cover, float develop) {
  float cell = floor(q.x);
  vec2 best = vec2(-9.0, 0.0);
  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    float h = hash(vec2(id, seed));
    if (h > cover * 1.15) continue;
    vec2 c = vec2(id + 0.5 + (hash(vec2(id + 3.7, seed)) - 0.5) * 0.3, (hash(vec2(id, seed + 9.1)) - 0.5) * 0.9);
    float w = 0.2 + hash(vec2(id + 1.3, seed)) * 0.16;
    vec2 r = q - c;
    float d = -9.0;
    for (int k = 0; k < 4; k++) {
      float fk = float(k);
      float big = (k == 1 || k == 2) ? 1.0 : 0.0;
      float rad = (0.1 + 0.06 * hash(vec2(id + fk * 7.3, seed))) * (1.0 + 0.45 * big);
      float bob = 0.012 * sin(develop * 0.8 + fk * 1.7 + id);
      d = max(d, rad - length(r - vec2((fk / 3.0 - 0.5) * 2.0 * w, rad * 0.5 + bob)));
    }
    d = min(d, r.y + 0.015);
    if (d > best.x) best = vec2(d, r.y);
  }
  return best;
}

vec3 bankColor(float sun, vec3 shade, vec3 light) {
  return mix(shade, light, smoothstep(0.08, 0.94, sun));
}

float crater(vec2 p, vec2 center, float radius) {
  vec2 q = (p - center) / radius;
  q.x += q.y * 0.11;
  float d = length(q);
  float rim = exp(-abs(d - 0.91) * 9.0) * (0.54 + clamp(q.x * 0.35, -0.35, 0.35));
  return rim * 0.24 - (1.0 - smoothstep(0.16, 0.88, d)) * 0.21;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec2 p = uv * vec2(aspect, 1.0);
  vec2 rel = p - u_body.xy * vec2(aspect, 1.0);
  float d = length(rel);
  vec3 col = mix(u_horizon, u_mid, smoothstep(0.0, 0.53, uv.y));
  col = mix(col, u_top, smoothstep(0.19, 1.0, uv.y));
  float glow = u_show * u_glow;
  col += u_body_color * exp(-d * (3.4 + u_night * 3.2)) * glow * (0.85 - u_night * 0.57);

  vec2 g = p * 128.0;
  vec2 id = floor(g);
  float star = hash(id);
  float starFade = smoothstep(0.05, 0.54, uv.y) * u_night;
  if (star > 1.0 - 0.031 * u_stars) {
    vec2 q = fract(g) - vec2(0.25 + 0.49 * hash(id + 5.0), 0.25 + 0.49 * hash(id - 3.0));
    float sparkle = 0.76 + 0.24 * sin(u_time * (0.6 + hash(id * 3.3)) + star * 98.0);
    vec3 tint = mix(vec3(1.0, 0.80, 0.66), vec3(0.63, 0.80, 1.0), hash(id + 34.0));
    col += tint * starFade * sparkle * (1.0 - smoothstep(0.02, 0.23, length(q)));
  }
  col += vec3(0.18, 0.27, 0.43) * smoothstep(0.32, 0.70, noise(p * 5.0)) *
         exp(-abs(uv.y - 0.62 - 0.27 * sin(uv.x * 3.5 - 1.2)) * 11.0) * starFade * u_stars * 0.36;

  vec2 sphere = rel / u_body.z;
  float r = length(sphere);
  float edge = max(0.015, 0.85 / (u_res.y * u_body.z));
  float disc = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r);
  float hemisphere = sqrt(max(0.0, 1.0 - dot(sphere, sphere)));
  if (u_moon > 0.5) {
    if (disc * u_show > 0.001) {
      vec3 n = vec3(sphere, hemisphere);
      float angle = (1.0 - u_phase) * 3.141593;
      float lit = smoothstep(-0.035, 0.075, dot(n, vec3(-sin(angle), 0.0, cos(angle))));
      float stone = fbm(sphere * 3.1 + vec2(7.3, 2.8));
      float grit = noise(sphere * 17.0 + 5.0);
      float maria = smoothstep(0.39, 0.65, stone + 0.12 * grit);
      float pits = crater(sphere, vec2(-0.30, -0.51), 0.19);
      pits += crater(sphere, vec2(-0.53, 0.14), 0.14);
      pits += crater(sphere, vec2(0.17, 0.29), 0.095);
      pits += crater(sphere, vec2(0.47, -0.13), 0.13);
      pits += crater(sphere, vec2(0.01, -0.24), 0.083);
      float relief = 0.68 + n.z * 0.17 - maria * 0.32 + grit * 0.075 + pits;
      vec3 moon = mix(u_body_color, vec3(0.92, 0.87, 0.77), 0.23) * relief;
      col = mix(col, moon * (0.09 + 0.91 * lit), disc * u_show * (0.79 + 0.21 * lit));
    }
    col += u_body_color * exp(-r * r / 9.0) * glow * (0.07 + 0.17 * u_phase) * (1.0 - disc * 0.88);
  } else {
    vec3 sun = mix(u_body_color * vec3(1.0, 0.79, 0.64), vec3(1.0, 0.99, 0.91), pow(hemisphere, 0.55));
    col = mix(col, sun, disc * u_show);
    col += u_body_color * exp(-r * r / 12.0) * glow * 0.48;
  }

  float style = u_cloud_shape.x;
  float scale = u_cloud_shape.y;
  float height = u_cloud_shape.z;
  float cover = u_cloud_shape.w;
  float thick = step(1.5, style) * (1.0 - step(2.5, style));
  vec2 drift = vec2(u_cloud_clock.x, u_cloud_clock.x * 0.06);
  float develop = u_cloud_clock.y;
  float center = mix(0.28, 0.76, height);
  float lightSide = u_body.x < 0.5 ? -1.0 : 1.0;
  if (cover > 0.001 && abs(style - 1.0) > 0.5 && style < 3.5) {
    float verticalScale = sqrt(scale);
    vec2 lowerP = vec2(p.x * scale * 0.57 + 3.6, (uv.y - center + 0.15) * 10.4 * verticalScale) - drift * 0.63;
    vec2 upperP = vec2(p.x * scale * 0.76, (uv.y - center - 0.12) * mix(7.7, 6.2, thick) * verticalScale) - drift;
    vec2 lower = cloudBank(lowerP, 6.21, develop * 0.71, cover, thick * 0.75, lightSide);
    vec2 upper = cloudBank(upperP, 14.7, develop, cover, thick, lightSide);
    vec3 shade = mix(u_mid * 0.65 + vec3(0.075), vec3(0.12, 0.15, 0.21), thick);
    vec3 lit = mix(u_cloud, u_horizon, 0.38 + thick * 0.19);
    lit = mix(lit, u_body_color, clamp(exp(-d * 3.8) * glow, 0.0, 0.65));
    shade = mix(shade, shade * vec3(0.36, 0.42, 0.57), u_night);
    lit *= mix(1.0, 0.33, u_night);
    float opacity = smoothstep(0.003, 0.14, cover);
    float lowMask = smoothstep(-0.07, 0.32, lower.x) * opacity * mix(0.64, 0.82, thick);
    float upperMask = smoothstep(-0.08, 0.38, upper.x) * opacity * mix(0.93, 1.0, thick);
    col = mix(col, bankColor(lower.y, shade, mix(lit, u_horizon * (1.0 - u_night * 0.66), 0.22)), lowMask);
    col = mix(col, bankColor(upper.y, shade, lit), upperMask);
  }
  if (cover > 0.001 && (abs(style - 1.0) < 0.5 || (style > 2.5 && style < 3.5))) {
    vec2 q = vec2((p.x + uv.y * 0.7) * 1.15, (uv.y - center) * 8.3) * scale - drift * 0.47;
    q.y += 0.83 * noise(vec2(q.x * 0.8, q.y * 0.2 + develop));
    float fine = fbm(q * vec2(1.0, 0.78) + vec2(4.0, develop * 0.18));
    float cirrus = smoothstep(mix(0.74, 0.37, cover), mix(0.91, 0.67, cover), fine);
    cirrus *= exp(-abs(uv.y - center - 0.14) * 3.3) * smoothstep(0.0, 0.09, cover);
    col = mix(col, mix(u_cloud, u_horizon, 0.33) * mix(0.96, 0.36, u_night), cirrus * (style > 2.5 ? 0.53 : 0.85));
  }
  if (cover > 0.001 && style > 3.5) {
    // Flat: two flat tones (lit; a shade band underneath), edges one pixel soft: no gradients. A paler row behind.
    float k = scale * 0.9;
    float aa = 1.6 * k / u_res.y;
    vec3 flatLit = mix(u_cloud, u_horizon, 0.18);
    flatLit = mix(flatLit, u_body_color, clamp(exp(-d * 3.8) * glow, 0.0, 0.35)) * mix(1.0, 0.42, u_night);
    vec3 flatShade = mix(flatLit, u_mid * 0.8, 0.38);
    vec2 back = puffs(vec2(p.x * k * 1.35 - drift.x * 0.6, (uv.y - center - 0.1) * k * 1.35), 21.3, cover, develop * 0.7);
    col = mix(col, mix(flatLit, col, 0.38), smoothstep(-aa * 1.35, aa * 1.35, back.x));
    vec2 front = puffs(vec2(p.x * k - drift.x, (uv.y - center) * k), 7.7, cover, develop);
    float band = 1.0 - smoothstep(0.045 - aa, 0.045 + aa, front.y);
    col = mix(col, mix(flatLit, flatShade, band), smoothstep(-aa, aa, front.x));
  }
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.012;
  gl_FragColor = vec4(col, 1.0);
}`

export const sky: EffectFactory = ({ canvas, params, seed }) => {
  const s = shader(canvas, FRAGMENT)
  if (!s) return null
  const time = TIMES[str(params.time, 'dusk') as keyof typeof TIMES] ?? TIMES.dusk
  const moon = time.night === 1
  const show = (moon ? params.moon : params.sun) !== false
  const style = STYLE[str(params.cloud_style, 'layered')] ?? STYLE.layered
  const motion = str(params.cloud_motion, 'billow')
  const palette = { u_top: rgb(time.top), u_mid: rgb(time.mid), u_horizon: rgb(time.horizon),
    u_body_color: rgb(time.body), u_cloud: rgb(params.clouds) }
  let stars = 0, drift = 0, billow = 0
  const offset = [...seed].reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) % 197, 0) / 23
  return {
    scale: 0.66,
    frame(_seconds, cover, dt) {
      stars += dt
      if (motion !== 'still') drift += dt * num(params.wind, 20) * 0.0012
      if (motion === 'billow') billow += dt * num(params.billow, 20) * 0.00085
      s.draw({
        ...palette, u_time: stars, u_night: time.night, u_show: Number(show), u_moon: Number(moon),
        u_phase: num(params.moon_phase, 76) / 100, u_glow: num(params.glow, 45) / 100,
        u_stars: num(params.stars, 60) / 100,
        u_body: [num(params.body_x, 72) / 100, 0.12 + 0.75 * num(params.height, 35) / 100,
          (moon ? 0.058 : 0.078) * num(params.body_size, 100) / 100],
        u_cloud_shape: [style, 6.2 - 4.2 * num(params.cloud_scale, 55) / 100, num(params.cloud_height, 48) / 100, cover],
        u_cloud_clock: [offset + drift, billow],
      })
    },
    dispose: s.dispose,
  }
}
