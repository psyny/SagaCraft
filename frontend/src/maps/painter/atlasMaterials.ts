/** Epic Fantasy grounds and deep water, in tile units. Marks belong to the world, not to individual grid cells. */
export const PAINTED_GROUND = `
uniform sampler2D uGroundDetail;
vec3 gGroundDetail;

vec3 sampleGroundDetail(vec2 p) {
  vec2 q = p / uSize;
  q += vec2(noise(q * 0.69 + 4.5), noise(q * 0.86 - 12.5)) * 0.27;
  vec3 broad = texture2D(uGroundDetail, q * 0.72).rgb;
  vec2 turned = mat2(0.81, 0.59, -0.59, 0.81) * q;
  vec3 finer = texture2D(uGroundDetail, turned * 1.23 + vec2(0.47, 0.19)).rgb;
  return mix(broad, finer, 0.30 + noise(q * 0.51) * 0.27);
}

vec3 groundGrain(vec3 col, vec3 B, vec3 C, float grain) {
  float shade = smoothstep(0.51, 0.87, 1.0 - grain) * MAP_GROUND_DETAIL;
  float ridge = smoothstep(0.51, 0.87, grain) * MAP_GROUND_DETAIL;
  return mix(mix(col, B, shade * 0.74), C * 1.16, ridge * 0.54);
}

float paintedStroke(float d, float width, float px) {
  return 1.0 - smoothstep(max(0.0, width - px), width + px, abs(d));
}

vec3 paintedGround(vec2 q, vec3 A, vec3 B, vec3 C, float patches, float surface) {
  vec2 p = q / uSize;
  float px = gPx / uSize;
  vec2 relief = p / MAP_GROUND_SCALE;
  float mass = fbm(relief * 0.63 + vec2(19.0, 12.0));
  float weather = noise(relief * vec2(1.3, 2.8) + vec2(mass * 2.0, 2.1));
  float lit = smoothstep(0.26, 0.74, 0.58 * mass + 0.42 * weather);
  vec3 col = mix(A, C, lit * patches * 0.82);
  col *= 1.0 + (lit - 0.39) * MAP_GROUND_CONTRAST;
  if (surface < 0.5) return col;

  if ((surface > 1.5 && surface < 2.5) || surface > 4.5) {
    // Windward slopes are softly lit. The lip of a drift is a narrow, continuous stroke.
    float ridge = fract(p.y * 2.7 + p.x * 0.39 + weather * 0.68 + mass * 0.54);
    float lee = smoothstep(0.27, 0.92, ridge) * smoothstep(0.22, 0.58, weather);
    float edge = paintedStroke(ridge - 0.12, 0.031, px * 2.7) * smoothstep(0.39, 0.77, weather);
    col = mix(col, B, lee * (surface > 4.5 ? 0.21 : 0.15));
    return mix(col, C * 1.07, edge * 0.47);
  }

  // Each of these materials supplies its own blades, clay chips or mineral edges.
  float grain = surface < 1.5 ? gGroundDetail.r : surface > 3.5 ? gGroundDetail.b : gGroundDetail.g;
  return groundGrain(col, B, C, grain);
}
`

