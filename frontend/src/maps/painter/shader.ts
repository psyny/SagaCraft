import { FANTASY_ROUTES } from './fantasyRoutes'
import { GRID_LIGHT } from './lightShader'

/**
 * The map painter's ground pass (plans 47, 48): the terrain (grounds and water), the routes (roads and rivers) and the
 * walls of walled scenery, for the part of the map in view, into a texture the map shader puts under the pictures.
 * Scenery and features are sprites drawn over it (painter/sprites.ts). What each type looks like is data: the style's
 * JSON picks and tunes the patterns and looks below, through the palette texture (painter/data.ts, `encodeArt`).
 *
 * Perspective (plan 51): the map is seen tilted like its standing things (trees, mountains, buildings: drawn from the
 * front, a little from above), so world maps foreshorten marks on the ground. Local maps use overhead ground
 * space for patterns, shorelines and the measured widths of roads and rivers.
 * standing marks (grass strokes, reeds, tufts) stay upright; stones show their near side in shade; roads and rivers
 * are thinner where they run across the screen; the far bank of rivers and shores (facing us) shows.
 *
 * Routes' widths (plan 56): each tile's route has its own (its palette entry's); along its curve the width goes from
 * the tile's at its centre to the two tiles' mean at the edge it crosses, so routes of two widths meet smoothly.
 *
 * Per pixel: the 3 × 3 tiles around the pixel's tile are read once (terrain, variation and edge alignment).
 * Terrain borders are one system for every pair: the point is wobbled by noise and the nearest tile centre wins (the
 * Voronoi of the centres is the grid itself, square or hex); near the border with the nearest tile of another terrain
 * the two blend in a dithered band. Water against land is a sharp shore in the water's shoreline colour.
 *
 * Built for Direct3D's compiler (Windows browsers: ANGLE to HLSL, then FXC), which inlines every call and unrolls every
 * loop that reads no texture: big code is here once, in loops that read a texture (ANGLE keeps those as loops): the
 * two regions' grounds (one loop), a ground's two patterns (one loop), the routes (a loop over the 3 × 3 tiles). Texture
 * reads stay at most one call deep (deeper ones overflowed Direct3D's translator, see maps/shader.ts). `make gpu-check`
 * reports the build's time.
 */

export const PAINT_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

/** Shared GLSL: noise, the grid, signed distances. */
export const COMMON = `
const float SQRT3 = 1.7320508;
uniform float uGridType;  // 1 square, 2 hex
uniform float uSize;      // tile size, map px
uniform vec2 uOrigin;
uniform float uTime;      // seconds (0: still)

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + vec2(19.19, 7.31))); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; }
  return v;
}
float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a; vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h);
}
// The distance to a quadratic Bezier curve from A to C pulled toward B, and where along it the nearest point is (0..1)
// (Inigo Quilez's closed form; a straight one is a segment)
vec2 sdBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A; vec2 b = A - 2.0 * B + C; vec2 c = a * 2.0; vec2 d = A - pos;
  if (dot(b, b) < 1.0e-4 * max(dot(a, a), 1.0e-6)) {
    vec2 ac = C - A;
    float h = clamp(dot(pos - A, ac) / max(dot(ac, ac), 0.0001), 0.0, 1.0);
    return vec2(length(pos - A - ac * h), h);
  }
  float kk = 1.0 / dot(b, b);
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float pp = ky - kx * kx;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * pp * pp * pp;
  float res; float tt;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) / 2.0;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    tt = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    vec2 qq = d + (c + b * tt) * tt;
    res = dot(qq, qq);
  } else {
    float z = sqrt(-pp);
    float v = acos(clamp(q / (pp * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v); float n = sin(v) * 1.732050808;
    vec2 t2 = clamp(vec2(m + m, -n - m) * z - kx, 0.0, 1.0);
    vec2 q1 = d + (c + b * t2.x) * t2.x; float d1 = dot(q1, q1);
    vec2 q2 = d + (c + b * t2.y) * t2.y; float d2 = dot(q2, q2);
    if (d1 < d2) { res = d1; tt = t2.x; } else { res = d2; tt = t2.y; }
  }
  return vec2(sqrt(res), tt);
}
struct RouteHit { float d; float t; vec2 point; vec2 tangent; };
vec2 routePoint(vec2 a, vec2 b, vec2 c, float t) {
  return mix(mix(a, b, t), mix(b, c, t), t);
}
RouteHit projectRoute(vec2 p, vec2 a, vec2 b, vec2 c) {
#ifdef MAP_ROUTES_SEGMENTED
  float count = float(MAP_ROUTES_SEGMENTS);
  RouteHit hit = RouteHit(1.0e9, 0.0, a, vec2(1.0, 0.0));
  vec2 start = a;
  for (int i = 0; i < MAP_ROUTES_SEGMENTS; i++) {
    vec2 end = routePoint(a, b, c, (float(i) + 1.0) / count);
    vec2 line = end - start;
    float u = clamp(dot(p - start, line) / max(dot(line, line), 0.00001), 0.0, 1.0);
    vec2 closest = start + line * u;
    float d = distance(p, closest);
    if (d < hit.d) hit = RouteHit(d, (float(i) + u) / count, closest, normalize(line));
    start = end;
  }
  return hit;
#else
  vec2 curve = sdBezier(p, a, b, c);
  float t = curve.y;
  return RouteHit(curve.x, t, routePoint(a, b, c, t), normalize(2.0 * mix(b - a, c - b, t) + vec2(0.0001, 0.0)));
#endif
}

vec2 centerOf(vec2 t) {
  if (uGridType < 1.5) return uOrigin + (t + 0.5) * uSize;
  float R = uSize / SQRT3;
  return uOrigin + vec2(uSize * (t.x + 0.5 + 0.5 * mod(t.y, 2.0)), R + t.y * 1.5 * R);
}
vec2 tileOf(vec2 p) {
  if (uGridType < 1.5) return floor((p - uOrigin) / uSize);
  float R = uSize / SQRT3;
  vec2 rel = p - uOrigin - vec2(uSize * 0.5, R);
  float q = (SQRT3 / 3.0 * rel.x - rel.y / 3.0) / R;
  float r = (2.0 / 3.0 * rel.y) / R;
  float x = q; float z = r; float y = -x - z;
  float rx = floor(x + 0.5); float ry = floor(y + 0.5); float rz = floor(z + 0.5);
  float dx = abs(rx - x); float dy = abs(ry - y); float dz = abs(rz - z);
  if (dx > dy && dx > dz) { rx = -ry - rz; } else if (dy <= dz) { rz = -rx - ry; }
  return vec2(rx + (rz - mod(rz, 2.0)) / 2.0, rz);
}
// Ink: dark, a little warm
const vec3 INK = vec3(0.12, 0.10, 0.09);
`

export const PAINT_FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform vec4 uView;       // the part of the map the canvas covers (map px)
uniform vec2 uCount;      // columns, rows
uniform sampler2D uTiles; // per tile: terrain, roads, rivers, river out
uniform sampler2D uKinds; // per tile: road kind, river kind, a random byte, where its river falls (directions)
uniform sampler2D uPalette;
uniform vec3 uBackground;
uniform vec3 uTint;       // the hour's light (1, 1, 1 at noon: painter/daylight.ts)
uniform float uNight;     // 0 by day .. 1 at night: the night's lights
uniform vec2 uWind;       // where the wind blows (map px direction, its length its strength: the weather's)
uniform float uLocal;      // overhead projection on local maps
${COMMON}
${GRID_LIGHT}
const float ROWS = 8.0;   // the palette texture's rows (painter/data.ts)

// The 3 x 3 tiles around the pixel's tile, read once in main
vec2 gT0;
float gTer[9]; float gRnd[9];
#ifdef MAP_TERRAIN_EDGES_ROUNDED
bool gAligned[9];
#endif
float gPx; // one canvas pixel, in map px (anti-aliasing, ink)
float gFore;
float gStars; // stars mirrored on the water here (lit after the night's grading)
vec3 gEmit;   // light of its own (lava): added after the night's grading, never dimmed

vec3 storybookOcean(vec3 col, vec2 pg, vec3 A, vec3 B, float shore, float waves) {
  float t = uTime;
  float s = uSize;
  vec3 foam = mix(B, vec3(1.0), 0.62);
  float open = smoothstep(s * 0.08, s * 0.35, shore);
  // Long crests across the wind, with whitecaps and a second layer of fine ripples.
  vec2 wd = normalize(uWind + vec2(0.0001, 0.0));
  float strength = clamp(length(uWind), 0.15, 1.5);
  vec2 q = vec2(dot(pg, wd), dot(pg, vec2(-wd.y, wd.x))) / (s * 0.24);
  float ph = q.x - t * (0.2 + 0.45 * strength) + fbm(vec2(q.x * 0.25, q.y * 0.45)) * 2.2;
  float w = fract(ph);
  col = mix(col, mix(A, B, 0.85), smoothstep(0.45, 1.0, w) * 0.22 * open);
  float cap = smoothstep(0.55 - 0.25 * waves * strength, 0.8, noise(vec2(q.y * 1.3 + floor(ph) * 7.0, ph * 0.5)));
  col = mix(col, foam, (1.0 - smoothstep(0.0, 0.07, w)) * cap * open * 0.85);
  float fine = abs(noise(pg / (s * 0.09) + wd * t * 0.8) - noise(pg / (s * 0.13) - wd * t * 0.5 + 3.0));
  return mix(col, foam, (1.0 - smoothstep(0.0, 0.04, fine)) * 0.12 * open);
}

// @materials
vec2 gShore;  // from the region here toward the nearest other one (shores: which way the land lies)
float gWeight; // how much of the region being drawn shows here (its light counts as much)
#ifdef MAP_LIGHTING_GRID
vec2 gSlope;

void floorJoints(vec2 surface, vec2 aspect, float gap, float bevel, float cell, float strength) {
  vec2 side = sign(surface - 0.5);
  vec2 edge = min(surface, 1.0 - surface) * aspect;
  float detail = smoothstep(0.55, 1.65, cell * (bevel - gap) / max(gPx, 0.001));
  vec2 slope = vec2(bevelSlope(edge.x, gap, bevel), bevelSlope(edge.y, gap, bevel));
  gSlope += side * slope * strength * detail * gWeight;
}
#endif

vec2 offsetOf(int k) { return vec2(float(k - (k / 3) * 3) - 1.0, float(k / 3) - 1.0); }
float row(float r) { return (r + 0.5) / ROWS; }

// Region borders wobble: two octaves of noise, about a third of a tile (on the ground: foreshortened)
vec2 warp(vec2 p) {
  vec2 g = vec2(p.x, p.y / gFore);
#ifdef MAP_TERRAIN_EDGES_ANGULAR
  vec2 o = angularWarp(g);
#else
  vec2 a = g / (uSize * 0.6);
  vec2 b = g / (uSize * 0.17);
  vec2 o = (vec2(noise(a), noise(a + 7.7)) - 0.5) * uSize * 0.5 + (vec2(noise(b + 3.1), noise(b + 9.3)) - 0.5) * uSize * 0.16;
#endif
  if (uLocal > 0.5) {
    vec2 grain = g / (uSize * 0.057);
    o += (vec2(noise(grain + 19.0), noise(grain - 13.0)) - 0.5) * uSize * 0.085;
  }
  return vec2(o.x, o.y * gFore);
}

