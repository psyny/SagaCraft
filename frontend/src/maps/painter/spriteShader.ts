import { FANTASY_BOUNDARIES } from './fantasyBoundaries'
import { GRID_LIGHT } from './lightShader'

/**
 * The map painter's sprite pass (plans 48 to 50): one quad per instance (instanced), drawn over the ground pass nearest
 * last. Instances are pictures from the atlas (premultiplied, mipmapped), glows (fireflies: night only), **particles**
 * (environmental effects: a glow, a puff of mist or smoke, a spark, a leaf, a bubble, a mote; each moving its way:
 * wander, rise and fade, fall, drift, pulse; worked out per pixel, no picture), **boxes**
 * (boundaries' pieces: a wall, a fence, a cliff's face): a box stands on its edge (P to Q on the ground, a thickness,
 * a height) and is worked out per pixel in the map's view (front, a little from above: a point at height z is z map px
 * up the screen): its top, the face turned toward us, its southern end; a wall going up the screen is a thin strip, one
 * going across shows its face. Looks: 1 fence, 2 palisade, 3 stone, 4 brick, 5 castle, 6 hedge, 7 cliff, 8 barrier,
 * 9 slope (plan 51: an inclined face reaching out `run` from its edge, a parallelogram on the screen, shaded by which
 * way it faces; its corners cones), 10 fissure, 11 spillway dam. Colours from the palette texture (the boundary's
 * entry), no bottom outline; or
 * **falls** (a river's waterfall where it crosses a boundary, in the river's look and colours: a curtain down a cliff's
 * face or a wall, a cascade down a slope, or white water).
 * Organic pictures (mountains, hills, trees) fade into the ground at their foot, along a noisy edge.
 * The vertex shader moves pictures: trees sway (the top, not the foot), sails spin around their anchor, clouds drift,
 * birds fly around and flap (two frames shown in turn). The fragment shader grades for the hour (uLight) and adds the
 * night lights (uNight) and the natural glows (plan 53: at every hour); a second pass (uEmitPass) writes only how much
 * each pixel lights itself, into the painting's alpha (the bloom's light).
 * Per instance (painter/renderer.ts): aBase anchor x, y, size w, h (boxes: P, Q; falls: the crossing, along the edge);
 * aBox anchor x, y, spin aspect (negative when flipped), type (0 picture, 1 glow, 2 box, 3 particle, 4 fall;
 * boxes: thickness, height, 1 cliff, 2 cone, 3 overhead wall, 4 overhead cliff, 5 overhead cliff corner;
 * particles: shape, lift, opacity; falls: half its width, its height, how it's seen); aUV the atlas rect (boxes: palette
 * entry, look, gaps, seed; particles: entry, colour row, lights itself, night only; falls: the river's entry, lava, seed);
 * aMove sway, phase, spin, has night lights (boxes: the outward side, a slope's run; cones: Q is the first outward
 * side, this the second; falls: from the lip to the foot on the screen; particles: motion, how far, how fast, phase);
 * aPath motion (0 still, 1 drift, 2 fly), how far, how fast, flapping (frames a second; < 0: the second frame)
 * (particles: spin, twinkle); aTurn carries a picture's rotation around its anchor, opacity, and surface elevation,
 * or a boundary's strict plan flag.
 * A third pass (plan 87, `uEmitPass` 2) draws, into the painter's cover texture, how much what stands on the ground
 * covers it (R; not particles nor glows) and how high its visible surface stands (G: of uRiseMax, premultiplied):
 * standing pictures per pixel above their foot, pictures seen from above their light height (or most of a tile),
 * boxes their height. The map weather's veil and the top grid read it (painter/weatherPass.ts, maps/shader.ts).
 */

export const SPRITE_VERTEX = `
attribute vec2 aCorner;
attribute vec4 aBase;
attribute vec4 aBox;
attribute vec4 aUV;
attribute vec4 aMove;
attribute vec4 aPath;
attribute vec4 aTurn;
uniform vec4 uView;
uniform float uTime;
uniform float uPx;        // one canvas pixel, in map px
varying vec2 vUV;
varying float vNight;
varying vec2 vCorner;
varying float vType;
varying float vPhase;
varying vec2 vMap;        // boxes: where this pixel is (map px, as drawn)
varying vec4 vEdge;       // boxes: P, Q
varying vec4 vSize;       // boxes: thickness, height, flags, -
varying vec4 vInfo;       // boxes: entry, look, gaps, seed
varying vec2 vOut;        // boxes: the outward side
varying vec2 vExtra;      // boxes: a slope's run and its joined ends, or the opening's frame material; falls: from lip to foot
// (particles: vSize shape, opacity, lights itself, night only; vInfo entry, colour row, twinkle, phase)
void main() {
  vec2 c = aCorner;                                  // 0..1, x to the right, y up
  vCorner = c;
  vType = aBox.w;
  vPhase = aMove.y;
  vec2 pos;
  if (aBox.w > 3.5) {
    // a river's waterfall: the screen rectangle around its curtain (or its white water) and the foam at its foot
    vec2 P = aBase.xy; float hw = aBox.x;
    vec2 span = abs(aBase.zw) * hw * 1.9 + vec2(hw * 1.9) + vec2(2.0 * uPx);
    vec2 lip = aBox.z > 0.5 && aBox.z < 1.5 ? P - vec2(0.0, aBox.y) : P;   // a wall's top; a cliff's or slope's edge
    vec2 lo = min(lip, lip + aMove.xy) - span; vec2 hi = max(lip, lip + aMove.xy) + span;
    pos = mix(lo, hi, vec2(c.x, 1.0 - c.y));
    vMap = pos; vEdge = aBase; vSize = aBox; vInfo = aUV; vOut = vec2(0.0); vExtra = aMove.xy;
    vUV = vec2(0.0); vNight = 0.0;
  } else if (aBox.w > 2.5) {
    // a particle: where its motion takes it (still when not animated: uTime 0 gives each its own moment)
    float t = uTime; float ph = aMove.w; float sp = aMove.z; float amt = aMove.y; float m = aMove.x;
    vec2 off = vec2(0.0, -aBox.y);
    float fade = 1.0;
    if (m > 0.5 && m < 1.5) {                          // wander
      off += vec2(sin(t * sp + ph) + 0.4 * sin(t * sp * 2.3 + ph * 1.7), 0.6 * cos(t * sp * 0.8 + ph * 1.3) + 0.3 * sin(t * sp * 1.9 + ph)) * amt * 0.5;
    } else if (m > 1.5 && m < 2.5) {                   // rise, fading out
      float k = fract(t * sp + ph * 0.159);
      off.y -= k * amt; off.x += sin(t * 1.7 + ph * 3.0) * amt * 0.08 + k * amt * 0.15;
      fade = smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.55, 1.0, k));
    } else if (m > 2.5 && m < 3.5) {                   // fall to the ground
      float k = fract(t * sp + ph * 0.159);
      off.y += (k - 1.0) * amt; off.x += sin(t * 2.1 + ph * 3.0) * amt * 0.25;
      fade = smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.9, 1.0, k));
    } else if (m > 3.5 && m < 4.5) {                   // drift sideways
      off.x += sin(t * sp + ph) * amt;
      fade = 0.75 + 0.25 * sin(t * sp * 0.7 + ph * 2.0);
    } else if (m > 4.5) {                              // pulse
      fade = 0.55 + 0.45 * sin(t * sp * 6.2831853 + ph);
    }
    vec2 q = (c - 0.5) * aBase.zw;
    if (aPath.x != 0.0) {
      float ang = aPath.x * t * 6.2831853 + ph;
      q = vec2(cos(ang) * q.x - sin(ang) * q.y, sin(ang) * q.x + cos(ang) * q.y);
    }
    pos = aBase.xy + off + vec2(q.x, -q.y);
    vMap = pos; vEdge = vec4(0.0); vSize = vec4(aBox.x, fade * aBox.z, aUV.z, aUV.w); vInfo = vec4(aUV.x, aUV.y, aPath.y, ph); vOut = vec2(0.0); vExtra = vec2(0.0);
    vUV = vec2(0.0); vNight = 0.0;
  } else if (aBox.w > 1.5) {
    // a box: the screen rectangle around its foot and its top (a slope: and its foot reaching out; its corner: a cone)
    vec2 P = aBase.xy; vec2 Q = aBase.zw; float R = aMove.z; float H = aBox.y;
    vec2 lo; vec2 hi;
    if (aBox.z > 4.5) {
      lo = P - vec2(R * 1.2); hi = P + vec2(R * 1.2);
    } else if (aBox.z > 2.5) {
      float pad = max(aBox.x * 0.6, R);
      lo = min(P, Q) - vec2(pad);
      hi = max(P, Q) + vec2(pad);
    } else if (aBox.z > 1.5) {
      vec2 V = P - vec2(0.0, H);
      lo = V - vec2(R, max(0.0, R - H)); hi = V + vec2(R, H + R);
    } else {
      vec2 d = normalize(Q - P + vec2(0.0001, 0.0));
      vec2 nn = vec2(-d.y, d.x) * max(aBox.x, uPx) * 0.5;
      lo = min(min(P - nn, P + nn), min(Q - nn, Q + nn));
      hi = max(max(P - nn, P + nn), max(Q - nn, Q + nn));
      lo.y -= H;
      if (R > 0.0) {
        vec2 w = vec2(aMove.x * R, H + aMove.y * R) - vec2(0.0, H);
        lo = min(lo, min(P + w, Q + w)); hi = max(hi, max(P + w, Q + w));
      }
    }
    lo -= vec2(2.0 * uPx); hi += vec2(2.0 * uPx);
    pos = mix(lo, hi, vec2(c.x, 1.0 - c.y));
    vMap = pos; vEdge = aBase; vSize = vec4(aBox.xyz, aTurn.x); vInfo = aUV; vOut = aMove.xy; vExtra = vec2(R, aMove.w);
    vUV = vec2(0.0); vNight = 0.0;
  } else {
    vec2 local = vec2((c.x - aBox.x) * aBase.z, (1.0 - c.y - aBox.y) * aBase.w);
    float pictureHeight = aBase.w;
    float t = uTime;
    if (t > 0.0) {
      float up = clamp(-local.y / max(aBase.w, 0.001), 0.0, 1.0);
      local.x += aMove.x * sin(t * 1.3 + aMove.y) * aBase.w * 0.05 * up * up;
      if (aMove.z != 0.0) {
        float a = aMove.z * t * 6.2831853;
        float vertical = clamp(abs(aBox.z), 0.05, 1.0);
        float y = local.y / vertical;
        local = vec2(cos(a) * local.x - sin(a) * y, (sin(a) * local.x + cos(a) * y) * vertical);
      }
    }
    if (aTurn.x != 0.0) {
      float ca = cos(aTurn.x); float sa = sin(aTurn.x);
      local = vec2(ca * local.x - sa * local.y, sa * local.x + ca * local.y);
    }
    pos = aBase.xy + local;
    if (aPath.x > 0.5) {
      float ang = aPath.z * t + aMove.y;
      if (aPath.x < 1.5) pos.x += sin(ang) * aPath.y;
      else pos += vec2(cos(ang), sin(ang) * 0.55) * aPath.y;
    }
    vUV = mix(aUV.xy, aUV.zw, vec2(aBox.z < 0.0 ? 1.0 - c.x : c.x, 1.0 - c.y));
    vNight = aMove.w;
    // (pictures: vInfo how much of the foot fades, the anchor's height, -, a seed)
    vMap = pos; vEdge = vec4(0.0); vSize = vec4(aTurn.x, sign(aBox.z), aTurn.z, aTurn.y); vInfo = vec4(max(0.0, -aBox.w), aBox.y, 0.0, aMove.y); vOut = vec2(0.0); vExtra = vec2(pictureHeight, 0.0);
  }
  float shown = 1.0;
  if (aPath.w != 0.0 && aBox.w < 1.5) {
    float cycle = fract(uTime * abs(aPath.w) * 0.5 + aMove.y);
    shown = (aPath.w > 0.0) == (cycle < 0.5) ? 1.0 : 0.0;
  }
  vec2 ndc = (pos - uView.xy) / uView.zw * 2.0 - 1.0;
  gl_Position = shown > 0.5 ? vec4(ndc.x, -ndc.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`