export const COASTAL_WATER = `
vec3 coastalWater(vec2 q, vec3 A, vec3 B, float shore, float depth, float waves, bool lake) {
  vec2 p = q / uSize;
  float d = max(0.0, shore / uSize);
  float px = gPx / uSize;
  float time = uTime * MAP_WATER_SPEED;
  vec2 wind = normalize(uWind + vec2(0.001, 0.0));
  vec2 along = vec2(-wind.y, wind.x);
  float drift = fbm(p * 0.57 + vec2(time * 0.024, -time * 0.018));
  // The shore gradient ends within the terrain pass's local neighborhood, before a far bank can fall out of it.
  float shelfEnd = mix(0.22, 0.44, clamp(depth * MAP_WATER_SHELF, 0.0, 1.0)) * (0.84 + drift * 0.24);
  float deep = smoothstep(0.025, shelfEnd, d);
  vec3 shallow = mix(A, vec3(0.42, 0.81, 0.71), lake ? 0.36 : 0.56);
  vec3 open = mix(A, B, 0.50 + drift * 0.53);
  vec3 col = mix(shallow, open, deep);

  // Coherent rolling backs and bright crests, masked into strokes that run across the wind.
#ifdef MAP_WATER_STORYBOOK_COAST
  if (!lake) col = storybookOcean(col, q, A, B, shore, waves);
  else
#endif
  {
  float r = dot(p, wind), s = dot(p, along);
  float phase = r * (lake ? 6.4 : 3.65) + (drift - 0.5) * 3.1 + sin(s * 1.91 + r * 0.53) * 0.31;
  phase -= time * (lake ? 0.16 : 0.44);
  float swell = fract(phase);
  float detail = 1.0 - smoothstep(0.025, 0.081, px);
  float back = smoothstep(0.27, 0.71, swell) * (1.0 - smoothstep(0.71, 1.0, swell));
  col = mix(col, B * 0.85, back * (lake ? 0.095 : 0.17));
  float strand = smoothstep(0.49, 0.77, noise(vec2(s * 4.7, floor(phase) * 0.94)));
  float crest = 1.0 - smoothstep(0.022, 0.071 + px * 2.9, abs(swell - 0.13));
  vec3 glint = mix(shallow, vec3(0.89, 0.99, 0.93), lake ? 0.3 : 0.55);
  col = mix(col, glint, crest * strand * detail * (0.10 + waves * (lake ? 0.22 : 0.57)));
  }
  if (d > 0.36) return col;

  // Tidal breakers advance along the shoreline contour, with the second line breaking in longer stretches.
  float windward = noise(vec2(p.x * 3.0, p.y * 4.0) + vec2(time * 0.052, -time * 0.035));
  float surge = sin(windward * 5.6 - time * 1.72) * 0.018;
  float inner = abs(d - 0.034 - surge);
  float outer = abs(d - 0.126 - surge * 1.7 - windward * 0.024);
  float breakUp = noise(vec2(p.x * 13.0, p.y * 18.0) + windward + time * 0.045);
  float first = (1.0 - smoothstep(0.006, 0.018 + px * 0.6, inner)) * smoothstep(0.13, 0.62, windward + breakUp * 0.16);
  float second = (1.0 - smoothstep(0.003, 0.014 + px * 0.6, outer)) * smoothstep(0.41, 0.79, windward);
  float wash = (1.0 - smoothstep(0.02, 0.135, d)) * (0.19 + windward * 0.18);
  float foam = (first + second * 0.77 + wash) * MAP_WATER_FOAM * (lake ? 0.36 : 1.0);
  return mix(col, mix(shallow, vec3(0.96, 1.0, 0.94), 0.82), clamp(foam, 0.0, 1.0));
}
`
export const PAINTED_FLOORS = `
uniform sampler2D uFloorFinishes;
uniform float uHasFloorFinishes;
uniform sampler2D uFloorRelief;
uniform float uHasFloorRelief;

vec2 floorSample(vec2 p, vec2 slot, vec2 quadCenter) {
  // Sample from the same wrapped repeat across a fragment quad so a seam doesn't select a coarse mip.
  vec2 repeat = clamp(p - floor(p + quadCenter), -0.029, 1.029);
  return (slot * 512.0 + 16.5 + repeat * 479.0) / 2048.0;
}

vec3 paintedFloor(vec2 p, float index, float span, vec3 base, vec3 shade, vec3 highlight, out vec2 slope) {
  vec2 slot = vec2(mod(index - 1.0, 4.0), floor((index - 1.0) / 4.0));
  vec2 q = p / (uSize * span) + vec2(0.19, 0.31);
  vec2 quadCenter = (0.5 - mod(floor(gl_FragCoord.xy), 2.0)) * vec2(1.0, -1.0 / gFore) * (gPx / (uSize * span));
  vec3 luma = vec3(0.299, 0.587, 0.114);
  vec2 uv = floorSample(q, slot, quadCenter);
  vec3 pigment = texture2D(uFloorFinishes, uv).rgb;
  float tone = dot(pigment, luma);
  vec3 color = mix(shade, base, smoothstep(0.07, 0.66, tone));
  color = mix(color, highlight, smoothstep(0.55, 1.0, tone) * 0.64);
  color += (pigment - tone) * 0.22;
  color *= 0.90 + noise(p / (uSize * 2.2) + index * 3.7) * 0.18;

  // Only traced joints and slots displace the normal. Pigment doesn't define height.
  float detail = 1.0 - smoothstep(0.19, 0.65, gPx / uSize);
  slope = uHasFloorRelief > 0.5 ? (texture2D(uFloorRelief, uv).rg * 255.0 - 128.0) * (detail / 127.0) : vec2(0.0);
  return mix(base, color, detail);
}
`