// The terrain region at a point: x the nearest centre's terrain, y the nearest other terrain, z the distance to the
// border between them (map px, positive inside x), w the nearest centre's random byte
vec4 regionAt(vec2 q) {
  vec2 w = q + warp(q);
  float dA = 1.0e9; float idA = 0.0; vec2 cA = vec2(0.0); float rA = 0.0;
  for (int k = 0; k < 9; k++) {
    vec2 c = centerOf(gT0 + offsetOf(k));
    float d = distance(w, c);
    if (d < dA) { dA = d; idA = max(gTer[k], 0.0); cA = c; rA = gRnd[k]; }
  }
  float dB = 1.0e9; float idB = idA; vec2 cB = cA;
  for (int k = 0; k < 9; k++) {
    vec2 c = centerOf(gT0 + offsetOf(k));
    float d = distance(w, c);
    float id = max(gTer[k], 0.0);
    if (id != idA && d < dB) { dB = d; idB = id; cB = c; }
  }
  float e = dB > 1.0e8 ? 1.0e6 : (dB * dB - dA * dA) / (2.0 * max(length(cB - cA), 0.001));
  gShore = normalize(cB - cA + vec2(0.0001, 0.0));
  return vec4(idA, idB, e, rA);
}

#ifdef MAP_TERRAIN_EDGES_ROUNDED
// Built surfaces meet their neighbors at the shared grid edge, with a narrow transition on both sides.
vec4 alignedRegionAt(vec2 p) {
  float here = gTer[4];
  float other = here;
  float edge = 1.0e6;
  vec2 center = centerOf(gT0);
  for (int k = 0; k < 9; k++) {
    if (gTer[k] == here || !(gAligned[4] || gAligned[k])) continue;
    vec2 delta = (centerOf(gT0 + offsetOf(k)) - center) / uSize;
    // Exclude cells the tile only touches at a vertex.
    if (dot(delta, delta) > 1.01) continue;
    float d = uSize * 0.5 - dot(p - center, delta);
    if (d < edge) {
      edge = d;
      other = gTer[k];
      gShore = delta;
    }
  }
  if (gAligned[4] || edge < max(uSize * 0.15, gPx * 2.5)) return vec4(here, other, max(0.0, edge), gRnd[4]);
  return vec4(-1.0);
}

// Neighboring cells of the same terrain contribute to one surface. Its border follows the equal-weight curve.
vec4 roundedRegionAt(vec2 q) {
  vec2 w = q + warp(q) * 0.72;
  float weights[9];
  float total = 0.0;
  for (int k = 0; k < 9; k++) {
    vec2 d = (w - centerOf(gT0 + offsetOf(k))) / uSize;
    float support = max(0.0, 1.2 - dot(d, d));
    float weight = gAligned[k] ? 0.0 : support * support;
    weights[k] = weight;
    total += weight;
  }
  float idA = -1.0; float idB = -1.0;
  float scoreA = 0.0; float scoreB = 0.0;
  for (int k = 0; k < 9; k++) {
    float id = gTer[k];
    if (weights[k] <= 0.0 || id == idA || id == idB) continue;
    float score = 0.0;
    for (int j = 0; j < 9; j++) score += id == gTer[j] ? weights[j] : 0.0;
    if (score > scoreA) { idB = idA; scoreB = scoreA; idA = id; scoreA = score; }
    else if (score > scoreB) { idB = id; scoreB = score; }
  }
  if (scoreB <= 0.0) {
    gShore = vec2(1.0, 0.0);
    return vec4(idA, idA, 1.0e6, gRnd[4]);
  }
  vec2 a = vec2(0.0); vec2 b = vec2(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 center = centerOf(gT0 + offsetOf(k)) - w;
    if (gTer[k] == idA) a += center * weights[k];
    if (gTer[k] == idB) b += center * weights[k];
  }
  gShore = normalize(b / scoreB - a / scoreA + vec2(0.0001, 0.0));
  float edge = (scoreA - scoreB) / max(total, 0.001) * uSize * 0.47;
  return vec4(idA, idB, edge, gRnd[4]);
}
#endif

float inkLine(float d, float w) { return 1.0 - smoothstep(w - gPx * 0.6, w + gPx * 0.6, abs(d)); }
float fill(float d) { return 1.0 - smoothstep(-gPx * 0.6, gPx * 0.6, d); }

// -- ground patterns (the style's JSON: kind, colour, scale in tiles, density, size, strength) ------------------------
// 1 strokes, 2 stipple, 3 cracks, 4 flecks, 5 drifts, 6 sparkle, 7 puddles, 8 reeds, 9 fields, 10 tufts, 11 dunes,
// 12 cobbles, 13 tiles, 14 bricks, 15 lava, 16 ice, 17 boards, 18 bedrock strata
vec3 pattern(float kind, vec2 p, vec3 col, vec3 c, vec3 A, vec3 B, vec3 C, float scale, float density, float size, float strength) {
  float s = uSize;
  // what lies on the ground is foreshortened; standing marks (strokes, reeds, tufts) stand upright
  if (!(kind < 1.5 || (kind > 7.5 && kind < 8.5) || (kind > 9.5 && kind < 10.5))) p.y /= gFore;
  float cs = max(scale, 0.02) * s;                 // a cell, map px
  vec2 cell = floor(p / cs); vec2 f = fract(p / cs); vec2 j = hash2(cell + kind * 7.31);
  if (kind < 1.5) {                                 // strokes: short V strokes
    if (j.x < density) {
      vec2 q = (f - 0.3 - j * 0.4) * cs; float h = size * cs;
      float d = min(sdSegment(q, vec2(-0.86, 0.0) * h, vec2(0.0, -1.0) * h), sdSegment(q, vec2(0.0, -1.0) * h, vec2(0.86, 0.0) * h));
      col = mix(col, c, inkLine(d, s * 0.006) * strength);
    }
  } else if (kind < 2.5) {                          // stipple: dots
    if (j.y < density) col = mix(col, c, fill(length(p - (cell + 0.2 + 0.6 * j) * cs) - size * cs) * strength);
  } else if (kind < 4.5 || (kind > 11.5 && kind < 12.5) || (kind > 14.5 && kind < 16.5)) { // cracks, flecks, cobbles, lava, ice
    vec2 g = p / cs + (vec2(noise(p / (cs * 0.7)), noise(p / (cs * 0.7) + 3.3)) - 0.5) * (kind > 11.5 ? 0.15 : 0.4);
#ifdef MAP_LAVA_PLATES
    if (kind > 14.5 && kind < 15.5) g = p / (s * MAP_LAVA_SIZE);
#elif defined(MAP_LAVA_FACETED)
    if (kind > 14.5 && kind < 15.5) g = p / cs;
#endif
    vec2 gi = floor(g); float d1 = 9.0; float d2 = 9.0; vec2 n1 = vec2(0.0); vec2 n2 = vec2(0.0); vec2 v1 = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y)); vec2 q = o + hash2(gi + o) - fract(g);
      float d = dot(q, q);
      if (d < d1) { d2 = d1; n2 = n1; d1 = d; n1 = gi + o; v1 = q; } else if (d < d2) { d2 = d; n2 = gi + o; }
    }
    // (v1: from here to its cell's middle; v1.y < 0: on the cell's near side, the one facing us)
    float nearSide = smoothstep(0.1, 0.45, -v1.y);
    if (kind < 3.5) {
      // plates in slightly different tones, cracks of varying width between them (some edges left out)
      col = mix(col, mix(col, C, 0.5), (hash(n1) - 0.5) * 0.5 * strength);
      col *= 1.0 - 0.1 * nearSide * strength;
      float edge = sqrt(d2) - sqrt(d1);
      float w = size * 0.14 * (0.45 + noise(p / (cs * 0.35)));
      float keep = step(1.0 - density, hash(n1 + n2));
      col = mix(col, c, (1.0 - smoothstep(0.0, w, edge)) * strength * keep);
      col = mix(col, C, (smoothstep(w, w * 1.6, edge) - smoothstep(w * 1.6, w * 2.6, edge)) * 0.35 * keep);
    } else if (kind < 4.5) {
      col = mix(col, c, smoothstep(size * 0.5, 0.0, d1) * strength * step(1.0 - density, hash(n1 + 5.0)));
    } else if (kind > 15.5) {
      // ice: smooth plates in barely different tones, hairline cracks (closed: no gap, no shadow), soft streaks of
      // reflected sky across it
      col = mix(col, mix(col, C, 0.4), hash(n1) * 0.3);
      float edge = sqrt(d2) - sqrt(d1);
      col = mix(col, c, (1.0 - smoothstep(0.0, size * 0.025 + gPx / cs, edge)) * step(1.0 - density, hash(n1 + n2)) * strength * 0.75);
      float sheen = noise(vec2(p.x / (cs * 3.0), p.y / (cs * 0.45)) + 7.0);
      col = mix(col, C, smoothstep(0.55, 0.85, sheen) * 0.45 * strength);
    } else if (kind > 14.5) {
      // lava: dark crust plates, molten cracks between them (glowing, pulsing slowly)
#ifdef MAP_LAVA_PLATES
      float cell = uSize * MAP_LAVA_SIZE;
      vec2 plate = plateSurface(d1, d2, n1, n2, gPx / cell);
      vec2 q = p / (cell * 3.8);
      vec2 drift = vec2(sin(q.y * 2.1 - uTime * MAP_LAVA_SPEED * 2.0), cos(q.x * 2.5 + uTime * MAP_LAVA_SPEED));
      float curl = sin((q.x + drift.x * 0.7) * 5.0 + sin(q.y * 3.2 + drift.y) * 2.9 - uTime * MAP_LAVA_SPEED * 4.0);
      float stream = smoothstep(0.24, 0.74, curl) * (0.55 + 0.45 * smoothstep(0.1, 0.8, noise(q * 0.8)));
      float molten = max((1.0 - plate.x) * 0.54, stream * (0.33 + 0.67 * (1.0 - plate.x))) * strength;
      vec3 hot = mix(c * vec3(0.84, 0.43, 0.16), mix(c, vec3(1.0, 0.83, 0.34), 0.57), stream);
      col = mix(col * plate.y, hot, molten);
      gEmit += hot * molten * gWeight * MAP_LAVA_GLOW;
#else
      col = mix(col, col * 0.8, hash(n1) * 0.35);
      col *= 1.0 - 0.16 * nearSide;
      float edge = sqrt(d2) - sqrt(d1);
      float w = size * 0.22 * (0.5 + noise(p / (cs * 0.4)));
#ifdef MAP_LAVA_FACETED
      // The same fractured crust as the illustrated brush, with straight seams and bevels on the rock faces.
      w = size * 0.18 * mix(0.55, 1.4, hash(n1 + n2 + 6.0));
      float face = angularNoise((p + cs * n1 * 0.14) / (cs * 0.65));
      col *= mix(0.83, 1.17, floor(face * 6.0) / 5.0);
      float bevel = smoothstep(w, w + 0.06, edge) - smoothstep(w + 0.06, w + 0.15, edge);
      col = mix(col, mix(A, B, step(0.0, v1.x)), bevel * MAP_LAVA_DETAIL);
#endif
      float crack = (1.0 - smoothstep(0.0, w, edge)) * step(1.0 - density, hash(n1 + n2));
      float halo = (1.0 - smoothstep(w, w * 3.5, edge)) * 0.35 * step(1.0 - density, hash(n1 + n2));
      float pulse = uTime > 0.0 ? 0.75 + 0.25 * sin(uTime * 1.4 + hash(n1) * 6.0) : 1.0;
      col = mix(col, c, crack * strength);
      col = mix(col, mix(col, c, 0.5), halo * strength);
      float emission = 1.0;
#ifdef MAP_LAVA_FACETED
      emission = MAP_LAVA_GLOW / 0.55;
#endif
      gEmit += c * (crack * 0.9 + halo * 0.4) * strength * pulse * gWeight * emission;
#endif
    } else {
      // cobbles: rounded stones in their own tones (darker toward the rim), the grout between them
#ifdef MAP_LIGHTING_GRID
      float stoneRim = smoothstep(0.05, 0.26, sqrt(d2) - sqrt(d1));
      gSlope -= v1 * (1.42 * strength * gWeight * stoneRim) * smoothstep(2.0, 7.0, cs / gPx);
#endif
      vec3 stone = mix(A, C, hash(n1) * 0.6 * density);
      stone = mix(stone, stone * 0.78, smoothstep(0.15, 0.6, sqrt(d1)) * strength);
      // seen from the front, a little from above: lit on its top (far side), its near side in shade
      stone *= 1.0 + (0.14 * smoothstep(0.05, 0.4, v1.y) - 0.24 * nearSide) * strength;
      col = mix(c, stone, smoothstep(size * 0.1, size * 0.1 + 0.07, sqrt(d2) - sqrt(d1)));
    }
  } else if (kind < 5.5) {                          // drifts: soft patches (snow shadows, dunes)
    float n = fbm(p / cs + 2.0);
    col = mix(col, c, smoothstep(1.0 - density, 1.0 - density + 0.05 + size * 0.7, n) * strength);
  } else if (kind < 6.5) {                          // sparkle: rare bright points (they twinkle when animated)
    if (j.x < density) {
      float tw = uTime > 0.0 ? 0.55 + 0.45 * sin(uTime * 2.6 + j.y * 40.0) : 1.0;
      col = mix(col, c, fill(length(p - (cell + j) * cs) - size * cs) * strength * tw);
    }
  } else if (kind < 7.5) {                          // puddles: water in hollows, inked
    float w = fbm(p / cs + 4.0);
    float t = 1.0 - density;
    col = mix(col, c, smoothstep(t - 0.02, t + 0.02, w) * strength);
    col = mix(col, INK, inkLine(w - t, 0.004) * 0.5 * strength);
  } else if (kind < 8.5) {                          // reeds: little strokes
    if (j.x < density) {
      vec2 q = p - (cell + vec2(0.5, 0.8)) * cs;
      float h = size * cs;
      float d = min(sdSegment(q, vec2(0.0), vec2(-0.2, -1.0) * h), sdSegment(q, vec2(0.0), vec2(0.23, -0.85) * h));
      col = mix(col, c, inkLine(d, s * 0.006) * strength);
    }
  } else if (kind < 9.5) {                          // fields: patches in two tones, furrows, hedges
#ifdef MAP_GROUND_FACETED
    vec2 g = p / (cs * vec2(1.4, 0.86));
    vec2 gi = floor(g); vec2 gf = fract(g);
    float crop = hash(gi);
    float row = fract((crop < 0.85 ? gf.x : gf.y) * 6.0);
    float ridge = smoothstep(0.25, 0.4, row) * (1.0 - smoothstep(0.81, 0.98, row));
    float detail = 1.0 - smoothstep(cs * 0.041, cs * 0.14, gPx);
    col = mix(mix(A, B, 0.6), A * (0.92 + 0.22 * crop), 0.41 + (ridge - 0.41) * detail);
    float edge = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y));
    col = mix(col, C, (1.0 - smoothstep(0.026, 0.066, edge)) * strength);