export const SPRITE_FRAGMENT = `
precision highp float;
${GRID_LIGHT}
#ifdef MAP_LIGHTING_GRID
uniform sampler2D uNormalAtlas;
#endif
uniform sampler2D uAtlas;
uniform sampler2D uNightAtlas;
uniform sampler2D uGlowAtlas; // natural glows (plan 53)
uniform float uEmitPass;      // 1: only how much each pixel lights itself, into the alpha (painter/renderer.ts); 2: the cover (plan 87)
uniform float uRiseMax;       // the cover's heights' scale (map px)
uniform float uCoverLocal;    // pictures seen from above (local maps)
uniform float uCoverTile;     // a tile (map px)
uniform sampler2D uPalette;
uniform vec3 uLight;      // the hour's light (1, 1, 1 at noon)
uniform float uNight;     // 0 day .. 1 night: how much the night lights show
uniform vec3 uGlowColor;  // fireflies
uniform float uTime;
uniform float uPx;
varying vec2 vUV;
varying float vNight;
varying vec2 vCorner;
varying float vType;
varying float vPhase;
varying vec2 vMap;
varying vec4 vEdge;
varying vec4 vSize;
varying vec4 vInfo;
varying vec2 vOut;
varying vec2 vExtra;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float cover(float d) { return clamp(d / uPx + 0.5, 0.0, 1.0); }   // d > 0 inside, by about a pixel
vec3 pal(float row) { return texture2D(uPalette, vec2((vInfo.x + 0.5) / 256.0, (row + 0.5) / 8.0)).rgb; }
// @materials

${FANTASY_BOUNDARIES}

vec4 modernBoundary(float look, float top, float u, float z, float height, vec3 A, vec3 B, vec3 C) {
  float pitch = max(height * (look < 12.5 ? 1.10 : 1.38), uPx * 6.0);
  float seam = abs(fract(u / pitch + 0.5) - 0.5) * pitch;
  float post = cover(height * 0.055 - seam);
  if (top > 0.5) return vec4(mix(C, A, post * 0.70), 1.0);
  float cap = cover(z - height * 0.90);
  if (look < 12.5) {
    float cell = max(height * 0.16, uPx * 3.6);
    vec2 diagonals = abs(fract(vec2(u + z * 0.84, u - z * 0.84) / cell + 0.5) - 0.5);
    float wire = cover(height * 0.011 - min(diagonals.x, diagonals.y) * cell);
    float rails = max(cap, cover(height * 0.034 - abs(z - height * 0.12)));
    float frame = max(post, rails);
    return vec4(mix(A, B, frame * 0.65), max(frame, wire * 0.73));
  }
  if (look < 13.5) {
    float frame = max(post, max(cap, cover(height * 0.09 - z)));
    float gleam = 1.0 - smoothstep(0.08, 0.25, abs(fract((u + z * 0.70) / pitch) - 0.45));
    return vec4(mix(mix(A, C, gleam * 0.54), B, frame * 0.88), max(0.24 + gleam * 0.26, frame));
  }
  float panel = hash(vec2(floor(u / pitch + 0.5), vInfo.w));
  float sill = cover(min(z - height * 0.10, height * 0.19 - z));
  vec3 stone = mix(A * (0.88 + panel * 0.17), C, cap * 0.68);
  stone = mix(stone, B, max(sill * 0.34, post * 0.50));
  return vec4(stone, 1.0);
}

// A box face's colour and cover: face 0 the front (u along, z up), 1 the top (u along, z across from its middle)
vec4 face(float look, float face, float u, float z, float H, vec3 A, vec3 B, vec3 C) {
  if (look > 10.5) return damFace(face, u, z, H, A, B, C);
  float seed = vInfo.w;
  vec3 col = A; float a = 1.0;
  if (look < 1.5) {                                      // fence: posts and two rails, see-through
    float ps = max(H * 0.9, 6.0 * uPx);
    float post = cover((0.09 - abs(fract(u / ps) - 0.5)) * ps);
    float rails = max(cover(min(z - H * 0.32, H * 0.46 - z)), cover(min(z - H * 0.66, H * 0.8 - z)));
    if (face > 0.5) { a = post; col = B; }
    else { a = max(post, rails); col = post > 0.5 ? B : mix(A, C, cover(z - H * 0.76) * 0.5); }
  } else if (look < 2.5) {                               // palisade: stakes with pointed tops
    float k = max(H * 0.22, 4.0 * uPx);
    float st = fract(u / k);
    float top = H - abs(st - 0.5) * 2.0 * H * 0.22;
    a = face > 0.5 ? 1.0 : cover(top - z);
    col = mix(A, B, step(0.5, fract(u / k * 0.5)) * 0.25);
    col = mix(col, B * 0.7, 1.0 - cover((0.5 - abs(st - 0.5)) * k - uPx));
#if !defined(MAP_BOUNDARIES_FACETED) && !defined(MAP_BOUNDARIES_WEATHERED)
  } else if (look < 4.5) {                               // stone (3), brick (4): courses, joints
    bool brick = look > 3.5;
    float ch = brick ? H / 6.0 : H / 3.0;
    float row = floor(z / ch);
    float sl = brick ? ch * 2.3 : ch * 1.6 * (0.8 + 0.4 * hash(vec2(row, seed)));
    float uu = u + row * sl * 0.5 + hash(vec2(row, seed + 3.0)) * sl * (brick ? 0.0 : 1.0);
    vec2 cell = vec2(floor(uu / sl), row);
    float ju = (0.5 - abs(fract(uu / sl) - 0.5)) * sl, jz = (0.5 - abs(fract(z / ch) - 0.5)) * ch;
    col = A * (0.88 + 0.22 * hash(cell + seed));
    col = mix(B, col, cover(min(ju, jz) - uPx * 0.4));
    if (face > 0.5) col = brick ? C : mix(A, C, 0.6);
#ifndef MAP_BOUNDARIES_INKED
  } else if (look < 5.5) {                               // castle: big blocks, crenels, arrow slits
    float ch = H / 4.0;
    float row = floor(z / ch);
    float sl = ch * 2.0;
    float uu = u + row * sl * 0.5;
    float ju = (0.5 - abs(fract(uu / sl) - 0.5)) * sl, jz = (0.5 - abs(fract(z / ch) - 0.5)) * ch;
    col = A * (0.9 + 0.15 * hash(vec2(floor(uu / sl), row) + seed));
    col = mix(mix(A, B, 0.5), col, cover(min(ju, jz) - uPx * 0.4));
    float mw = H * 0.32;
    float merlon = step(0.5, fract(u / mw));
    if (face < 0.5) {
      a = 1.0 - (1.0 - merlon) * cover(z - H * 0.8);
      float slit = cover((0.06 - abs(fract(u / (mw * 3.0)) - 0.5)) * mw * 3.0) * cover(min(z - H * 0.35, H * 0.6 - z));
      col = mix(col, B * 0.35, slit);
    } else col = mix(A, B, 0.18 + 0.22 * merlon);
#endif
#endif
  } else if (look < 6.5) {                               // hedge: a bumpy top, leaves, a few flowers
#ifdef MAP_BOUNDARIES_FACETED
    float cell = max(H * 0.41, 2.5 * uPx);
    float crown = abs(fract(u / cell) - 0.5) * 2.0;
    float top = H * (0.98 - 0.22 * crown);
    float facet = facetLight(vec2(u, z) / max(H * MAP_BOUNDARIES_SCALE * 0.62, 4.0 * uPx), seed);
    a = face > 0.5 ? 1.0 : cover(top - z) * smoothstep(0.0, H * 0.19, z);
    col = mix(A, B, clamp(0.37 - facet * MAP_BOUNDARIES_CONTRAST + 0.19 * crown, 0.1, 0.86));
    if (face > 0.5) col = mix(col, A, 0.46);
#else
    float top = H * (0.78 + 0.22 * noise(vec2(u / (H * 0.6), seed)));
    a = face > 0.5 ? 1.0 : cover(top - z);
    float leaf = noise(vec2(u, z) / max(2.5 * uPx, H * 0.08));
    col = mix(B, A, smoothstep(0.3, 0.7, leaf));
    col = mix(col, C, step(0.93, hash(floor(vec2(u, z) / max(3.0 * uPx, H * 0.1)) + seed)) * 0.9);
#endif
#if !defined(MAP_BOUNDARIES_FACETED) && !defined(MAP_BOUNDARIES_WEATHERED)
  } else if (look < 7.5) {                               // cliff: rock, cracks running down, darker below, a grassy rim
    float top = H * (0.86 + 0.14 * noise(vec2(u / max(H * 0.35, 3.0 * uPx), seed)));
    a = face > 0.5 ? 1.0 : cover(top - z) * smoothstep(0.0, H * 0.18, z);
    float streak = noise(vec2(u / max(H * 0.1, 2.0 * uPx), z / (H * 0.9) + seed));
    col = mix(A, B, 0.1 + 0.4 * (1.0 - z / H) + 0.3 * smoothstep(0.55, 0.85, streak));
    float strata = abs(fract(z / max(H * 0.3, 4.0 * uPx) + noise(vec2(u / (H * 0.5), seed)) * 0.4) - 0.5);
    col = mix(col, B * 0.7, smoothstep(0.4, 0.47, strata) * 0.45);
    col = mix(col, C, cover(z - top + max(H * 0.07, 1.5 * uPx)));
    if (face > 0.5) col = C;
#ifdef MAP_BOUNDARIES_INKED
    vec2 q = vec2(u, z) / max(H, 4.0 * uPx);
    float seam = abs(fract(q.y * 3.6 - q.x * 0.53 + noise(vec2(q.x * 1.9, seed)) * 0.61) - 0.5);
    float hatch = abs(fract(q.x * 10.7 + q.y * 7.6 + noise(q * 7.0) * 0.43) - 0.5);
    float pen = smoothstep(0.39, 0.49, hatch) * smoothstep(0.39, 0.74, streak) * smoothstep(0.14, 0.43, q.y);
    col = mix(col, mix(B, vec3(0.20, 0.12, 0.08), 0.51), (pen * 0.61 + smoothstep(0.47, 0.498, seam) * 0.26) * MAP_BOUNDARIES_DETAIL);
#elif defined(MAP_BOUNDARIES_WEATHERED)
    vec2 q = vec2(u, z) / max(H, 4.0 * uPx);
    float fracture = noise(vec2(q.x * 3.8 - q.y * 0.9, q.y * 0.84) + seed);
    float layer = sin(q.y * 21.0 + q.x * 5.1 + fracture * 4.1);
    float lichen = smoothstep(0.57, 0.81, noise(q * 7.8 + seed)) * smoothstep(0.30, 0.79, q.y);
    col *= 0.84 + 0.24 * fracture + layer * 0.17 * MAP_BOUNDARIES_DETAIL;
    col = mix(col, C * vec3(0.64, 0.78, 0.49), lichen * 0.72);
#endif
#endif
  } else {                                               // barrier: glowing, see-through, light running up
#ifdef MAP_BARRIER_SHARDS
    vec2 q = vec2(u / max(H * MAP_BARRIER_SIZE, 2.0 * uPx), z / H * 2.4 - uTime * MAP_BARRIER_SPEED);
    vec2 f = fract(q);
    float shard = step(0.72, f.x + f.y * 0.8) * (1.0 - step(1.28, f.x + f.y));
    float band = mix(0.18, 0.88, shard * (0.55 + 0.45 * hash(floor(q) + seed)));
#else
    float band = 0.5 + 0.5 * sin(u / (H * 0.18) + uTime * 2.0 + z / H * 2.0);
#endif
    a = 0.35 + 0.3 * band * (0.5 + 0.5 * z / H);
    col = mix(A, C, band * 0.6);
    if (face > 0.5) a = 0.6;
  }
#ifdef MAP_BOUNDARIES_INKED
  if (look > 2.5 && look < 5.5 && face < 0.5) {
    // Bond and coping read at normal zoom. The smaller finish marks fade as their courses approach a pixel.
    float course = max(H / (look > 3.5 && look < 4.5 ? 7.0 : 4.4), uPx * 2.0);
    float tier = floor(z / course);
    vec2 q = vec2(u / (course * 1.9) + tier * 0.5, z / course);
    vec2 block = fract(q);
    float seam = min(block.x, 1.0 - block.x);
    float cap = cover(min(z - H * 0.72, H * 0.80 - z));
    float detail = smoothstep(2.3, 6.0, course / max(uPx, 0.001));
    float hatch = step(0.75, fract(q.x * 5.0 + block.y * 1.48));
    float ink = (hatch * (1.0 - smoothstep(0.16, 0.72, block.y)) * 0.38 + (1.0 - smoothstep(0.01, 0.06, seam)) * 0.45) * detail;
    col = mix(col, B * 0.48, ink * MAP_BOUNDARIES_DETAIL);
    col = mix(col, C, cap * step(4.5, look) * 0.36);
  }
#endif
  return vec4(col, a);
}

// A slope (plan 51): an inclined face from its top edge (on the screen: P..Q raised H) to its foot, reaching out R
// toward its low side: w = (out.x R, H + out.y R) from top to foot, a parallelogram; seen if it faces us or runs up
// the screen, or faces away but is gentler than the view (its foot above its top on the screen). Its corners: a cone
// (around its top V, from one outward side to the other). Gullies run down it, strata along it, lit from the
// north-west, its rim grassy (C), scree at its foot.
vec4 slopeColor() {
  float H = vSize.y; float R = max(vExtra.x, uPx); float seed = vInfo.w;
  vec3 A = pal(1.0); vec3 B = pal(2.0); vec3 C = pal(3.0);
  float u; float v; vec2 n; float side;      // along it, down it (0 top, 1 foot), its outward side; cover along it
  float span;                                // its length on the screen from top to foot (anti-aliasing)
  if (vSize.z > 1.5) {
    vec2 r = vMap - (vEdge.xy - vec2(0.0, H));
    // r = rho (R cos t, H + R sin t): (H^2 - R^2) rho^2 - 2 r.y H rho + |r|^2 = 0; the root nearer us
    float a2 = H * H - R * R; float b = -2.0 * r.y * H; float cc = dot(r, r);
    float disc = b * b - 4.0 * a2 * cc;
    if (disc < 0.0) return vec4(0.0);
    float sq = sqrt(disc);
    float r1 = abs(a2) < 1.0e-4 ? cc / max(-b, 1.0e-4) : (-b - sq) / (2.0 * a2);
    float r2 = abs(a2) < 1.0e-4 ? r1 : (-b + sq) / (2.0 * a2);
    vec2 n1 = vEdge.zw; vec2 n2 = vOut; float s12 = n1.x * n2.y - n1.y * n2.x;
    v = -1.0;
    for (int k = 0; k < 2; k++) {
      float rho = k == 0 ? r1 : r2;
      if (rho <= 0.0 || rho > 1.2) continue;
      vec2 dir = vec2(r.x / rho, r.y / rho - H) / R;
      float s1 = n1.x * dir.y - n1.y * dir.x; float s2 = dir.x * n2.y - dir.y * n2.x;
      bool inside = s1 * s12 >= -0.02 && s2 * s12 >= -0.02 && dot(dir, n1 + n2) > 0.0;
      if (inside && (v < 0.0 || dir.y > n.y)) { v = rho; n = dir; }
    }
    if (v < 0.0) return vec4(0.0);
    u = atan(n.y, n.x) * R * 3.0;
    side = 1.0;
    span = length(vec2(n.x * R, H + n.y * R));
  } else {
    vec2 P = vEdge.xy - vec2(0.0, H); vec2 Q = vEdge.zw - vec2(0.0, H);
    n = vOut;
    vec2 w = vec2(n.x * R, H + n.y * R);
    if (n.y < -0.05 && w.y > 0.0) return vec4(0.0);
    vec2 dd = Q - P; float L = max(length(dd), 0.001); vec2 d = dd / L;
    float det = d.x * w.y - d.y * w.x;
    if (abs(det) < 1.0e-3) return vec4(0.0);
    vec2 r = vMap - P;
    u = (r.x * w.y - r.y * w.x) / det;
    v = (d.x * r.y - d.y * r.x) / det;
    side = cover(min(u, L - u));
    u += dot(P, d);
    span = length(w);
  }
  float rim = H * 0.06 + uPx;
  float top = (noise(vec2(u / max(H * 0.4, 3.0 * uPx), seed)) - 0.5) * rim / span;
  float foot = 1.0 + (noise(vec2(u / max(H * 0.3, 3.0 * uPx), seed + 4.0)) - 0.5) * 0.16;
  float a = side * cover((v - top) * span) * cover((foot - v) * span);
  a *= 1.0 - smoothstep(0.72, foot, v);
  if (a < 0.004) return vec4(0.0);
  // gullies and planes down its face
#ifdef MAP_BOUNDARIES_FACETED
  float facet = facetLight(vec2(u / H + v * 0.65, v * 1.45) / MAP_BOUNDARIES_SCALE, seed);
  vec3 col = mix(A, B, clamp(0.27 + 0.28 * v - facet * MAP_BOUNDARIES_CONTRAST, 0.06, 0.88));
#else
  float gully = noise(vec2(u / max(H * 0.18, 2.0 * uPx), v * 1.2 + seed));
  vec3 col = mix(A, B, 0.08 + 0.28 * v + 0.4 * smoothstep(0.5, 0.85, gully));
  float strata = abs(fract(v * 3.2 + noise(vec2(u / (H * 0.8), seed)) * 0.5) - 0.5);
  col = mix(col, B * 0.8, smoothstep(0.42, 0.48, strata) * 0.3);
#endif
  // light from the north-west
  float lit = dot(n, normalize(vec2(-0.55, -0.83)));
  col *= 0.97 + 0.16 * lit;
  col = mix(col, mix(A, C, 0.25) * 1.08, (1.0 - smoothstep(0.0, 0.3, v)) * 0.3);   // its crest, catching the light
  // scree at its foot, its grassy rim, a thin crest line
  col = mix(col, mix(B, A, hash(floor(vec2(u, v * span) / max(2.0 * uPx, H * 0.06)) + seed)), smoothstep(0.75, 1.0, v) * 0.5);
  float grass = 1.0 - cover((v - top) * span - rim * (1.0 + noise(vec2(u / max(H * 0.15, 2.0 * uPx), seed + 9.0))));
  col = mix(col, C, grass);
  col = mix(col, B * 0.5, (1.0 - cover((v - top) * span - uPx * 0.8)) * 0.6);
  return vec4(col, a);
}

// Local maps see the cap of a wall and the full footprint of a ledge in any orientation.
#ifdef MAP_LIGHTING_GRID
vec3 boundaryNormal;
#ifdef MAP_BOUNDARIES_WEATHERED
#ifdef MAP_FLOORING_PAINTED
uniform sampler2D uFloorFinishes;
uniform float uHasFloorFinishes;
#endif

// The wall footprint is a flat cap with shallow coping and a material-specific bond.
vec3 paintedWall(vec2 along, vec2 across, float run, float band, float pixel, float look, vec3 A, vec3 B, vec3 C) {
  bool brick = look > 3.5 && look < 4.5;
  bool metal = look > 17.5;
  bool masonry = look < 5.5;
  float pitch = brick ? 1.03 : masonry ? 1.63 : metal ? 3.28 : 4.8;
  float course = brick ? step(0.0, band) : 0.0;
  float repeat = run / pitch + course * 0.5 + 0.18;
  // Give ashlar varying block lengths and chipped edges. Keep the runs of brick and formed panels straight.
  if (masonry && !brick) repeat += (noise(vec2(run * 0.71, 1.7)) - 0.5) * 0.51 + band * 0.10
    + (noise(vec2(run * 2.3, band * 3.8)) - 0.5) * 0.044;
  float block = floor(repeat + 0.5);
  float crossJoint = (fract(repeat + 0.5) - 0.5) * pitch;
  float longJoint = metal ? abs(band) - 0.31 : band;
  float joint = brick || metal ? min(abs(crossJoint), abs(longJoint)) : abs(crossJoint);
  float gap = brick ? 0.021 : masonry ? 0.025 : 0.012;
  float jointInk = 1.0 - smoothstep(gap, gap + max(0.012, pixel * 0.65), joint);
  float rim = max(0.0, 0.5 - abs(band));

  float variation = hash(vec2(block + 11.2, course + look));
  vec2 q = vec2(run, band);
  float mineral = noise(q * vec2(1.85, 3.8) + variation * 6.0);
  float brush = noise(vec2(run * 3.3 + band * 2.3, band * 10.0) + variation * 4.4);
  float wear = noise(vec2(run * 6.9 - band * 4.1, band * 16.0) + 9.4);
  float detail = 1.0 - smoothstep(0.05, 0.15, pixel);
  float wash = mineral * 0.50 + brush * 0.27 + wear * detail * 0.13;
  vec3 face = mix(A, B, (1.0 - variation) * (masonry ? 0.26 : 0.16));
  face = mix(face, C, smoothstep(0.29, 0.73, wash) * (masonry ? 0.42 : 0.30));
  face = mix(face, B, detail * MAP_BOUNDARIES_DETAIL * smoothstep(0.57, 0.85, wear) * (masonry ? 0.15 : 0.07));
#ifdef MAP_FLOORING_PAINTED
  if (uHasFloorFinishes > 0.5) {
    vec2 slot = masonry ? vec2(brick ? 3.0 : 2.0, 2.0) : vec2(metal ? 1.0 : 0.0, 3.0);
    vec2 position = vec2(crossJoint / pitch + 0.5, band + 0.5);
    vec2 offset = vec2(variation, fract(variation * 3.27)) * 0.28;
    vec2 uv = (slot * 512.0 + 16.5 + (position * 0.69 + offset) * 479.0) / 2048.0;
    vec3 pigment = texture2D(uFloorFinishes, uv).rgb;
    float tone = dot(pigment, vec3(0.299, 0.587, 0.114));
    face *= 1.0 + (tone - 0.52) * detail * (masonry ? 0.45 : 0.25);
    face += (pigment - tone) * detail * 0.16;
  }
#endif
  if (metal) face = mix(face, C, smoothstep(0.34, 0.44, abs(band)) * 0.29);
  float bevel = smoothstep(gap, gap + 0.032, joint) * (1.0 - smoothstep(gap + 0.038, gap + 0.12, joint));
  face = mix(face, C, bevel * (0.10 + brush * 0.24));
  face = mix(face, mix(B, A, 0.20), jointInk * (masonry ? 0.91 : 0.74));
  float contour = 1.0 - smoothstep(0.008, 0.05 + pixel * 0.42, rim);
  face = mix(face, B, contour * 0.68);

  // Vary the inset stroke on each lip. It picks up the cap's pigment and breaks at worn spots and mortar.
  float chip = noise(vec2(run * 3.9, sign(band) * 2.7 + 8.4));
  float inset = 0.14 + (chip - 0.5) * 0.15 + (wear - 0.5) * 0.036;
  float stroke = 1.0 - smoothstep(0.012, 0.039 + pixel * 0.40, abs(rim - inset));
  float continuity = smoothstep(0.25, 0.70, chip * 0.57 + mineral * 0.43);
  float edgeInk = stroke * (0.22 + 0.78 * continuity) * (1.0 - jointInk);
  face = mix(face, mix(B, face, 0.17), edgeInk * (masonry ? 0.68 : 0.39));

  // Mortar, panel grooves and the lip carry relief. The painted wear has no slope.
  float lipSlope = sign(band) * bevelSlope(rim, 0.005, 0.14) * 0.32;
  float depth = (masonry ? 0.37 : 0.21) * (1.0 - smoothstep(0.075, 0.22, pixel));
  float alongSlope = -sign(crossJoint) * bevelSlope(abs(crossJoint), gap * 0.65, gap + 0.13) * depth;
  float acrossSlope = 0.0;
  if (brick || metal) {
    acrossSlope = -sign(longJoint) * bevelSlope(abs(longJoint), gap * 0.65, gap + 0.13) * depth;
    if (metal) acrossSlope *= sign(band);
  }
  boundaryNormal = normalize(vec3(along * alongSlope + across * (acrossSlope + lipSlope), 1.0));
  return face;
}

// The leaf and pane have their own narrow, centered footprints inside the jambs.
vec4 paintedOpening(float u, float band, float span, float width, bool window, vec3 A, vec3 B, vec3 C) {
  float end = min(u, span - u);
  float rim = (0.5 - abs(band)) * width;
  float alpha = cover(min(rim, end + uPx * 0.48));
  if (alpha < 0.004) return vec4(0.0);
  vec2 p = vec2(u / span, band);
  bool oak = vExtra.y < 5.5;
  bool armor = vExtra.y > 17.5;
  float trim = 1.0 - smoothstep(width * 0.13, width * 0.26, rim);
  vec3 seam = mix(A, B, 0.38) * 0.52;
  if (window) {
    float panes = oak ? 2.0 : 3.0;
    float joints = armor ? end : abs(fract(p.x * panes + 0.5) - 0.5) * span / panes;
    float frame = max(trim, cover(width * 0.07 - joints));
    float glint = cover((0.11 - abs(p.y + 0.13 + 0.14 * sin(p.x * 9.0))) * width);
    float wash = noise(p * vec2(6.7, 3.4));
    vec3 pane = mix(B * (0.78 + wash * 0.26), C, glint * 0.70);
    vec3 border = mix(seam, mix(A, C, 0.42), smoothstep(0.0, width * 0.15, rim));
    return vec4(mix(pane, border, frame), alpha * mix(0.78, 1.0, frame));
  }

  float grain = noise(p * vec2(oak ? 3.7 : 6.1, oak ? 8.8 : 3.4));
  float grainInk = noise(vec2(p.x * 2.7, p.y * 21.3 + grain * 1.4));
  vec3 panel = B * (0.88 + grain * 0.23 + (grainInk - 0.5) * (oak ? 0.23 : 0.07));
  float lip = (1.0 - smoothstep(width * 0.05, width * 0.23, rim)) * smoothstep(0.0, width * 0.08, rim);
  panel = mix(panel, C, lip * (armor ? 0.53 : 0.29));
  float latch = cover(width * 0.16 - length(vec2((p.x - 0.84) * span, (p.y - 0.12) * width)));
  float hinge = cover(width * 0.11 - abs(u - span * 0.10)) * cover((0.36 - abs(band)) * width);
  if (armor) hinge = max(hinge, cover(width * 0.085 - abs(u - span * 0.5)));
  panel = mix(panel, seam, max(trim * 0.49, hinge * 0.79));
  return vec4(mix(panel, C, latch * 0.88), alpha);
}
#endif
#endif
vec4 planBoundary(vec2 P, vec2 d, float L, float width, float look, vec3 A, vec3 B, vec3 C) {
  vec2 r = vMap - P;
  float u = dot(r, d);
  float end = max(0.0, max(-u, u - L));
  float x = u + dot(P, d);
  float distanceToEdge = dot(r, vOut);
  float seed = vInfo.w;
  bool strict = vSize.w > 0.5;
  if (vSize.z > 3.5) {
    float reach = max(vExtra.x, width);
    bool corner = vSize.z > 4.5;
    float band = (corner ? length(r) : distanceToEdge) / reach;
    float world = dot(vMap, vec2(0.81, 0.63)) / reach;
    vec2 p = vMap / reach;
    float grit = noise(p * 15.0 + seed);
    float lip = (noise(p * 4.7) - 0.5) * 0.24;
    float toe = 0.84 + noise(p * 4.0 + 5.0) * 0.17;
    float endRound = length(vec2(max(0.0, band), end / reach * 1.25));
    if (corner) endRound = band;
    float alpha = cover((band - lip + 0.09) * reach) * cover((toe - endRound) * reach);
    alpha *= 1.0 - smoothstep(0.75, toe + 0.07, endRound);
    if (strict) {
      alpha *= cover((1.0 - band) * reach);
      if (!corner) alpha *= cover(min(min(u, L - u), distanceToEdge));
    }
    if (corner) {
      vec2 n1 = vEdge.zw; vec2 n2 = vOut;
      float signOfTurn = sign(n1.x * n2.y - n1.y * n2.x);
      float sector = min((n1.x * r.y - n1.y * r.x) * signOfTurn, (r.x * n2.y - r.y * n2.x) * signOfTurn);
      alpha *= cover(sector + uPx * 0.5);
    } else {
      if (mod(vExtra.y, 2.0) > 0.5) alpha *= cover(u + uPx * 0.5);
      if (vExtra.y > 1.5) alpha *= cover(L - u + uPx * 0.5);
    }
    if (alpha < 0.003) return vec4(0.0);
    float warped = world * 1.4 + band * 0.37 + sin(band * 5.7 + seed) * 0.18 + (grit - 0.5) * 0.09;
    float joint = abs(fract(warped) - 0.5);
    float stone = hash(vec2(floor(warped - 0.5), seed));
    float strata = abs(fract(band * (2.3 + stone * 1.1) + sin(world * 3.8 + stone) * 0.19) - 0.5);
    float pen = 1.0 - smoothstep(0.018, 0.046 + uPx / reach, min(joint, strata * 1.24));
    vec3 color = mix(A, B, clamp(band * 0.42 + stone * 0.31 + grit * 0.13, 0.0, 1.0));
    float bevel = smoothstep(0.035, 0.12, joint) * (1.0 - smoothstep(0.13, 0.26, joint));
    color = mix(color, mix(A, vec3(1.0), 0.23), bevel * (0.40 - band * 0.16));
    color = mix(color, B * 0.49, pen * (0.36 + 0.43 * smoothstep(0.13, 0.65, band)));
    float turf = (1.0 - smoothstep(lip + 0.065, lip + 0.20, band)) * (0.60 + grit * 0.32);
    color = mix(color, C, turf);
    color = mix(color, B * 0.54, (1.0 - smoothstep(0.012, 0.038 + uPx / reach, abs(band - lip - 0.115))) * 0.74);
    return vec4(color, alpha);
  }
  float post = strict ? width : max(width, uPx * 3.0);
  float f = x / post;
  float ridge = distanceToEdge / post;
  float edge = 0.50;
  if (look > 5.5 && look < 6.5) edge += (noise(vMap / post * 3.4) - 0.5) * 0.38;
  float perimeter = length(vec2(ridge, end / post)) - edge;
  float alpha = cover(-perimeter * post);
  if (strict) alpha *= cover(width * 0.5 - abs(distanceToEdge));
  if (vInfo.z > 0.0 && noise(vec2(f * 0.7, seed)) < vInfo.z) return vec4(0.0);
  float seam = fract(f + floor((ridge + 0.5) * 2.0) * 0.47) - 0.5;
  float postSeam = fract(f * 1.55) - 0.5;
#ifdef MAP_LIGHTING_GRID
#ifdef MAP_BOUNDARIES_WEATHERED
  if (strict && vExtra.y > 0.5 && look > 14.5 && look < 16.5) {
    float lip = sign(ridge) * bevelSlope(0.5 - abs(ridge), 0.015, 0.24) * 0.22;
    boundaryNormal = normalize(vec3(vOut * lip, 1.0));
    return paintedOpening(u, ridge, L, post, look > 15.5, A, B, C);
  }
  bool jamb = look > 18.5;
  float material = jamb ? vExtra.y : look;
  if (strict && ((material > 2.5 && material < 5.5) || (material > 13.5 && material < 14.5) || material > 17.5)) {
    // Straight runs use the same orientation and pattern phase even when an edge's endpoints are reversed.
    float direction = abs(d.x) > abs(d.y) ? sign(d.x) : sign(d.y);
    vec2 axis = d * direction;
    vec2 side = vec2(-axis.y, axis.x);
    vec3 pigment = jamb ? mix(A, C, 0.28) : C;
    vec3 mortar = jamb ? A * 0.51 : B;
    vec3 color = paintedWall(axis, side, dot(vMap, axis) / post, dot(r, side) / post, uPx / post, material, A, mortar, pigment);
    if (jamb) {
      float face = min(u, L - u);
      float recess = 1.0 - smoothstep(0.0, post * 0.16, face);
      color = mix(color, mortar, recess * 0.51);
      alpha *= cover(face + uPx * 0.27);
    }
    return vec4(color, alpha);
  }
#endif
  bool portal = look > 14.5 && look < 17.5;
  if (portal) {
    float lip = bevelSlope(0.5 - abs(ridge), 0.005, 0.14);
    float inset = bevelSlope(abs(abs(ridge) - 0.38), 0.01, 0.12);
    float slope = sign(ridge) * (lip * 0.30 - sign(abs(ridge) - 0.38) * inset * 0.20);
    boundaryNormal = normalize(vec3(vOut * slope, 1.0));
  } else {
    float joint = look < 2.5 ? postSeam : seam;
    float rim = clamp(ridge * 2.0, -1.0, 1.0);
    float jointSlope = -sign(joint) * bevelSlope(abs(joint), 0.02, 0.18) * 1.35;
    float detail = smoothstep(0.8, 2.2, post * 0.16 / max(uPx, 0.001));
    boundaryNormal = normalize(vec3(vOut * (1.85 * rim * abs(rim)) + d * jointSlope * detail, 1.0));
  }
#endif
  float stone = hash(vec2(floor(f), seed));
  vec3 color = mix(A, C, max(0.0, 0.32 - ridge * 0.51));
  if (look > 14.5 && look < 17.5) {
    float aperture = look > 16.5 ? 1.0 : smoothstep(0.11, 0.16, min(u, L - u) / L);
    float join = abs(fract(u / post * 2.3) - 0.5);
    float grain = noise(vec2(f * 6.1, ridge * 13.0));
    vec3 inset = B * (0.84 + grain * 0.26);
    if (look > 15.5 && look < 16.5) {
      inset = mix(inset, C, 1.0 - smoothstep(0.16, 0.29, abs(ridge)));
      inset *= 0.75 + smoothstep(0.03, 0.11, join) * 0.25;
    }
    color = mix(color, inset, aperture * (1.0 - smoothstep(0.23, 0.39, abs(ridge))));
    color = mix(color, C, aperture * (1.0 - smoothstep(0.025, 0.073, abs(abs(ridge) - 0.39))) * 0.45);
  } else if (look > 11.5) {
    vec4 finish = modernBoundary(look, 1.0, x, distanceToEdge, post * 2.0, A, B, C);
    color = finish.rgb;
    alpha *= finish.a;
  } else if (look < 2.5) {
    float knot = length(vec2(postSeam, ridge * 1.05));
    float peg = 1.0 - smoothstep(0.24, 0.47, knot);
    color = mix(B, mix(A, C, peg * 0.30), max(peg, 0.62 - abs(ridge) * 2.0));
    if (look < 1.5) alpha *= max(peg, 1.0 - smoothstep(0.04, 0.18, abs(ridge)));
  } else {
    float mortar = abs(seam);
    color *= 0.86 + stone * 0.19;
    color = mix(color, B, (1.0 - smoothstep(0.025, 0.085 + uPx / post, mortar)) * 0.71);
    if (strict) {
      float grain = noise(vec2(f * 3.2, ridge * 6.5) + 11.0);
      color *= 0.84 + grain * 0.29;
      color = mix(color, C, smoothstep(0.35, 0.48, -ridge) * (0.19 + grain * 0.27));
    }
    if (look > 7.5 && look < 8.5) color = mix(B, C, (1.0 - smoothstep(0.05, 0.28, abs(ridge))) * 0.88);
  }
  color = mix(color, B * 0.48, (1.0 - smoothstep(0.0, 0.12 + uPx / post, abs(perimeter))) * 0.78);
  return vec4(color, alpha);
}

vec4 boxColor() {
  if (vSize.z < 2.5 && vInfo.y > 8.5 && vInfo.y < 9.5) return slopeColor();
  vec2 P = vEdge.xy; vec2 Q = vEdge.zw;
  float t = vSize.w > 0.5 ? vSize.x : max(vSize.x, uPx * 1.2); float H = vSize.y; bool cliff = vSize.z > 0.5;
  float look = vInfo.y; float gaps = vInfo.z;
  vec2 dd = Q - P; float L = max(length(dd), 0.001); vec2 d = dd / L;
  vec2 nn = vec2(-d.y, d.x); if (nn.y < 0.0) nn = -nn;     // the side toward us
  float u0 = dot(P, d);                                    // along the line from the map's origin: patterns run on
  vec3 A = pal(1.0); vec3 B = pal(2.0); vec3 C = pal(3.0);
  if (vSize.z > 2.5) return planBoundary(P, d, L, t, look, A, B, C);
  if (look > 9.5 && look < 10.5) return fissureColor(P, d, nn, L, t, A, B, C);
#if defined(MAP_BOUNDARIES_FACETED) || defined(MAP_BOUNDARIES_WEATHERED)
  if ((look > 2.5 && look < 5.5) || (look > 6.5 && look < 7.5))
    return profiledBoundary(P, d, nn, L, t, H, look, gaps, A, B, C);
#elif defined(MAP_BOUNDARIES_INKED)
  if (look > 4.5 && look < 5.5)
    return profiledBoundary(P, d, nn, L, t, H, look, gaps, A, B, C);
#endif
  vec2 s = vMap;
  // the top: this point, H below, inside the foot
  vec2 tp = s + vec2(0.0, H) - P;
  float tu = dot(tp, d); float tw = dot(tp, nn);
  float topCov = cover(min(tu, L - tu)) * cover(t * 0.5 - abs(tw));
  // the face toward us: the foot's side nearest us, raised
  float fu = -1.0; float fz = -1.0; float frontCov = 0.0;
  if (abs(d.x) > 0.02) {
    vec2 F = P + nn * t * 0.5;
    fu = (s.x - F.x) / d.x;
    fz = (F.y + d.y * fu) - s.y;
    frontCov = cover(min(fu, L - fu)) * cover(min(fz, H - fz));
    if (cliff && vOut.y < 0.1) frontCov = 0.0;            // a cliff's face only where it looks toward us
  }
  // its southern end: across the foot, raised
  float cu = -1.0; float cz = -1.0; float capCov = 0.0;
  if (abs(nn.x) > 0.02 && !cliff) {
    vec2 E = (Q.y > P.y ? Q : P) - nn * t * 0.5;
    cu = (s.x - E.x) / nn.x;
    cz = (E.y + nn.y * cu) - s.y;
    capCov = cover(min(cu, t - cu)) * cover(min(cz, H - cz));
  }
  if (topCov + frontCov + capCov < 0.001) return vec4(0.0);
  if (look > 11.5) {
    // Evaluate the visible face once. Direct3D otherwise inlines the material for every side of the box.
    bool front = frontCov >= capCov;
    float side = front ? frontCov : capCov;
    bool top = topCov > side;
    float along = top ? tu + u0 : front ? fu + u0 : cu;
    float height = top ? tw : front ? fz : cz;
    vec4 material = modernBoundary(look, top ? 1.0 : 0.0, along, height, H, A, B, C);
    float shade = top ? 1.0 : front ? 0.86 : 0.72;
    return vec4(material.rgb * shade, material.a * max(topCov, side));
  }
  // broken (ruined walls): missing pieces along it
  float along = (topCov > 0.5 ? tu : fu > -0.5 ? fu : 0.0) + u0;
  if (gaps > 0.0 && noise(vec2(along / max(H * 1.4, 1.0), vInfo.w * 31.0)) < gaps) return vec4(0.0);
  vec4 result = vec4(0.0);
  if (capCov > 0.0) {
    vec4 f = face(look, 0.0, cu, cz, H, A, B, C);
    result = vec4(f.rgb * 0.72, f.a * capCov);
  }
  if (frontCov > 0.0) {
    vec4 f = face(look, 0.0, fu + u0, fz, H, A, B, C);
    vec3 fc = f.rgb * 0.86;
    // an outline along its top (none along its foot: it stands in the ground; none at its ends: it runs on)
    float edge = 1.0 - cover(H - fz - uPx * 0.6);
#ifdef MAP_BOUNDARIES_FACETED
    if (look < 5.5) fc *= 1.0 + 0.26 * edge;
#else
    if (look < 6.5) fc = mix(fc, B * 0.45, edge * 0.8);
#endif
    vec4 fr = vec4(fc, f.a * frontCov);
    result = vec4(mix(result.rgb, fr.rgb, fr.a), max(result.a, fr.a));
  }
  if (topCov > 0.0) {
    vec4 f = face(look, 1.0, tu + u0, tw, H, A, B, C);
    vec3 tc = f.rgb;
#ifdef MAP_BOUNDARIES_FACETED
    tc *= mix(1.19, 1.01, smoothstep(-t * 0.35, t * 0.30, tw));
#else
    tc = mix(tc, B * 0.45, (1.0 - cover(t * 0.5 - abs(tw) - uPx * 0.5)) * 0.6);
#endif
    vec4 tr = vec4(tc, f.a * topCov);
    result = vec4(mix(result.rgb, tr.rgb, tr.a), max(result.a, tr.a));
  }
  return result;
}

// A river's waterfall (plan 50): the river's own look where it crosses a boundary, the same over any boundary (water:
// A the water, B its edge, C its streaks; lava: A molten, B crust, C bright). A curtain from its lip to its foot (mode
// 0: down a cliff's face, below the edge; 1: from a wall's top to the edge), widening as it falls and swaying a little,
// streaks running down, a pool of foam at its foot; mode 2 (the drop isn't seen from here): white water across the river.
vec4 fallColor() {
  vec2 P = vEdge.xy; vec2 d = vEdge.zw;
  float hw = max(vSize.x, uPx); float mode = vSize.z;
  bool lava = vInfo.y > 0.5; float seed = vInfo.z; float cascade = vInfo.w;   // down a slope: more white water
  vec3 A = pal(1.0); vec3 B = pal(2.0); vec3 C = pal(3.0);
  vec3 foam = lava ? mix(C, vec3(1.0, 0.93, 0.7), 0.35) : mix(mix(C, vec3(1.0), 0.65), A, 0.1);
  vec2 s = vMap - P;
  float t = uTime;
  vec2 w = vExtra;
  float det = d.x * w.y - d.y * w.x;
  if (mode > 1.5 || abs(det) < 1.0e-3) {
    vec2 nn = vec2(-d.y, d.x);
    float u = dot(s, d) / hw; float v = dot(s, nn) / hw;
#ifdef MAP_WATERFALL_SHEETS
    vec2 q = vec2(u * 3.0 + v, v * 3.0 - t * MAP_WATERFALL_SPEED);
    float shard = step(0.8, fract(q.x) + fract(q.y));
    float shape = 1.02 - max(abs(u) * 0.7, abs(v) + abs(u) * 0.22);
    return vec4(mix(A, foam, (0.18 + 0.8 * shard) * MAP_WATERFALL_FOAM), smoothstep(0.0, 0.2, shape) * 0.92);
#else
    float churn = noise(vec2(u * 2.2 + seed, v * 3.0 - t * 2.4)) * 0.6 + noise(vec2(u * 5.0 - seed, v * 6.0 + t * 3.1)) * 0.4;
    float shape = 1.0 - length(vec2(u / 1.35, v / 0.8)) + (churn - 0.5) * 0.55;
    return vec4(mix(A, foam, smoothstep(0.35, 0.7, churn)), smoothstep(0.0, 0.2, shape) * 0.92);
#endif
  }
  // the curtain: u along the edge (across the fall), z down from its lip (along w, from the lip to the foot)
  float H = max(length(w), uPx);
  vec2 r = s + (mode > 0.5 && mode < 1.5 ? vec2(0.0, vSize.y) : vec2(0.0));
  float u = (r.x * w.y - r.y * w.x) / det;
  float z = (d.x * r.y - d.y * r.x) / det * H;
  float v = clamp(z / H, 0.0, 1.0);
#ifdef MAP_WATERFALL_SHEETS
  float uu = u;
  float width = hw * (0.81 + 0.43 * v);
  vec2 q = vec2(uu / max(hw * MAP_WATERFALL_WIDTH, 2.0 * uPx), z / max(hw * 1.15, 3.0 * uPx) - t * MAP_WATERFALL_SPEED);
  float band = hash(vec2(floor(q.x), seed));
  float shard = step(0.89, fract(q.y + band) + fract(q.x) * 0.57);
  float sn = 0.33 + 0.21 * band + 0.36 * shard;
#else
  float uu = u - sin(v * 3.14159) * hw * 0.35 * (fract(seed * 7.13) - 0.5);       // a slight sway
  float width = hw * (0.8 + 0.45 * v) + (noise(vec2(z / max(hw * 0.8, 2.0 * uPx) - t * 1.5, seed)) - 0.5) * hw * 0.25;
  float sn = noise(vec2(uu / max(hw * 0.16, 1.5 * uPx) + seed * 3.0, z / max(hw * 1.4, 3.0 * uPx) - t * 2.6));
#endif
  float ac = cover(width - abs(uu)) * cover(z) * cover(H - z) * 0.94;
  float rim = abs(uu) / max(width, 0.001);
  vec3 col;
  if (lava) {
    col = mix(B, A, smoothstep(0.25, 0.6, sn));
    col = mix(col, C, smoothstep(0.75, 0.95, sn) * 0.8);
    col = mix(col, B * 0.8, smoothstep(0.7, 1.0, rim) * 0.6);
  } else {
    col = mix(A, mix(A, B, 0.35), smoothstep(0.6, 1.0, rim));
#ifdef MAP_WATERFALL_SHEETS
    col = mix(col, foam, sn * MAP_WATERFALL_FOAM * (0.68 + 0.32 * v));
#else
    col = mix(col, foam, smoothstep(0.5 - 0.25 * cascade, 0.85, sn) * (0.55 + 0.35 * v + 0.2 * cascade));
#endif
  }
  col = mix(col, foam, (1.0 - smoothstep(0.0, max(hw * 0.35, 2.0 * uPx), z)) * 0.6);   // the lip, catching the light
  // the pool at its foot: foam churning, wider than the fall
  float fz = (z - H) / hw;
#ifdef MAP_WATERFALL_SHEETS
  vec2 spray = vec2(uu / hw * 2.3 + fz, fz * 3.4 - t * MAP_WATERFALL_SPEED * 0.8);
  float churn = (0.25 + 0.75 * step(0.88, fract(spray.x) + fract(spray.y))) * MAP_WATERFALL_FOAM;
  float pool = 0.91 - max(abs(uu) / (hw * 1.65), abs(fz) + abs(uu) / (hw * 3.75));
#else
  float churn = noise(vec2(uu / max(hw * 0.35, 2.0 * uPx) + seed, fz * 1.8 - t * 1.2)) * 0.6
              + noise(vec2(uu / max(hw * 0.15, 1.5 * uPx) - seed, fz * 3.0 + t * 1.7)) * 0.4;
  float pool = 1.0 - length(vec2(uu / (hw * 1.75), fz / 0.8)) + (churn - 0.5) * 0.6;
#endif
  float ap = smoothstep(0.0, 0.25, pool) * 0.9;
  vec3 pc = lava ? mix(A, C, smoothstep(0.4, 0.8, churn)) : mix(A, foam, smoothstep(0.3, 0.6, churn));
  // the pool over the curtain
  float a = ap + ac * (1.0 - ap);
  return vec4((pc * ap + col * ac * (1.0 - ap)) / max(a, 0.001), a);
}

// A particle's colour and cover (vCorner: its quad, y up)
vec4 particleColor() {
  vec2 p = vCorner - 0.5;
  float shape = vSize.x;
  float r = length(p) * 2.0;
  vec3 col = vInfo.x < 0.5 ? vec3(1.0, 0.55, 0.18) : pal(vInfo.y);   // (no entry: a plain fire's orange)
  float a = 0.0;
#ifdef MAP_PARTICLES_FACETED
  if (shape < 6.5) {
    vec4 faceted = facetedParticle(p, shape, col, pal(2.0), vInfo.x < 0.5 ? vec3(1.0, 0.79, 0.34) : pal(3.0));
    a = faceted.a;
    col = faceted.rgb;
  } else
#endif
  if (shape < 1.5) {                                     // glow: a bright core, a soft halo
    a = exp(-r * r * 10.0) * 0.9 + exp(-r * r * 3.0) * 0.3;
    col = mix(col, vec3(1.0), exp(-r * r * 40.0) * 0.7);
  } else if (shape < 2.5) {                              // puff: soft and ragged, shaded below (mist, smoke, steam)
    float nz = noise(p * 4.0 + vInfo.w * 1.7) + 0.5 * noise(p * 9.0 - vInfo.w);
    a = 1.0 - smoothstep(0.15, 1.0, r + (nz - 0.75) * 0.6);
    a *= a;
    col = mix(pal(2.0), col, smoothstep(-0.45, 0.25, p.y));
  } else if (shape < 3.5) {                              // spark: a hot point, a short trail below (embers)
    float trail = exp(-p.x * p.x * 180.0) * smoothstep(-0.5, -0.05, p.y) * (1.0 - smoothstep(-0.05, 0.05, p.y)) * 0.6;
    a = max(exp(-r * r * 10.0), trail);
    col = mix(col, pal(3.0), exp(-r * r * 30.0));
  } else if (shape < 4.5) {                              // leaf: a pointed oval and its vein
    float w = 0.3 * (1.0 - 4.0 * p.y * p.y);
    a = smoothstep(0.0, 0.07, w - abs(p.x));
    col = mix(col, pal(2.0), (1.0 - smoothstep(0.0, 0.05, abs(p.x))) * 0.6 + smoothstep(0.0, 0.4, -p.x) * 0.2);
  } else if (shape < 5.5) {                              // bubble: a thin ring, a highlight
    a = smoothstep(0.6, 0.75, r) * (1.0 - smoothstep(0.86, 1.0, r)) * 0.85 + 0.12 * (1.0 - smoothstep(0.0, 0.8, r));
    vec2 h = p - vec2(-0.16, 0.16);
    float hl = exp(-dot(h, h) * 250.0);
    a = max(a, hl);
    col = mix(col, pal(3.0), hl);
  } else if (shape < 6.5) {                              // mote: a soft point with a four-pointed twinkle
    float star = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 5.0);
    a = max(exp(-r * r * 14.0), star * 0.7);
    col = mix(col, pal(3.0), exp(-r * r * 40.0));
  } else {                                               // flame (plan 53): a tongue of fire licking up, flickering
#ifdef MAP_FLAME_FACETED
    vec4 faceted = facetedFlame(p, col, uTime, vInfo.w);
    a = faceted.a;
    col = faceted.rgb;
#else
    float yy = p.y + 0.5;                                // 0 its foot .. 1 its top
    float t = uTime;
    float sway = (noise(vec2(yy * 2.5 - t * 4.0, vInfo.w)) - 0.5) * 0.3 * yy;
    float x = p.x - sway;
    float wdt = 0.34 * pow(max(1.0 - yy, 0.0), 0.75) * smoothstep(-0.05, 0.16, yy);
    float tongue = noise(vec2(x * 7.0 + vInfo.w * 3.0, yy * 3.5 - t * 6.5)) * 0.7 + noise(vec2(x * 15.0 - vInfo.w, yy * 7.0 - t * 9.0)) * 0.3;
    float edge = wdt * (0.6 + 0.8 * tongue) - abs(x) - smoothstep(0.55, 1.0, yy) * 0.08 * (1.0 - tongue);
    a = smoothstep(0.0, 0.025, edge);
    float heat = clamp(edge / max(wdt, 0.001), 0.0, 1.0) * (1.0 - yy * 0.75);
    col = mix(col * vec3(0.9, 0.42, 0.22), col, smoothstep(0.05, 0.3, heat));      // a redder edge
    col = mix(col, vec3(1.0, 0.93, 0.62), smoothstep(0.35, 0.8, heat));            // its yellow-white heart
#endif
  }
  float tw = vInfo.z;
  if (tw > 0.0) a *= uTime > 0.0 ? 1.0 - tw + tw * max(0.0, sin(uTime * 2.4 + vInfo.w * 7.0)) : 1.0 - tw * 0.3;
  a *= vSize.y;
  if (vSize.w > 0.5) a *= uNight;
  return vec4(col, clamp(a, 0.0, 1.0));
}

void main() {
  // (the cover pass: glows and particles cover nothing)
  if (uEmitPass > 1.5 && ((vType > 0.5 && vType < 1.5) || (vType > 2.5 && vType < 3.5))) discard;
  vec4 col = vec4(0.0);    // premultiplied
  float emit = 0.0;        // how much it lights itself (the bloom's light: the alpha pass, plan 53)
  if (vType > 3.5) {
    vec4 f = fallColor();
    if (f.a < 0.004) discard;
    bool lava = vInfo.y > 0.5;                           // lava lights itself
    vec3 tint = lava ? mix(uLight, vec3(1.0 + 0.3 * uNight), uEmission) : uLight;
    col = vec4(f.rgb * tint * f.a, f.a);
    emit = lava ? f.a * 0.8 * uEmission : 0.0;
  } else if (vType > 2.5) {
    vec4 pc = particleColor();
    if (pc.a < 0.004) discard;
    bool lit = vSize.z > 0.5;                            // it lights itself: brighter at night, adding light
    bool solid = vSize.x > 6.5;                          // (a flame covers what's behind it)
    float light = lit ? uEmission : 0.0;
    float opacity = lit && vSize.x < 1.5 ? light : 1.0;   // a light-only halo disappears with its emitter
    vec3 c = pc.rgb * mix(uLight, vec3(1.0 + 0.25 * uNight), light);
    col = vec4(c * pc.a, pc.a * (solid ? 1.0 : 1.0 - light * 0.4)) * opacity;
    emit = pc.a * light;
  } else if (vType > 1.5) {
#ifdef MAP_LIGHTING_GRID
    boundaryNormal = vec3(0.0, 0.0, 1.0);
#endif
    vec4 b = boxColor();
    if (b.a < 0.004) discard;
    vec3 c = b.rgb * uLight;
#ifdef MAP_LIGHTING_GRID
    vec3 capLight = gridLighting(vMap, boundaryNormal, vSize.y / uLightGrid.z);
    c = c * ambientDiffuse(boundaryNormal) + b.rgb * capLight * mix(0.72, 1.32, uNight);
#endif
    float look = vInfo.y;
    bool barrier = look > 7.5 && look < 8.5;             // the barrier lights itself
    if (barrier) c += b.rgb * 0.6 * uNight * uEmission;
    col = vec4(c * b.a, b.a);
    emit = barrier ? b.a * 0.6 * uEmission : 0.0;
  } else if (vType > 0.5) {
#ifdef MAP_PARTICLES_FACETED
    vec2 p = abs(vCorner - 0.5);
    float r = (p.x + p.y) * 2.0;
#else
    float r = length(vCorner - 0.5) * 2.0;
#endif
    float blink = uTime > 0.0 ? 0.35 + 0.65 * max(0.0, sin(uTime * 2.2 + vPhase * 7.0)) : 0.8;
    float a = (1.0 - smoothstep(0.0, 1.0, r)) * (1.0 - smoothstep(0.0, 1.0, r)) * uNight * blink;
    col = vec4(uGlowColor * a, a * 0.6);
    emit = a;
  } else {
    vec4 day = texture2D(uAtlas, vUV);
    col = vec4(day.rgb * uLight, day.a);
#ifdef MAP_LIGHTING_GRID
    vec3 normal = texture2D(uNormalAtlas, vUV).rgb * 2.0 - 1.0;
    normal.x *= vSize.y;
    float ca = cos(vSize.x); float sa = sin(vSize.x);
    normal.xy = vec2(ca * normal.x - sa * normal.y, sa * normal.x + ca * normal.y);
    normal = normalize(normal);
    vec3 localLight = gridLighting(vMap, normal, vSize.z);
    col.rgb = col.rgb * ambientDiffuse(normal) + day.rgb * localLight * mix(0.69, 1.33, uNight);
#endif
    // Night lights (windows, lanterns) and the cutout's own glow overlay.
    if (mod(vNight, 2.0) > 0.5 && uNight > 0.0) {
      vec4 lit = texture2D(uNightAtlas, vUV);
      col.rgb = col.rgb * (1.0 - lit.a * uNight) + lit.rgb * uNight;
      col.a = max(col.a, lit.a * uNight);
      emit = lit.a * uNight;
    }
    if (vNight > 1.5) {
      vec4 g = texture2D(uGlowAtlas, vUV) * uEmission;
      col.rgb = col.rgb * (1.0 - g.a) + g.rgb;
      col.a = max(col.a, g.a);
      emit = max(emit, g.a);
    }
    if (vInfo.x > 0.0) {
      // organic sprites fade into the ground at their foot, along a noisy edge
      float foot = 1.0 - vInfo.y;
      float f = vInfo.x;
      float nz = noise(vec2(vCorner.x * 9.0 + vInfo.w * 5.0, 0.5)) * 0.65 + noise(vec2(vCorner.x * 31.0, vInfo.w * 3.0)) * 0.35;
      float k = smoothstep(foot - f * 0.1, foot + f, vCorner.y - (nz - 0.5) * f * 1.1);
      col *= k;
      emit *= k;
    }
    col *= vSize.w;
    emit *= vSize.w;
  }
  if (uEmitPass > 1.5) {
    // the cover (plan 87): how much it covers, and how high its surface stands here
    float a = col.a;
    if (a < 0.004) discard;
    float rise = 0.0;
    if (vType > 3.5) rise = 0.0;
    else if (vType > 1.5) rise = vSize.y;
    else if (uCoverLocal > 0.5) rise = (vSize.z > 0.0 ? vSize.z : 0.8) * uCoverTile;
    else rise = max(0.0, vCorner.y - 1.0 + vInfo.y) * vExtra.x;
    gl_FragColor = vec4(a, a * clamp(rise / uRiseMax, 0.0, 1.0), 0.0, a);
    return;
  }
  if (uEmitPass > 0.5) {
    if (emit < 0.004) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, emit);
    return;
  }
  gl_FragColor = col;
}
`
