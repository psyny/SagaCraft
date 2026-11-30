/** Shared sampling for the ground and sprite shaders. Interpolation stops at opaque edges. */
export const GRID_LIGHT = `
#ifdef MAP_LIGHTING_GRID
uniform sampler2D uLocalLight;
uniform sampler2D uPlacedLight;
uniform float uHasPlacedLight;
uniform vec2 uLightCount;
uniform vec4 uLightGrid; // world origin, tile size, 1 square / 2 hex
uniform vec3 uAmbientDirection;
uniform float uEmission;
const float LIGHT_SQRT3 = 1.7320508;

vec2 lightTile(vec2 p) {
  vec2 at = (p - uLightGrid.xy) / uLightGrid.z;
  if (uLightGrid.w < 1.5) return floor(at);
  vec2 rel = at - vec2(0.5, 1.0 / LIGHT_SQRT3);
  float z = 2.0 / LIGHT_SQRT3 * rel.y;
  float x = rel.x - rel.y / LIGHT_SQRT3;
  float y = -x - z;
  vec3 c = floor(vec3(x, y, z) + 0.5);
  vec3 err = abs(c - vec3(x, y, z));
  if (err.x > err.y && err.x > err.z) c.x = -c.y - c.z;
  else if (err.y <= err.z) c.z = -c.x - c.y;
  return vec2(c.x + (c.z - mod(c.z, 2.0)) * 0.5, c.z);
}

vec2 lightCenter(vec2 tile) {
  if (uLightGrid.w < 1.5) return uLightGrid.xy + (tile + 0.5) * uLightGrid.z;
  return uLightGrid.xy + vec2(tile.x + 0.5 + 0.5 * mod(tile.y, 2.0),
    (1.0 + tile.y * 1.5) / LIGHT_SQRT3) * uLightGrid.z;
}

vec2 lightNeighbor(int i, float row) {
  if (uLightGrid.w < 1.5) {
    if (i == 0) return vec2(1.0, 0.0);
    if (i == 1) return vec2(0.0, 1.0);
    if (i == 2) return vec2(-1.0, 0.0);
    return vec2(0.0, -1.0);
  }
  float shift = mod(row, 2.0);
  if (i == 0) return vec2(1.0, 0.0);
  if (i == 1) return vec2(shift, 1.0);
  if (i == 2) return vec2(shift - 1.0, 1.0);
  if (i == 3) return vec2(-1.0, 0.0);
  if (i == 4) return vec2(shift - 1.0, -1.0);
  return vec2(shift, -1.0);
}

bool lightBit(float encoded, float bit) {
  return mod(floor(floor(encoded * 255.0 + 0.5) / bit), 2.0) > 0.5;
}

float ambientDiffuse(vec3 normal) {
  return 0.5 + 0.64 * max(0.0, dot(normal, uAmbientDirection));
}

// The sides of a shallow joint slope up to meet the flat surface between the joints.
float bevelSlope(float edge, float start, float end) {
  float t = clamp((edge - start) / (end - start), 0.0, 1.0);
  return 4.0 * t * (1.0 - t);
}

vec2 lightUV(vec2 tile) {
  return (tile + 0.5) / (uLightCount * vec2(1.0, 3.0));
}

bool lightInGrid(vec2 tile) {
  return all(greaterThanEqual(tile, vec2(0.0))) && all(lessThan(tile, uLightCount));
}

vec4 tileLight(vec2 tile) {
  return texture2D(uLocalLight, lightUV(tile));
}

void addLight(vec2 p, vec2 tile, vec3 tint, float weight, inout vec3 energy, inout vec3 fill, inout vec4 source) {
  vec2 uv = lightUV(tile);
  vec2 center = (lightCenter(tile) - p) / uLightGrid.z;
  energy += tint * weight;
  float intensity = max(max(tint.r, tint.g), tint.b) * weight;
  if (intensity > 0.0) {
    vec3 lamp = texture2D(uLocalLight, uv + vec2(0.0, 1.0 / 3.0)).rgb;
    source += vec4(center + (lamp.rg - 0.5) * 16.0, lamp.b * 4.0, 1.0) * intensity;
  }
  if (uHasPlacedLight > 0.5) {
    energy += texture2D(uPlacedLight, uv).rgb * weight;
    fill += texture2D(uPlacedLight, uv + vec2(0.0, 1.0 / 3.0)).rgb * weight;
    vec4 placed = texture2D(uPlacedLight, uv + vec2(0.0, 2.0 / 3.0));
    if (placed.a > 0.0) {
      vec3 ray = placed.rgb / placed.a;
      source += vec4(center + (ray.xy - 0.5) * 44.0, ray.z * 4.0, 1.0) * (placed.a * weight / 0.45);
    }
  }
}

// Sample the centers around the fragment. Square maps use bilinear weights; hex maps use the triangle
// of centers containing the fragment. Both cells use the same weights along their shared edge.
vec3 gridLighting(vec2 p, vec3 normal, float height) {
  if (uEmission <= 0.0) return vec3(0.0);
  vec2 tile = lightTile(p);
  if (!lightInGrid(tile)) return vec3(0.0);
  vec4 local = tileLight(tile);
  vec2 center = lightCenter(tile);
  vec2 rel = (p - center) / uLightGrid.z;
  vec3 energy = vec3(0.0);
  vec3 fill = vec3(0.0);
  vec4 source = vec4(0.0);
  float total;
  if (uLightGrid.w < 1.5) {
    vec2 stepTo = mix(vec2(-1.0), vec2(1.0), step(vec2(0.0), rel));
    vec2 sideX = tile + vec2(stepTo.x, 0.0);
    vec2 sideY = tile + vec2(0.0, stepTo.y);
    vec2 diagonal = tile + stepTo;
    vec2 f = clamp(abs(rel), 0.0, 1.0);
    float alongX = stepTo.x > 0.0 ? 1.0 : 16.0;
    float alongY = stepTo.y > 0.0 ? 4.0 : 64.0;
    bool clearX = lightInGrid(sideX) && !lightBit(local.a, alongX);
    bool clearY = lightInGrid(sideY) && !lightBit(local.a, alongY);
    total = (1.0 - f.x) * (1.0 - f.y);
    addLight(p, tile, local.rgb, total, energy, fill, source);
    float xEdges = 1.0, yEdges = 1.0;
    if (clearX) {
      vec4 x = tileLight(sideX);
      xEdges = x.a;
      float weight = f.x * (1.0 - f.y);
      addLight(p, sideX, x.rgb, weight, energy, fill, source);
      total += weight;
    }
    if (clearY) {
      vec4 y = tileLight(sideY);
      yEdges = y.a;
      float weight = (1.0 - f.x) * f.y;
      addLight(p, sideY, y.rgb, weight, energy, fill, source);
      total += weight;
    }
    // A diagonal sample can reach this pixel along either of the two open edge pairs.
    if (lightInGrid(diagonal) && (!lightBit(xEdges, alongY) || !lightBit(yEdges, alongX))) {
      float weight = f.x * f.y;
      addLight(p, diagonal, tileLight(diagonal).rgb, weight, energy, fill, source);
      total += weight;
    }
  } else {
    float sector = mod(floor(atan(rel.y, rel.x + 1.0e-8) * (3.0 / 3.14159265)), 6.0);
    int i = int(sector), j = int(mod(sector + 1.0, 6.0));
    vec2 a = tile + lightNeighbor(i, tile.y);
    vec2 b = tile + lightNeighbor(j, tile.y);
    vec2 aDir = (lightCenter(a) - center) / uLightGrid.z;
    vec2 bDir = (lightCenter(b) - center) / uLightGrid.z;
    float det = aDir.x * bDir.y - aDir.y * bDir.x;
    vec2 w = max(vec2(rel.x * bDir.y - rel.y * bDir.x, aDir.x * rel.y - aDir.y * rel.x) / det, 0.0);
    total = max(0.0, 1.0 - w.x - w.y);
    addLight(p, tile, local.rgb, total, energy, fill, source);
    if (lightInGrid(a) && !lightBit(local.a, exp2(float(i)))) {
      addLight(p, a, tileLight(a).rgb, w.x, energy, fill, source);
      total += w.x;
    }
    if (lightInGrid(b) && !lightBit(local.a, exp2(float(j)))) {
      addLight(p, b, tileLight(b).rgb, w.y, energy, fill, source);
      total += w.y;
    }
  }
  if (source.w <= 0.0) return fill * (0.22 * uEmission / max(total, 0.001));
  vec3 toLight = source.xyz / source.w - vec3(0.0, 0.0, height);
  vec3 direction = toLight / max(length(toLight), 0.001);
  float diffuse = max(0.0, dot(normal, direction));
  vec3 direct = energy * (0.025 + 1.54 * diffuse);
  vec3 bounce = fill * mix(0.24, 0.065, diffuse);
  return (direct + bounce) * (uEmission / max(total, 0.001));
}

float groundShadow(vec2 p) {
  vec2 tile = lightTile(p);
  if (!lightInGrid(tile)) return 0.0;
  vec2 uv = lightUV(tile);
  float edges = texture2D(uLocalLight, uv + vec2(0.0, 1.0 / 3.0)).a;
  vec2 center = lightCenter(tile);
  float shadow = 0.0;
  for (int i = 0; i < 6; i++) {
    if (uLightGrid.w < 1.5 && i >= 4) break;
    float bit = exp2(float(i) * (uLightGrid.w < 1.5 ? 2.0 : 1.0));
    if (!lightBit(edges, bit)) continue;
    vec2 outward = normalize(lightCenter(tile + lightNeighbor(i, tile.y)) - center);
    float fromEdge = 0.5 - dot(p - center, outward) / uLightGrid.z;
    float side = dot(outward, uAmbientDirection.xy);
    shadow = max(shadow, (1.0 - smoothstep(0.08, 0.42 + max(0.0, side) * 0.11, fromEdge)) * (0.84 + side * 0.16));
  }
  vec4 prop = texture2D(uLocalLight, uv + vec2(0.0, 2.0 / 3.0));
  if (prop.a > 0.0) {
    vec2 anchor = (prop.rg - 0.5) * 16.0;
    float radius = prop.b * 8.0;
    vec2 at = (p - center) / uLightGrid.z - anchor + uAmbientDirection.xy * (0.1 + prop.a * 0.32);
    float contact = 1.0 - smoothstep(radius * 0.64, radius + 0.19, length(at));
    shadow = max(shadow, contact * prop.a * 0.64);
  }
  return shadow;
}
#else
#define uEmission 1.0
#endif
`