#elif defined(MAP_GROUND_PAINTED)
    vec2 g = (mat2(0.96, 0.28, -0.28, 0.96) * p) / (cs * vec2(1.35, 0.92));
    g += vec2(noise(g * 0.55), noise(g * 0.77 + 7.0)) * 0.24;
    vec2 gi = floor(g), gf = fract(g);
    float crop = hash(gi);
    float lane = fract((crop > 0.19 ? gf.y : gf.x) * 7.0 + noise(p / (s * 0.22)) * 0.12);
    float heads = smoothstep(0.32, 0.59, lane) * (1.0 - smoothstep(0.69, 0.98, lane));
    float detail = 1.0 - smoothstep(cs * 0.038, cs * 0.14, gPx);
    col = mix(mix(A, B, 0.39), A * (1.0 + 0.20 * gGroundDetail.r + crop * 0.09), 0.44 + heads * detail * 0.52);
    float edge = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y));
    float growth = 0.72 + 0.28 * gGroundDetail.r;
    col = mix(col, C * growth, (1.0 - smoothstep(0.014, 0.044, edge)) * strength);
#else
    vec2 g = p / cs + vec2(fbm(p / s) * 0.6);
    vec2 gi = floor(g); vec2 gf = fract(g);
    float h = hash(gi);
    col = mix(A, mix(A, B, 0.45), step(0.5, h));
    float stripes = abs(fract((h > 0.5 ? gf.x : gf.y) * 7.0) - 0.5);
    col = mix(col, c, (1.0 - smoothstep(0.08, 0.16, stripes)) * 0.35 * strength);
    float edge = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y));
    col = mix(col, C, (1.0 - smoothstep(0.03, 0.06, edge)) * strength);
#endif
  } else if (kind > 10.5 && kind < 11.5) {          // dunes: long wavy ridges, a shaded slope after each crest
    vec2 q = p / cs;
    float w = q.y + sin(q.x * 0.8 + fbm(q * 0.3) * 4.0) * 0.55 + fbm(q * 0.45) * 1.4;
    float ph = fract(w);
    col = mix(col, c, smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.06, 0.5, ph)) * strength * density);
    col = mix(col, C, smoothstep(0.6, 0.8, ph) * (1.0 - smoothstep(0.85, 1.0, ph)) * 0.4 * strength);
    col = mix(col, mix(c, INK, 0.35), inkLine(min(ph, 1.0 - ph) * cs, s * 0.003) * size * 0.8);
  } else if (kind > 12.5 && kind < 13.5) {          // tiles: squares in their own tones, grout lines, a checker
#ifdef MAP_GROUND_PAINTED
    if (uLocal > 0.5) {
      vec2 q = p / cs;
      q += (vec2(noise(q * 2.1), noise(q * 2.3 + 8.0)) - 0.5) * 0.12;
      vec2 stone = fract(q);
      float tone = hash(floor(q));
      float seam = min(min(stone.x, 1.0 - stone.x), min(stone.y, 1.0 - stone.y));
#ifdef MAP_LIGHTING_GRID
      floorJoints(stone, vec2(1.0), 0.02 + size * 0.02, 0.25, cs, 1.12 * strength);
#endif
      float grout = 1.0 - smoothstep(0.012 + size * 0.019, 0.035 + gPx / cs, seam);
      vec3 slab = groundGrain(mix(col, C, tone * 0.24), B, C, gGroundDetail.b);
      float rim = min(stone.x, stone.y);
      slab = mix(slab, C, (1.0 - smoothstep(0.02, 0.13, rim)) * (1.0 - grout) * 0.28);
      return mix(slab, mix(c, INK, 0.33), grout * strength);
    }
#endif
    vec2 g = p / cs; vec2 gi = floor(g); vec2 gf = fract(g);
    col = mix(A, C, hash(gi) * 0.35);
    col = mix(col, mix(col, B, 0.45), mod(gi.x + gi.y, 2.0) * density);
    // each tile's near edge (its thickness) in shade, its far edge catching the light
    col = mix(col, col * 0.72, smoothstep(0.8, 0.96, gf.y) * strength);
    col = mix(col, mix(col, vec3(1.0), 0.22), (1.0 - smoothstep(0.03, 0.12, gf.y)) * strength);
    float edge = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y));
    col = mix(col, c, (1.0 - smoothstep(size * 0.05, size * 0.05 + 0.03, edge)) * strength);
  } else if (kind > 13.5 && kind < 14.5) {          // bricks: rows half a brick apart, mortar between
    float row = floor(p.y / (cs * 0.5));
    vec2 g = vec2(p.x / cs + 0.5 * mod(row, 2.0), p.y / (cs * 0.5));
    vec2 gi = floor(g); vec2 gf = fract(g);
#ifdef MAP_LIGHTING_GRID
    floorJoints(gf, vec2(1.0, 0.5), size * 0.05, 0.20, cs, 1.12 * strength);
#endif
    col = mix(A, mix(A, C, 0.5), hash(gi) * density);
    col = mix(col, col * 0.74, smoothstep(0.72, 0.92, gf.y) * strength);                   // each brick's near face
    col = mix(col, mix(col, vec3(1.0), 0.18), (1.0 - smoothstep(0.08, 0.22, gf.y)) * strength);
    float mortar = max(1.0 - smoothstep(size * 0.05, size * 0.05 + 0.03, min(gf.x, 1.0 - gf.x)),
                       1.0 - smoothstep(size * 0.1, size * 0.1 + 0.06, min(gf.y, 1.0 - gf.y)));
    col = mix(col, c, mortar * strength);
  } else if (kind > 16.5 && kind < 17.5) {          // wide boards: staggered end joints and longitudinal grain
    float row = floor(p.y / cs);
    vec2 q = vec2(p.x / (cs * 4.7) + fract(row * 0.382), p.y / cs);
    vec2 f = fract(q);
    float wood = hash(floor(q));
#ifdef MAP_LIGHTING_GRID
    floorJoints(f, vec2(4.7, 1.0), size * 0.055, 0.28, cs, 1.37 * strength);
    // Broad plank crowns and stepped end joints carry the light response. Grain is painted color.
    gSlope.y += sin((f.y - 0.5) * 3.14159) * (0.1 + 0.22 * wood) * strength * gWeight;
#endif
    col = mix(mix(A, C, wood * 0.43), B, (1.0 - wood) * 0.15);
    float seam = min(min(f.y, 1.0 - f.y), min(f.x, 1.0 - f.x) * 4.7);
    col = mix(col, c, (1.0 - smoothstep(size * 0.055, size * 0.055 + 0.036, seam)) * strength);
    float grain = abs(fract(f.y * 4.0 + sin(f.x * 4.0 + wood) * 0.16 + wood) - 0.5);
    col = mix(col, c, (1.0 - smoothstep(0.012, 0.059, grain)) * density * strength * 0.24);
  } else if (kind > 17.5) {                          // exposed rock: oblique, staggered plates with curved fissures
    vec2 q = (p / cs) * vec2(0.82, 1.4);
    q = vec2(q.x + q.y * 0.52, q.y - q.x * 0.32);
    q += (vec2(noise(q * 1.4), noise(q + 17.0)) - 0.5) * 0.56;
    q.x += hash(vec2(floor(q.y), 28.0)) * 1.6;
    vec2 plate = fract(q);
#ifdef MAP_LIGHTING_GRID
    floorJoints(plate, vec2(1.0), 0.03, 0.23, cs, 1.12 * strength);
#endif
    float slab = hash(floor(q));
    float seam = min(min(plate.x, 1.0 - plate.x), min(plate.y, 1.0 - plate.y));
    float joint = 1.0 - smoothstep(0.016 + 0.019 * slab, 0.045 + gPx / cs, seam);
    float bevel = (1.0 - smoothstep(0.055, 0.16, min(plate.y, plate.x))) * (1.0 - joint);
    float scratch = abs(plate.x - 0.41 + sin(plate.y * 5.0 + slab * 4.0) * 0.12);
    float cracks = (1.0 - smoothstep(0.009, 0.022 + gPx / cs, scratch)) * smoothstep(0.47, 0.84, slab) * smoothstep(0.25, 0.86, plate.y);
    vec3 rock = mix(A, B, slab * 0.52) * (0.96 + noise(p / (cs * 0.14)) * 0.11);
    rock = mix(rock, C, bevel * (0.18 + slab * 0.22));
#ifdef MAP_GROUND_PAINTED
    if (uLocal > 0.5) rock = groundGrain(rock, B, C, gGroundDetail.b);
#endif
    col = mix(col, mix(rock, c * 0.67, max(joint * 0.76, cracks * 0.62)), strength);
  } else {                                          // tufts: grass tufts (they sway when animated)
    if (j.x < density) {
      vec2 q = p - (cell + vec2(0.2 + 0.6 * j.y, 0.75)) * cs;
      float h = s * size * 0.1 * (0.8 + 0.4 * j.x);
      float sway = uTime > 0.0 ? sin(uTime * 1.6 + p.x * 0.05) * 0.25 : 0.0;
      float d = min(sdSegment(q, vec2(0.0), vec2(-0.45 + sway, -1.0) * h), min(sdSegment(q, vec2(0.0), vec2(sway, -1.25) * h), sdSegment(q, vec2(0.0), vec2(0.45 + sway, -1.0) * h)));
      col = mix(col, c, inkLine(d, s * 0.006) * strength);
    }
  }
  return col;
}

// A ground: its colour in patches (the first and third colours), then its two patterns (read from the palette here:
// one loop, so pattern() is in the code once)
vec3 ground(float id, vec2 p, vec3 A, vec3 B, vec3 C, float patches, float surface, float rnd) {
  vec2 onGround = vec2(p.x, p.y / gFore);
#ifdef MAP_FLOORING_PAINTED
  if (uHasFloorFinishes > 0.5) {
    vec2 finish = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(7.0))).ba;
    float index = floor(finish.x * 255.0 + 0.5);
    if (index > 0.5) {
      vec2 slope;
      vec3 color = paintedFloor(onGround, index, max(0.5, finish.y * 16.0), A, B, C, slope);
#ifdef MAP_LIGHTING_GRID
      gSlope += slope * gWeight;
#endif
      return color;
    }
  }
#endif
#ifdef MAP_GROUND_FACETED
  float facet = facetLight(onGround / (uSize * MAP_GROUND_SIZE), 0.0);
  float detail = 1.0 - smoothstep(uSize * 0.055, uSize * 0.20, gPx);
  vec3 col = mix(A, C, max(0.0, facet) * patches * detail) * (1.0 + facet * MAP_GROUND_CONTRAST * detail);
#elif defined(MAP_GROUND_PAINTED)
  vec3 col = paintedGround(onGround, A, B, C, patches, surface);
#elif defined(MAP_GROUND_RELIEF)
  vec2 q = onGround / (uSize * MAP_GROUND_SCALE);
  float terrain = fbm(q + vec2(13.0, 23.0));
  float ridge = 1.0 - abs(noise(q * 2.7 + terrain * 2.0) * 2.0 - 1.0);
  float slope = terrain - fbm(q + vec2(13.075, 23.115));
  float texture = noise(q * 16.0 + 19.0) - 0.5;
  float detail = 1.0 - smoothstep(uSize * 0.017, uSize * 0.1, gPx);
  vec3 col = mix(A, C, smoothstep(0.39, 0.78, terrain + ridge * 0.11) * max(0.16, patches))
             * (0.93 + (slope * 8.0 + ridge * 0.28 + texture * 0.3 * detail) * MAP_GROUND_CONTRAST);
#else
  float n = fbm(onGround / (uSize * 0.9) + rnd * 3.0 * (1.0 - uLocal));
  vec3 col = mix(A, C, smoothstep(0.55, 0.85, n) * patches);
  float wash = (noise(onGround / (uSize * 0.25)) - 0.5) * 0.12 + (n - 0.44) * 0.36;
  col *= 1.0 + wash * uLocal;
#endif
  for (int i = 0; i < 2; i++) {
    float r0 = 4.0 + float(i) * 2.0;
    vec4 pa = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(r0)));
    vec4 pb = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(r0 + 1.0)));
    float kind = floor(pa.r * 255.0 + 0.5);
    if (kind < 0.5) continue;
    float role = floor(pa.g * 255.0 + 0.5);
    vec3 c = role < 0.5 ? A : role < 1.5 ? B : C;
    col = pattern(kind, p, col, c, A, B, C, pa.b, pa.a, pb.r, pb.g);
  }
  return col;
}

// -- liquids ---------------------------------------------------------------------------------------------------------
// A is the liquid, B its deep colour (lava uses it for highlights), and C is the shoreline or crust.
// Depth is in tiles. Liquid kind: 0 ocean, 1 lake, 2 lava.
vec3 water(vec2 p, vec3 A, vec3 B, vec3 C, float shore, float depth, float waves, float style) {
  float s = uSize;
  vec2 pg = vec2(p.x, p.y / gFore);
  float t = uTime;
  bool lava = style > 1.5;
  vec3 foam = mix(B, vec3(1.0), 0.62);
  float deep = smoothstep(s * 0.05, s * max(depth, 0.1), shore);
  vec3 col = lava ? mix(A, A * 0.7, deep * 0.55) : mix(A, B, deep * 0.7);
  if (lava) {
#ifdef MAP_LAVA_PLATES
    float cell = s * MAP_LAVA_SIZE;
    vec2 plate = lavaPlates(pg / cell + t * MAP_LAVA_SPEED * vec2(-1.0, 0.37), gPx / cell);
    vec3 molten = mix(col, B, 0.34 + plate.y * 0.26);
    gEmit += molten * (1.0 - plate.x) * MAP_LAVA_GLOW * gWeight;
    return mix(molten, C * plate.y, plate.x);
#else
    // lava (plan 53; A molten, B its highlights, C its crust and shoreline): thin bright wavy lines (where a noise warped
    // by another crosses a level, slowly drifting and changing), crust drifting over it in solid patches with sharp
    // edges; only the molten part lights itself
    vec2 q = pg / (s * 0.22);
    vec2 warpq = vec2(noise(q * 0.7 + vec2(t * 0.11, 0.0)), noise(q * 0.7 + vec2(3.7, -t * 0.09))) - 0.5;
    float n1 = noise(q + warpq * 1.6 + vec2(t * 0.05, t * 0.03));
    float n2 = noise(q * 1.9 - warpq * 1.2 + vec2(-t * 0.04, 5.1));
#ifdef MAP_LAVA_FACETED
    // Keep the field of drifting crust and hot veins. Triangular interpolation gives their contours planar turns.
    n1 = mix(n1, angularNoise(q * 1.15 + warpq * 1.2 + vec2(t * 0.06, t * 0.035)), MAP_LAVA_DETAIL);
    n2 = mix(n2, angularNoise(q * 2.1 - warpq + vec2(-t * 0.12, 5.1)), MAP_LAVA_DETAIL);
#endif
    float lines = (1.0 - smoothstep(0.0, 0.045 + gPx / (s * 0.22) * 0.5, abs(n1 - 0.5))) * 0.6
                + (1.0 - smoothstep(0.0, 0.035 + gPx / (s * 0.12) * 0.5, abs(n2 - 0.52))) * 0.35;
    col = mix(col, B, lines * 0.8);
    float crust = smoothstep(0.62, 0.62 + 0.01 + gPx / (s * 0.22), n1) * 0.94;
    float brightness = 0.55;
#ifdef MAP_LAVA_FACETED
    n2 = mix(n2, floor(n2 * 6.0) / 5.0, MAP_LAVA_DETAIL);
    brightness = MAP_LAVA_GLOW;
#endif
    col = mix(col, C * (0.9 + 0.25 * n2), crust);
    gEmit += col * (1.0 - crust) * brightness * gWeight;
    return col;
#endif
  }
#ifdef MAP_WATER_FACETED
  float scale = MAP_WATER_SIZE * mix(1.0, 0.71, step(0.5, style));
  float facet = facetLight(pg / (s * scale), t * MAP_WATER_SPEED * mix(1.0, 0.60, step(0.5, style)));
  float detail = 1.0 - smoothstep(s * 0.035, s * 0.14, gPx);
  vec3 shallows = mix(A, foam, 0.20);
  col = mix(shallows, B, deep * 0.81);
  col = mix(col, foam, max(facet, 0.0) * 0.45 * detail);
  col *= 1.0 + min(facet, 0.0) * 0.43 * detail;
  vec2 wind = normalize(uWind + vec2(0.0001, 0.0));
  float swell = sin(dot(pg / s, wind) * 4.0 + sin(pg.y / s * 2.1) - t * MAP_WATER_SPEED * 2.4);
  float glint = smoothstep(0.29, 0.62, facet + swell * 0.19) * (0.56 + 0.44 * swell);
  col = mix(col, foam, glint * MAP_WATER_SWELL * detail * mix(0.72, 0.42, step(0.5, style)));
  float shoreFoam = 1.0 - smoothstep(s * 0.009, s * 0.048 + gPx, abs(shore - s * 0.064));
  col = mix(col, foam, shoreFoam * smoothstep(-0.035, 0.14, facet) * (0.37 + waves * MAP_WATER_FOAM) * detail);
#elif defined(MAP_WATER_COASTAL) || defined(MAP_WATER_STORYBOOK_COAST)
  col = coastalWater(pg, A, B, shore, depth, waves, style > 0.5);
#elif defined(MAP_WATER_DEEP)
  vec2 wind = normalize(uWind + vec2(0.001, 0.0));
  vec2 q = pg / s;
  float current = fbm(q * 2.7 + vec2(t * 0.027, t * -0.018));
  float across = dot(q, vec2(-wind.y, wind.x));
  float phase = dot(q, wind) * mix(5.4, 9.0, step(0.5, style)) - t * MAP_WATER_SPEED + current * 2.4;
  float crest = 1.0 - smoothstep(0.035 + gPx / s, 0.14 + gPx / s, abs(fract(phase) - 0.68));
  float wake = noise(vec2(across * 10.2 + t * 0.13, floor(phase) + current));
  float shallow = 1.0 - smoothstep(s * 0.03, s * 0.48, shore);
  col = mix(A, B * 0.81, deep * 0.89) * (0.82 + 0.32 * current);
  col = mix(col, mix(A, foam, 0.32), shallow * (0.37 + current * 0.5));
  col = mix(col, foam, crest * smoothstep(0.38, 0.75, wake) * (0.16 + 0.3 * waves + shallow * 0.18));
  float surf = 1.0 - smoothstep(s * 0.016, s * 0.092 + gPx, abs(shore - s * (0.034 + current * 0.09)));
  col = mix(col, foam, surf * smoothstep(0.22, 0.68, noise(q * 22.0 - t * 0.13)) * MAP_WATER_FOAM);
#else
  // ripples along the shore
  float r = abs(fract((shore - t * s * 0.02) / (s * 0.09)) - 0.5);
  col = mix(col, mix(B, INK, 0.3), (1.0 - smoothstep(0.03, 0.08, r)) * (1.0 - smoothstep(s * 0.12, s * 0.3, shore)) * 0.6);
  float open = smoothstep(s * 0.08, s * 0.35, shore);
  if (style < 0.5) {
    col = storybookOcean(col, pg, A, B, shore, waves);
  } else {
    // a lake (plan 54): choppy water, built like the ocean (light catching the crests, their backs darker, fine ripples)
    // but short chop instead of long waves: three short wave trains crossing, each bent by noise, moving its own way
    vec2 q = pg / (s * 0.11);
    float cw = max(0.16, gPx / (s * 0.11) * 1.5);     // a crest's width (never thinner than a pixel or so)
    float back = 0.0; float face = 0.0; float crest = 0.0;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float a = k * 2.094 + 0.35;
      vec2 dir = vec2(cos(a), sin(a));
      float ph = dot(q, dir) * (0.85 + 0.2 * k) - t * (0.63 + 0.175 * k) + noise(q * 0.3 + k * 7.0) * 2.2;
      float w = fract(ph);
      float cap = smoothstep(0.5, 0.72, noise(vec2(dot(q, vec2(-dir.y, dir.x)) * 1.1 + floor(ph) * 5.3, ph * 0.5 + k * 3.1)));
      back += smoothstep(0.45, 1.0, w) * (0.5 + 0.5 * cap);
      face = max(face, (1.0 - smoothstep(cw, 0.4, w)) * cap);
      crest = max(crest, (1.0 - smoothstep(0.0, cw, w)) * cap);
    }
    col = mix(col, mix(A, B, 0.95), back / 3.0 * 0.75 * open);      // the chop's backs, darker
    col = mix(col, mix(A, foam, 0.45), face * 0.35 * open);          // their faces, catching the light
    col = mix(col, foam, crest * 0.2125 * open);                     // their crests, light
    float fine = abs(noise(pg / (s * 0.05) + vec2(t * 0.42, -t * 0.28)) - noise(pg / (s * 0.07) - vec2(t * 0.315, t * 0.21) + 3.0));
    col = mix(col, foam, (1.0 - smoothstep(0.0, 0.05, fine)) * 0.045 * open);
  }
#endif
  // at night the stars shine on it
  if (uNight > 0.01) {
    vec2 sc = floor(p / (s * 0.085)); vec2 sj = hash2(sc + 31.0);
    if (sj.x > 0.88) {
      float tw = uTime > 0.0 ? 0.55 + 0.45 * sin(uTime * 2.4 + sj.y * 40.0) : 0.8;
      gStars = max(gStars, (1.0 - smoothstep(0.0, s * 0.006 + gPx * 0.8, length(p - (sc + sj) * s * 0.085))) * tw);
    }
  }
  return col;
}

// The direction index from a tile to its neighbour at offset o (-1: not one; painter/data.ts directions)
float dirOf(vec2 o, float rowParity) {
  if (uGridType < 1.5) {
    if (o.y < -0.5) return o.x < -0.5 ? 5.0 : o.x > 0.5 ? 7.0 : 6.0;
    if (o.y > 0.5) return o.x < -0.5 ? 3.0 : o.x > 0.5 ? 1.0 : 2.0;
    return o.x > 0.5 ? 0.0 : o.x < -0.5 ? 4.0 : -1.0;
  }
  float s = rowParity;
  if (abs(o.y) < 0.5) return o.x > 0.5 ? 0.0 : o.x < -0.5 ? 3.0 : -1.0;
  if (o.y > 0.5) return abs(o.x - s) < 0.5 ? 1.0 : abs(o.x - (s - 1.0)) < 0.5 ? 2.0 : -1.0;
  return abs(o.x - (s - 1.0)) < 0.5 ? 4.0 : abs(o.x - s) < 0.5 ? 5.0 : -1.0;
}
bool hasBit(float mask, float bit) { return bit >= 0.0 && mod(floor(mask / pow(2.0, bit)), 2.0) > 0.5; }
// The offset from a tile to its neighbour in direction dir (painter/data.ts directions; none: x > 50)
vec2 dirOffset(int dir, float par) {
  if (uGridType < 1.5) {
    return dir == 0 ? vec2(1.0, 0.0) : dir == 1 ? vec2(1.0, 1.0) : dir == 2 ? vec2(0.0, 1.0) : dir == 3 ? vec2(-1.0, 1.0)
      : dir == 4 ? vec2(-1.0, 0.0) : dir == 5 ? vec2(-1.0, -1.0) : dir == 6 ? vec2(0.0, -1.0) : vec2(1.0, -1.0);
  }
  if (dir > 5) return vec2(99.0);
  return dir == 0 ? vec2(1.0, 0.0) : dir == 1 ? vec2(par, 1.0) : dir == 2 ? vec2(par - 1.0, 1.0) : dir == 3 ? vec2(-1.0, 0.0)
    : dir == 4 ? vec2(par - 1.0, -1.0) : vec2(par, -1.0);
}

${FANTASY_ROUTES}

void main() {
  float q = uRes.x / uView.z;                      // canvas pixels per map px
  vec2 p = uView.xy + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / q;
  gPx = 1.0 / q;
  gFore = mix(0.62, 1.0, uLocal);
  gStars = 0.0;
  gEmit = vec3(0.0);
  gWeight = 1.0;
#ifdef MAP_LIGHTING_GRID
  gSlope = vec2(0.0);
#endif
  gT0 = tileOf(p);
  for (int k = 0; k < 9; k++) {
    vec2 t = gT0 + offsetOf(k);
    // Past the map's edge the edge tiles' terrain goes on (no shore along the border)
    vec2 tc = clamp(t, vec2(0.0), uCount - 1.0);
    gTer[k] = floor(texture2D(uTiles, (tc + 0.5) / uCount).r * 255.0 + 0.5);
    float variation = texture2D(uKinds, (tc + 0.5) / uCount).b;
#ifdef MAP_TERRAIN_EDGES_ROUNDED
    float tileBits = floor(variation * 255.0 + 0.5);
    gAligned[k] = tileBits >= 128.0;
    variation = mod(tileBits, 128.0) / 127.0;
#endif
    gRnd[k] = variation;
  }

  // Terrain: this region and the nearest other one
#ifdef MAP_TERRAIN_EDGES_ROUNDED
  gShore = vec2(1.0, 0.0);
  vec4 reg = alignedRegionAt(p);
  bool gridEdges = reg.x >= 0.0;
  if (!gridEdges) reg = roundedRegionAt(p);
#else
  vec4 reg = regionAt(p);
#endif
  float idA = reg.x; float idB = reg.y; float e = reg.z;
  vec4 hA = idA < 0.5 ? vec4(0.0) : texture2D(uPalette, vec2((idA + 0.5) / 256.0, row(0.0))) * 255.0;
  vec4 hB = idB < 0.5 ? vec4(0.0) : texture2D(uPalette, vec2((idB + 0.5) / 256.0, row(0.0))) * 255.0;
#ifndef MAP_TERRAIN_EDGES_ROUNDED
  // Room floors and engineered surfaces can meet exactly on the grid.
  float exact = gTer[4];
  vec4 hT = exact == idA ? hA : exact == idB ? hB : texture2D(uPalette, vec2((exact + 0.5) / 256.0, row(0.0))) * 255.0;
  bool gridEdges = (hA.r > 0.5 && hA.a < 0.5) || (hB.r > 0.5 && hB.a < 0.5) || (hT.r > 0.5 && hT.a < 0.5);
  if (gridEdges) {
    idA = exact; idB = exact; hA = hT; hB = hT; e = uSize;
    reg.w = gRnd[4];
  }
#endif
  float kA = floor(hA.r + 0.5); float kB = floor(hB.r + 0.5);   // 1 ground, 2 water
  bool waterA = kA > 1.5 && kA < 2.5; bool waterB = kB > 1.5 && kB < 2.5;
#ifdef MAP_GROUND_PAINTED
  gGroundDetail = (kA == 1.0 || kB == 1.0) ? sampleGroundDetail(vec2(p.x, p.y / gFore)) : vec3(0.5);
#endif
#ifdef MAP_TERRAIN_EDGES_ANGULAR
  float band = max(uSize * MAP_TERRAIN_EDGES_BLEND, gPx * 1.05);
#else
  float band = uSize * 0.14;
#endif
  float f = smoothstep(-band, band, e);              // 1: fully this region
  // two different liquids (a lake and the sea, lava and water): a smooth gradient through swirling noise (noise warped
  // by noise, drifting), like blood spreading in water
  bool liquids = waterA && waterB && idA != idB;
  if (uLocal > 0.5 && !liquids) {
    band = max(uSize * 0.055, gPx * 1.2);
#ifdef MAP_TERRAIN_EDGES_ROUNDED
    if (gridEdges) band = max(uSize * 0.046, gPx * 1.4);
#endif
    f = smoothstep(-band, band, e);
  }
#ifndef MAP_TERRAIN_EDGES_ANGULAR
  if (liquids) {
    vec2 sq = vec2(p.x, p.y / gFore) / (uSize * 0.4);
    float sw = fbm(sq + vec2(fbm(sq * 1.7 + uTime * 0.03), fbm(sq * 1.7 + 5.2 - uTime * 0.03)) * 1.6);
    // (the swirl moves the border one way seen from either side: the two sides of it agree)
    f = smoothstep(-band * 1.8, band * 1.8, e + (sw - 0.5) * uSize * 0.7 * (idA < idB ? 1.0 : -1.0));
  }
#endif
  // Each region's ground (this one; the other where they blend). One loop: ground() and water() are in the code once.
  vec3 colA = uBackground; vec3 colB = uBackground;
  vec3 shoreline = INK;                              // the water's third colour
  float shoreLiquid = 0.0;
  for (int i = 0; i < 2; i++) {
    bool second = i == 1;
    float k = second ? kB : kA;
    if (k < 0.5 || k > 2.5 || (second && f >= 0.999)) continue;
    float id = second ? idB : idA;
    vec3 C1 = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(1.0))).rgb;
    vec3 C2 = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(2.0))).rgb;
    vec3 C3 = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(3.0))).rgb;
    vec4 art = texture2D(uPalette, vec2((id + 0.5) / 256.0, row(4.0)));
    vec3 c;
    gWeight = second ? 1.0 - f : f;
    // (its distance to the shore: none where it meets another liquid)
    float shoreAt = second ? (waterA ? 1.0e5 : -e) : (waterB ? 1.0e5 : e);
    if (k > 1.5) {
      shoreLiquid = floor(art.b * 255.0 + 0.5);
      c = water(p, C1, C2, C3, shoreAt, art.r, art.g, shoreLiquid);
      shoreline = C3;
    }
    else {
      vec4 head = second ? hB : hA;
      c = ground(id, p, C1, C2, C3, head.g / 255.0, floor(head.b + 0.5), reg.w);
    }
    if (second) colB = c; else colA = c;
  }
  // a stippled, wobbly fade (any pair the same way)
#if defined(MAP_GROUND_FACETED) || defined(MAP_GROUND_PAINTED)
  float dither = 0.0;
#else
  float dither = (hash(floor(p / max(gPx * 2.0, uSize * 0.012))) - 0.5) * 0.6;
#endif
  if (!liquids) f = smoothstep(0.35, 0.65, f + dither * (1.0 - abs(f - 0.5) * 2.0));
  if (waterA != waterB) {
#ifdef MAP_TERRAIN_EDGES_ROUNDED
    f = smoothstep(-gPx * 0.85, gPx * 0.85, e);
#else
    f = step(0.0, e);
#endif
  }
  vec3 col = mix(colB, colA, f);
  if (uLocal > 0.5) {
    float px = gPx / uSize;
    float dist = e / uSize;
#ifdef MAP_TERRAIN_EDGES_ROUNDED
    if (gridEdges && idA != idB && dist < 0.15) {
      bool raised = hA.r > 0.5 && hA.a < 0.5;
      float fade = 1.0 - smoothstep(0.018, 0.105, dist);
      float contrast = smoothstep(0.04, 0.36, length(colA - colB));
      float join = inkLine(e, uSize * 0.012);
      col = mix(col * (1.0 - fade * (raised ? 0.08 : 0.17)), mix(colA, colB, 0.5) * 0.57,
                join * (0.38 + 0.20 * contrast));
      float bevel = smoothstep(0.012, 0.038, dist) * (1.0 - smoothstep(0.045, 0.105, dist));
      if (raised) col = mix(col, colA * 1.14, bevel * 0.30);
    } else
#endif
    if (!gridEdges && idA != idB && !liquids && dist < 0.22) {
      vec2 q = p / uSize;
      float grit = noise(q * 27.0 + 18.0);
      float irregular = noise(q * 9.1);
      if (waterA != waterB) {
        float inner = (0.036 + irregular * 0.068) * (waterA ? 1.0 : 0.57);
        float bank = 1.0 - smoothstep(inner * 0.4, inner + px, dist);
        vec3 color = mix(col, shoreline, waterA ? 0.55 : 0.25);
        col = mix(col, color * (0.76 + grit * 0.33), bank);
        // Gravel interrupts the wash at the waterline.
        vec2 cell = q * 13.0;
        vec2 hill = hash2(floor(cell));
        vec2 chip = (fract(cell) - mix(vec2(0.24), vec2(0.76), hill)) * vec2(1.0, 1.32);
        float pebble = length(chip);
        float radius = 0.13 + hill.y * 0.14;
        float stone = (1.0 - smoothstep(radius - 0.03, radius + px * 8.0, pebble)) * step(0.36, hill.x);
        float shoal = (1.0 - smoothstep(0.028, 0.145, dist)) * (waterA ? 0.75 : 0.88) * (1.0 - step(1.5, shoreLiquid));
        vec3 chips = mix(shoreline * 0.52, mix(shoreline, col, 0.25), 1.0 - smoothstep(radius * 0.67, radius, pebble));
        col = mix(col, chips, stone * shoal);
        col = mix(col, mix(shoreline, INK, 0.46), inkLine(e, uSize * (0.005 + grit * 0.006)) * 0.68);
      } else {
        bool turfA = abs(hA.a - 1.0) < 0.5;
        bool turfB = abs(hB.a - 1.0) < 0.5;
        float contrast = smoothstep(0.07, 0.34, length(colA - colB));
#ifdef MAP_TERRAIN_EDGES_ROUNDED
        float margin = (1.0 - smoothstep(0.012, 0.095 + irregular * 0.035, dist)) * (0.11 + 0.12 * contrast);
        float contour = inkLine(e, uSize * (0.008 + grit * 0.009));
        col = mix(col * (1.0 - margin), mix(colA, colB, 0.5) * 0.47,
                  contour * (0.26 + contrast * 0.35 + (turfA != turfB ? 0.08 : 0.0)));
#else
        float lip = (1.0 - smoothstep(0.02, 0.072 + irregular * 0.035, dist)) * 0.30;
        float exposed = (1.0 - smoothstep(0.012, 0.06 + grit * 0.045, dist)) * (turfA != turfB ? 0.76 : 0.44);
        col *= 1.0 - lip * (turfA ? 0.7 : 0.32) * grit;
        col = mix(col, mix(col, INK, 0.54), inkLine(e, uSize * (0.003 + grit * 0.009)) * exposed * contrast);
#endif
      }
    }
  } else {
#if defined(MAP_WATER_COASTAL) || defined(MAP_WATER_STORYBOOK_COAST)
#ifdef MAP_WATER_STORYBOOK_COAST
  bool coastalShore = shoreLiquid < 1.5;
#else
  bool coastalShore = true;
#endif
  if (waterA != waterB && coastalShore) {
    float facing = clamp(-gShore.y, 0.0, 1.0);
    if (waterA && facing > 0.10) {
      float bankKind = floor(hB.b + 0.5);
      float bank = 0.035 + noise(p / (uSize * 0.09)) * 0.044;
      if (bankKind > 1.5 && bankKind < 2.5) bank *= 0.45; // sand slopes softly into the water
      float edge = uSize * bank * facing;
      float bands = 0.65 + 0.35 * noise(vec2(p.x, p.y * 0.32) / (uSize * 0.038));
      col = mix(col, mix(colB, shoreline, 0.35) * bands * 0.72,
                1.0 - smoothstep(edge - gPx * 0.55, edge + gPx * 0.55, e));
    }
    float fade = 1.0 - smoothstep(0.0, uSize * 0.027 + gPx, e);
    col = mix(col, shoreline * 0.81, fade * (waterA ? 0.54 : 0.25));
  }
  if (!coastalShore) {
#endif
  if (waterA && !waterB) {
    // the far shore: where the land lies up the screen from the water, its edge faces us: a strip of its ground in
    // shade just inside the water, a waterline at its foot
    float facing = clamp(-gShore.y, 0.0, 1.0);
    float bw = uSize * 0.05 * facing;
    float bank = (1.0 - smoothstep(bw - gPx * 0.6, bw + gPx * 0.6, e)) * step(0.15, facing);
    col = mix(col, colB * 0.64, bank);
    col = mix(col, mix(shoreline, INK, 0.5), inkLine(e - bw, gPx * 0.5) * step(0.15, facing) * 0.6);
  }
  if (waterA != waterB) col = mix(col, shoreline, inkLine(e, gPx * 0.9 + uSize * 0.008));
#if defined(MAP_WATER_COASTAL) || defined(MAP_WATER_STORYBOOK_COAST)
  }
#endif
  }

  // Routes: rivers, then roads. A tile with two connections of a kind draws one curve between those edges' middles
  // (pulled toward its centre); otherwise arms from its centre to them (junctions, ends). The 3 x 3 tiles around are
  // joined smoothly. Old looks wobble (noise in world space, so they still meet their neighbours), modern ones don't.
  vec2 wob = (vec2(noise(p / (uSize * 0.35)), noise(p / (uSize * 0.35) + 5.0)) - 0.5) * uSize * 0.16
           + (vec2(noise(p / (uSize * 0.11) + 2.0), noise(p / (uSize * 0.11) + 8.0)) - 0.5) * uSize * 0.04;
  float dRiver = 1.0e9; float kRiver = 0.0; float flow = 0.0; float rSide = 0.0; vec2 rTan = vec2(1.0, 0.0);
  float dRoad = 1.0e9; float kRoad = 0.0; float alongRoad = 0.0;
  vec2 roadCentre = p; vec2 roadArc = vec2(0.0); float roadTangentX = 1.0;
  // (their widths on the ground, foreshortened by their direction on the screen: blended between the curves near by;
  // in ROUTE_WIDTH_SCALE tiles, painter/data.ts)
  vec2 rMul = vec2(0.0); vec2 dMul = vec2(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 t = gT0 + offsetOf(k);
    if (t.x < 0.0 || t.y < 0.0 || t.x >= uCount.x || t.y >= uCount.y) continue;   // none past the map's edge
    vec4 a = floor(texture2D(uTiles, (t + 0.5) / uCount) * 255.0 + 0.5);            // terrain, roads, rivers, out
    if (a.g < 0.5 && a.b < 0.5) continue;
    vec4 kk = floor(texture2D(uKinds, (t + 0.5) / uCount) * 255.0 + 0.5);           // road kind, river kind, -, falls
    vec4 artRoad = texture2D(uPalette, vec2((kk.r + 0.5) / 256.0, row(4.0)));     // look, width, wobble
    vec4 artRiver = texture2D(uPalette, vec2((kk.g + 0.5) / 256.0, row(4.0)));
    float wobRoad = artRoad.b; float wobRiver = artRiver.b;
    vec2 c = centerOf(t);
    float par = mod(t.y, 2.0);
    // where its river falls over a boundary it doesn't wobble: the waterfall sits on its centre, joining its two parts
    float calm = 1.0;
    vec2 pr = p + wob * wobRoad;
    float nRoad = 0.0; float nRiver = 0.0;
    vec2 road1 = c; vec2 road2 = c; vec2 river1 = c; vec2 river2 = c; float out1 = 0.0; float out2 = 0.0;
    // widths at the edges it crosses (the two tiles' mean), at the nearest arm's nearest point
    float wRiver1 = artRiver.g; float wRiver2 = artRiver.g; float wRoad1 = artRoad.g; float wRoad2 = artRoad.g;
    float armRiverW = artRiver.g; float armRoadW = artRoad.g;
    float armRoad = 1.0e9; float armRiver = 1.0e9; float armAlong = 0.0; float armFlow = 0.0; float armSide = 0.0;
    vec2 armRiverTan = vec2(1.0, 0.0); vec2 armRoadTan = vec2(1.0, 0.0);
    vec2 armRoadCentre = c; vec2 armRoadArc = vec2(0.0);
    for (int dir = 0; dir < 8; dir++) {
      float bit = pow(2.0, float(dir));
      bool river = mod(floor(a.b / bit), 2.0) > 0.5;
      bool road = mod(floor(a.g / bit), 2.0) > 0.5;
      if (!river && !road) continue;
      vec2 o = dirOffset(dir, par);
      if (o.x > 50.0) continue;
      vec2 mid = (c + centerOf(t + o)) * 0.5;
      vec2 ab = mid - c; vec2 abn = ab / max(length(ab), 0.0001);
      // the neighbour's road and river kinds, its falls (read here: texture reads keep this loop a loop on Direct3D)
      vec4 nk = floor(texture2D(uKinds, (t + o + 0.5) / uCount) * 255.0 + 0.5);
      float nwRiver = texture2D(uPalette, vec2((nk.g + 0.5) / 256.0, row(4.0))).g;   // its widths
      float nwRoad = texture2D(uPalette, vec2((nk.r + 0.5) / 256.0, row(4.0))).g;
      if (river) {
        nRiver += 1.0;
        float outBit = mod(floor(a.a / bit), 2.0);
        float wm = 0.5 * (artRiver.g + (nk.g > 0.5 ? nwRiver : artRiver.g));
        if (nRiver < 1.5) { river1 = mid; out1 = outBit; wRiver1 = wm; } else { river2 = mid; out2 = outBit; wRiver2 = wm; }
        float back = mod(float(dir) + (uGridType < 1.5 ? 4.0 : 3.0), uGridType < 1.5 ? 8.0 : 6.0);
        float ca = hasBit(nk.a, back) ? smoothstep(uSize * 0.05, uSize * 0.42, distance(p, mid)) : 1.0;
        calm = min(calm, ca);
        vec2 pa = p + wob * wobRiver * ca;
        float d = sdSegment(pa, c, mid);
        if (d < armRiver) {
          float sgn = outBit > 0.5 ? 1.0 : -1.0;
          armFlow = sgn * dot(pa - c, abn);
          armRiverTan = abn * sgn;
          armSide = (abn.x * (pa - c).y - abn.y * (pa - c).x) * sgn;
          armRiverW = mix(artRiver.g, wm, clamp(dot(pa - c, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0));  // centre to edge
        }
        armRiver = min(armRiver, d);
      }
      if (road) {
        nRoad += 1.0;
        float wm = 0.5 * (artRoad.g + (nk.r > 0.5 ? nwRoad : artRoad.g));
        if (nRoad < 1.5) { road1 = mid; wRoad1 = wm; } else { road2 = mid; wRoad2 = wm; }
        float u = clamp(dot(pr - c, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
        vec2 centre = c + ab * u;
        float d = distance(pr, centre);
        if (d < armRoad) {
          armAlong = dot(pr - c, abn) + dot(c, vec2(0.37, 0.61)); armRoadTan = abn;
          armRoadW = mix(artRoad.g, wm, u);
          armRoadCentre = centre; armRoadArc = vec2(u, length(ab));
        }
        armRoad = min(armRoad, d);
      }
    }
    if (nRiver > 0.5) {
      float d = armRiver; float fl = armFlow; vec2 tn = armRiverTan; float sd = armSide; float wh = armRiverW;
      vec2 pv = p + wob * wobRiver * calm;
      if (abs(nRiver - 2.0) < 0.5) {                 // one curve through the tile
        RouteHit hit = projectRoute(pv, river1, c, river2);
        float len = distance(river1, c) + distance(c, river2);
        float sgn = out2 > 0.5 || out1 < 0.5 ? 1.0 : -1.0;   // toward river2, unless it flows out to river1
        float u = hit.t;
        d = hit.d; fl = sgn > 0.0 ? u * len : (1.0 - u) * len;
        tn = hit.tangent * sgn;
        sd = tn.x * (pv - hit.point).y - tn.y * (pv - hit.point).x;
        wh = u < 0.5 ? mix(wRiver1, artRiver.g, u * 2.0) : mix(artRiver.g, wRiver2, u * 2.0 - 1.0);
      }
      if (d < dRiver) { kRiver = kk.g; flow = fl; rTan = tn; rSide = sd; }
      float wr = exp(-d / (uSize * 0.05));
      rMul += vec2(sqrt(gFore * gFore * tn.x * tn.x + tn.y * tn.y) * wh, 1.0) * wr;
      dRiver = min(dRiver, d);   // (its curves meet their neighbours' end to end, same tangent: no smoothing, no lump)
    }
    if (nRoad > 0.5) {
      float d = armRoad; float al = armAlong; vec2 tn = armRoadTan; float wh = armRoadW;
      vec2 centre = armRoadCentre; vec2 arc = armRoadArc;
      if (abs(nRoad - 2.0) < 0.5) {
        RouteHit hit = projectRoute(pr, road1, c, road2);
        float u = hit.t;
        float span = distance(road1, c) + distance(c, road2);
        d = hit.d; al = u * span + dot(c, vec2(0.37, 0.61));
        tn = hit.tangent;
        centre = hit.point; arc = vec2(u, span);
        wh = u < 0.5 ? mix(wRoad1, artRoad.g, u * 2.0) : mix(artRoad.g, wRoad2, u * 2.0 - 1.0);
      }
      if (d < dRoad) {
        kRoad = kk.r; alongRoad = al;
        roadCentre = centre - (pr - p); roadArc = arc; roadTangentX = tn.x;
      }
      float wq = exp(-d / (uSize * 0.05));
      dMul += vec2(sqrt(gFore * gFore * tn.x * tn.x + tn.y * tn.y) * wh, 1.0) * wq;
      dRoad = min(dRoad, d);
    }
  }
  // Water and land here: how far into the land (map px; negative in the water)
  float landDist = waterA == waterB ? (waterA ? -1.0e5 : 1.0e5) : (waterA ? -e : e);
  float shoreW = gPx * 0.9 + uSize * 0.008;
  float onRiver = 0.0;
  float rWidth = rMul.x / max(rMul.y, 1.0e-12);   // the river's width here (in ROUTE_WIDTH_SCALE tiles)
  if (dRiver < uSize * max(0.6, 0.12 + rWidth * 0.52)) {
    vec3 R1 = texture2D(uPalette, vec2((kRiver + 0.5) / 256.0, row(1.0))).rgb;
    vec3 R2 = texture2D(uPalette, vec2((kRiver + 0.5) / 256.0, row(2.0))).rgb;
    vec3 R3 = texture2D(uPalette, vec2((kRiver + 0.5) / 256.0, row(3.0))).rgb;
    vec4 art = texture2D(uPalette, vec2((kRiver + 0.5) / 256.0, row(4.0)));
    // it opens into the lake or the sea it meets, to about a tile's edge whatever its width (plan 56), and stops at its
    // shore (never drawn over water)
    float mouth = 1.0 - smoothstep(0.0, uSize * 0.35, landDist);
    float w = rWidth * 0.4 * uSize * (0.85 + 0.3 * noise(p / (uSize * 0.8)));
    w = mix(w, max(w, uSize * 0.45), mouth * mouth);
    float rlook = floor(art.r * 255.0 + 0.5);       // 7 river, 8 lava
    // lava's banks are sharp: jagged rock, angular teeth of varying size along each side
    if (rlook > 7.5) {
      float tooth = abs(fract(flow / (uSize * 0.09) + noise(p / (uSize * 0.15)) * 2.2 + step(0.0, rSide) * 0.37) * 2.0 - 1.0);
      w *= 1.0 + (tooth - 0.5) * 0.32 * (0.35 + noise(vec2(flow / (uSize * 0.3), step(0.0, rSide) * 5.0)));
    }
    float shown = smoothstep(-shoreW * 2.5, 0.0, landDist);
    float d = dRiver - w;
    vec3 wc = R1;
    onRiver = fill(d);
    if (rlook > 7.5) {
      // lava: crusts floating on it, riding its flow, molten lava between them (bright in the middle), its banks crusted
      // dark; the molten part lights itself
#if !defined(MAP_LAVA_RIVER_STORYBOOK) && (defined(MAP_LAVA_RIVER_PLATES) || defined(MAP_LAVA_PLATES))
      float facing = mix(clamp(-sign(rSide) * rTan.x, 0.0, 1.0), 0.0, uLocal);
      float bank = smoothstep(w * (0.73 - 0.15 * facing), w * (0.85 - 0.15 * facing), dRiver);
#ifdef MAP_LAVA_RIVER_PLATES
      float size = MAP_LAVA_RIVER_SIZE, speed = MAP_LAVA_RIVER_SPEED, glow = MAP_LAVA_RIVER_GLOW;
#else
      float size = MAP_LAVA_SIZE, speed = MAP_LAVA_SPEED, glow = MAP_LAVA_GLOW;
#endif
      vec2 cell = max(uSize * size * vec2(0.36, 0.22), vec2(1.5 * gPx));
      vec2 plate = lavaPlates(vec2(flow - uTime * uSize * speed, rSide) / cell, gPx / cell.x);
      vec3 molten = mix(R1, R3, (1.0 - smoothstep(0.0, w * 0.7, dRiver)) * 0.62);
      wc = mix(molten, R2 * plate.y, max(plate.x, bank));
      gEmit += molten * (1.0 - plate.x) * (1.0 - bank) * onRiver * shown * glow;
#else
      vec2 lq = vec2(flow - uTime * uSize * 0.05, rSide) / (uSize * vec2(0.05, 0.028));
      lq += (vec2(noise(lq * 0.6), noise(lq * 0.6 + 3.0)) - 0.5) * 0.9;
      float cn = noise(lq) * 0.65 + noise(lq * 2.3 + 7.0) * 0.35;
      // On the world map, the far bank exposes a little more rock.
      float facing = mix(clamp(-sign(rSide) * rTan.x, 0.0, 1.0), 0.0, uLocal);
      float bank = smoothstep(w * (0.73 - 0.15 * facing), w * (0.85 - 0.15 * facing), dRiver);
      float crust = smoothstep(0.6, 0.64, cn) * (1.0 - bank);   // small pieces floating, its molten colour darkened
      vec3 molten = mix(R1, R3, (1.0 - smoothstep(0.0, w * 0.5, dRiver)) * 0.45);
      wc = mix(molten, R1 * 0.62, crust);
      wc = mix(wc, R2 * (0.85 + 0.3 * noise(lq * 3.0)), bank);
      gEmit += molten * (1.0 - crust * 0.6) * (1.0 - bank) * onRiver * shown * 0.9;
#endif
    } else {
      // the flow: small chevrons pointing downstream (moving with it when animated; still, they still show its way)
#ifdef MAP_RIVER_SHARDS
      float phase = (flow - uTime * uSize * MAP_RIVER_SPEED) / (uSize * MAP_RIVER_SPACING);
      float across = rSide / max(w, gPx);
      float shard = fract(phase + abs(across) * 0.38);
      float plane = step(0.0, across);
      float lane = 1.0 - smoothstep(0.72, 0.92, abs(across));
      float mark = (1.0 - smoothstep(0.23, 0.34, abs(shard - 0.56))) * lane;
      wc = mix(wc * mix(1.04, 0.87, plane), R3, mark * MAP_RIVER_CONTRAST * mix(0.92, 0.51, plane) * (1.0 - mouth));
#elif defined(MAP_RIVER_FOAM)
      float lateral = rSide / max(w, gPx);
      float travel = (flow - uTime * uSize * MAP_RIVER_SPEED) / uSize;
      vec2 q = vec2(travel * 12.0, lateral * 1.72);
      float curl = noise(q * vec2(0.60, 0.78) + p / (uSize * 0.53));
      float streak = noise(vec2(q.x * 0.84 + curl, q.y * 2.8 + curl * 0.9));
      float fleck = noise(vec2(q.x * 2.0, q.y * 3.1) + vec2(13.0, curl));
      float foam = smoothstep(0.52, 0.82, streak) * mix(1.0, smoothstep(0.27, 0.7, fleck), MAP_RIVER_DETAIL);
      float lane = 1.0 - smoothstep(0.58, 0.96, abs(lateral));
      wc = mix(wc * (0.89 + curl * 0.22), R3, foam * lane * MAP_RIVER_STRENGTH * (1.0 - mouth));
#else
      float ph = (flow + dRiver * 1.3 - uTime * uSize * 0.15) / (uSize * 0.14) + noise(p / (uSize * 0.25)) * 0.25;
      float keep = step(0.3, hash(vec2(floor(ph), kRiver)));
      float mark = (1.0 - smoothstep(0.05, 0.12, abs(fract(ph) - 0.5))) * (1.0 - smoothstep(w * 0.25, w * 0.75, dRiver)) * keep;
      wc = mix(wc, R3, mark * 0.75 * (1.0 - mouth));
#endif
      // its far bank (the side facing us: up the screen): a strip of earth in shade along its edge
      float facing = mix(clamp(-sign(rSide) * rTan.x, 0.0, 1.0), 0.47, uLocal) * (1.0 - mouth);
      wc = mix(wc, col * 0.66, smoothstep(w * (1.0 - 0.4 * facing) - gPx, w * (1.0 - 0.4 * facing) + gPx, dRiver) * step(0.1, facing));
      gEmit *= 1.0 - onRiver * shown;               // water over lava ground: its glow stays under it
    }
    col = mix(col, wc, onRiver * shown);
    col = mix(col, R2, inkLine(d, gPx * 0.7 + uSize * 0.004) * shown * (1.0 - mouth * 0.7));
  }
  float dWidth = dMul.x / max(dMul.y, 1.0e-12);   // the road's width here
  if (dRoad < uSize * max(0.3, 0.22 + dWidth * 0.8)) {
    vec3 R1 = texture2D(uPalette, vec2((kRoad + 0.5) / 256.0, row(1.0))).rgb;
    vec3 R2 = texture2D(uPalette, vec2((kRoad + 0.5) / 256.0, row(2.0))).rgb;
    vec3 R3 = texture2D(uPalette, vec2((kRoad + 0.5) / 256.0, row(3.0))).rgb;
    vec4 art = texture2D(uPalette, vec2((kRoad + 0.5) / 256.0, row(4.0)));
    float look = floor(art.r * 255.0 + 0.5);      // 1 dirt, 2 paved, 3 trail, 4 highway, 5 rail, 6 light
    float w = max(dWidth * 0.4 * uSize, gPx * 1.2);
#ifdef MAP_LIGHTING_GRID
    if (look > 16.5) {
      // Local roads are painted terrain. This pass only overlays their paint or embedded fixture.
      float halfWidth = dWidth * 0.4 * uSize;
      float line = fill(dRoad - halfWidth);
      if (look > 17.5 && look < 18.5) {
        float along = abs(roadTangentX) >= 0.65 ? roadCentre.x : roadCentre.y;
        float dash = uSize * 1.75;
        float end = (abs(fract(along / dash) - 0.5) - 0.21) * dash;
        line *= fill(end);
      }
      if (look > 18.5) {
        float frame = fill(dRoad - halfWidth - uSize * 0.018);
        vec3 core = mix(R1, R3, fill(dRoad - halfWidth * 0.53) * 0.68);
        vec3 fixture = mix(R2, R1, 0.24);
        col = mix(col, mix(R2, mix(fixture, core, uEmission), line), frame);
        gEmit = mix(gEmit, core * line * mix(0.56, 0.94, uNight), frame);
      } else {
        float wear = noise(p / (uSize * 0.10));
        vec3 paint = mix(mix(R1, R2, smoothstep(0.58, 0.91, wear) * 0.42), R3, 0.18);
        col = mix(col, paint, line);
        gEmit *= 1.0 - line;
      }
    } else
#endif
    if (look > 8.5) {
      vec4 route = fantasyRoute(look, p, roadCentre, roadArc, roadTangentX, dRoad, w, R1, R2, R3);
      col = mix(col, route.rgb, route.a);
      gEmit *= 1.0 - route.a;
    } else {
      float d = dRoad - w;
      if (uLocal > 0.5 && look < 1.5) {
        float rubble = noise(p / (uSize * 0.065)) - 0.5;
        float ragged = noise(p / (uSize * 0.19) + 5.0) - 0.5;
        d += (ragged * 0.13 + rubble * 0.062) * uSize;
        float verge = fill(d - uSize * (0.035 + (rubble + 0.5) * 0.026));
        col = mix(col, mix(R2, col, 0.36), verge * 0.78);
      }
      // Over water (a river, a lake, the sea): a bridge, its shadow on the water, railings
      float bridge = max(onRiver, 1.0 - smoothstep(-shoreW, shoreW, landDist));
      if (bridge > 0.01) {
        col = mix(col, col * 0.62, fill(dRoad - w * 1.7) * bridge * 0.6);
        if (look < 3.5) {
          vec3 deck = mix(R1, vec3(0.55, 0.42, 0.28), 0.55);
          float plank = 1.0 - smoothstep(0.1, 0.2, abs(fract(alongRoad / (uSize * 0.022)) - 0.5));
          col = mix(col, mix(deck, deck * 0.7, plank), fill(dRoad - w * 1.15) * bridge);
        }
        col = mix(col, INK, inkLine(dRoad - w * 1.2, gPx * 0.6 + uSize * 0.003) * bridge);
      }
      float onLand = 1.0 - bridge;
      if (look > 2.5 && look < 3.5) {                // trail: dashes
        float dash = step(0.45, fract(alongRoad / (uSize * 0.07)));
        col = mix(col, R1, fill(d) * dash * onLand);
      } else if (look > 3.5 && look < 4.5) {         // highway: asphalt, white edge lines, a dashed middle line
        col = mix(col, R1, fill(d));
        col = mix(col, R3, inkLine(dRoad - w * 0.72, gPx * 0.5 + w * 0.05) * fill(d));
        col = mix(col, R3, inkLine(dRoad, gPx * 0.5 + w * 0.05) * step(0.5, fract(alongRoad / (uSize * 0.06))));
        col = mix(col, R2, inkLine(d, gPx * 0.6 + uSize * 0.002));
      } else if (look > 4.5 && look < 5.5) {         // railway: a bed, sleepers across, two rails
        col = mix(col, R1, fill(d) * 0.85);
        float sleeper = 1.0 - smoothstep(0.18, 0.26, abs(fract(alongRoad / (uSize * 0.035)) - 0.5));
        col = mix(col, R3, sleeper * fill(dRoad - w * 0.82));
        col = mix(col, R2, inkLine(dRoad - w * 0.45, gPx * 0.55 + w * 0.06));
      } else if (look > 5.5 && look < 6.5) {         // light road: dark, glowing edges, pulses running along
        col = mix(col, R1, fill(d));
#ifdef MAP_LIGHT_ROAD_PULSES
        float phase = fract(alongRoad / (uSize * MAP_LIGHT_ROAD_SPACING) - uTime * MAP_LIGHT_ROAD_SPEED);
        float pulse = (1.0 - smoothstep(0.11, 0.18, abs(phase - 0.62 + dRoad / max(w, gPx) * 0.25))) * fill(dRoad - w * 0.8);
        col = mix(col, R2, inkLine(dRoad - w * 0.72, gPx * 0.7 + w * 0.13));
#else
        float glow = exp(-abs(d) / (gPx + w * 0.25));
        col = mix(col, R2, clamp(glow, 0.0, 1.0));
        float pulse = smoothstep(0.85, 1.0, fract(alongRoad / (uSize * 0.4) - uTime * 0.6)) * fill(dRoad - w * 0.35);
#endif
        col = mix(col, R3, pulse);
      } else {
        vec3 rc = R1;
        if (look > 1.5) {                            // paved: joints between stones
          vec2 st = fract((p + wob * art.b) / (uSize * 0.035));
          rc = mix(rc, R3, (1.0 - smoothstep(0.0, 0.18, min(st.x, st.y))) * 0.6);
        } else {                                     // dirt: ruts
          rc = mix(rc, R3, (1.0 - smoothstep(0.0, w * 0.25, abs(dRoad - w * 0.45))) * 0.5);
        }
        col = mix(col, rc, fill(d) * onLand);
        col = mix(col, R2, inkLine(d, gPx * 0.6 + uSize * 0.003) * onLand);
      }
      gEmit *= 1.0 - fill(d);                         // a road over lava ground covers its glow
    }
  }

  // paper grain
#if !defined(MAP_GROUND_FACETED) && !defined(MAP_GROUND_RELIEF) && !defined(MAP_GROUND_PAINTED)
  float grain = noise(p / (uSize * 0.02)) * 0.5 + noise(p / (uSize * 0.4)) * 0.5;
  col *= 0.93 + 0.09 * grain;
#endif
  // the hour's light (at night a little grey, as the eye sees it), then the night's own lights
#ifdef MAP_LIGHTING_GRID
  vec3 localMaterial = col;
#endif
  col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), uNight * 0.25) * uTint;
#ifdef MAP_LIGHTING_GRID
  vec2 slope = gSlope;
#ifdef MAP_GROUND_PAINTED
  if (kA == 1.0 && hA.a > 0.5 && hA.b > 0.5 && hA.b < 3.5) {
    vec2 grainPoint = p / uSize * 0.53;
    vec3 channel = hA.b < 1.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    // Sample a softer mip level for relief. The painted color retains its fine texture.
    vec3 east = texture2D(uGroundDetail, grainPoint + vec2(0.075, 0.0), 2.8).rgb;
    vec3 west = texture2D(uGroundDetail, grainPoint - vec2(0.075, 0.0), 2.8).rgb;
    vec3 south = texture2D(uGroundDetail, grainPoint + vec2(0.0, 0.075), 2.8).rgb;
    vec3 north = texture2D(uGroundDetail, grainPoint - vec2(0.0, 0.075), 2.8).rgb;
    slope += vec2(dot(west - east, channel), dot(north - south, channel)) * 0.33;
  }
#endif
  vec3 normal = normalize(vec3(slope, 1.0));
  vec3 localLight = gridLighting(p, normal, 0.0);
  col = (col * ambientDiffuse(normal) + localMaterial * localLight * mix(0.63, 1.22, uNight)) * (1.0 - groundShadow(p) * 0.44);
#endif
  col += vec3(1.0, 0.95, 0.82) * gStars * uNight;
  gEmit *= uEmission;
  col = max(col, gEmit * (0.85 + 0.15 * uNight)) + gEmit * 0.25 * uNight;
  // (its alpha: how much it lights itself, the bloom's light: painter/bloom.ts; the map shader reads only its colour)
  gl_FragColor = vec4(col, clamp(max(gEmit.r, max(gEmit.g, gEmit.b)) * 1.3, 0.0, 1.0));
}
`
