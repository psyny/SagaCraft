/**
 * Action effects (plan 141): the drawing of each kind of layer, a small fragment shader each (the server's list:
 * backend domain/action_effects.py LAYERS). A layer is drawn in a box around a character's card, its light added to
 * what is under it; every number comes in as a share (0..1) of what its setting allows, drawn anew for each play.
 *
 * Kept small on purpose: Direct3D unrolls every loop here (none reads a texture), so the particle loops stay short.
 */
import { NOISE } from '../gl'

/** How far past the card a layer may draw (1: the card itself). */
export const MARGIN = 1.5

const COMMON = `
uniform vec2 u_origin;   // the box's corner, in canvas pixels
uniform vec2 u_card;     // the card's size, in canvas pixels
uniform float u_p;       // how far through its time the layer is, 0..1
uniform float u_env;     // its fade in and out
uniform float u_seed;
uniform float u_solid;   // 0: its light is added; 1: it covers what is under it
uniform vec3 u_color;
uniform vec4 u_v;        // intensity, size, speed, chaos
uniform vec4 u_w;        // amount, width, direction, -
const float MARGIN = ${MARGIN.toFixed(2)};
const float TAU = 6.2831853;
vec2 UV() { return (gl_FragCoord.xy - u_origin) / u_res; }
// The card is [-1, 1] on both axes
vec2 Q() { return (UV() - 0.5) * 2.0 * MARGIN; }
// Round things: 1 is half the card's smaller side
vec2 C() { return (UV() - 0.5) * u_res / (0.5 * min(u_card.x, u_card.y)); }
vec2 ASPECT() { return u_card / min(u_card.x, u_card.y); }
float hash1(float n) { return fract(sin(n * 127.1 + u_seed * 311.7) * 43758.5453); }
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 0.00001), 0.0, 1.0));
}
void emit(vec3 col, float a) {
  vec2 q = Q();
  // Nothing reaches the box's edge: it fades out, rounder than the box
  vec2 e = abs(q) / MARGIN;
  float edge = 1.0 - smoothstep(0.6, 1.0, max(max(e.x, e.y), length(e) * 0.88));
  a = clamp(a, 0.0, 6.0) * u_env * edge;
  float lit = 1.0 - exp(-a);   // a soft shoulder: bright, never a flat white
  gl_FragColor = vec4(col * lit, lit * u_solid);
}
`

const BODIES: Record<string, string> = {
  flame: `
void main() {
  vec2 q = Q();
  float S = mix(0.55, 1.25, u_v.y), t = u_time * mix(0.7, 2.6, u_v.z);
  float grow = mix(0.35, 1.0, smoothstep(0.0, 0.3, u_p));
  float h = (q.y + 1.05) / (2.1 * S * grow);
  float n = fbm(vec2(q.x * 2.4 + u_seed * 9.0, h * 2.2 - t * 1.5));
  float n2 = fbm(vec2(q.x * 5.0 - u_seed * 5.0, h * 4.5 - t * 2.6));
  float x = q.x + (n - 0.5) * mix(0.15, 1.0, u_v.w) * (0.3 + h);
  float w = mix(0.95, 0.12, clamp(h, 0.0, 1.0)) * S;
  float body = (1.0 - smoothstep(w * 0.25, w, abs(x))) * smoothstep(-0.02, 0.12, h)
    * (1.0 - smoothstep(0.45, 1.0, h + (n2 - 0.5) * 0.7));
  float core = body * body * (1.0 - smoothstep(0.0, 0.7, h));
  emit(mix(u_color, vec3(1.0), core * 0.75), body * (0.5 + n2) * mix(0.5, 2.6, u_v.x));
}`,
  glow: `
void main() {
  float r = length(C()) / mix(0.5, 1.6, u_v.y);
  float pulse = 1.0 + 0.25 * sin(u_time * mix(1.0, 12.0, u_v.z) + u_seed * TAU);
  emit(u_color, exp(-r * r * 1.8) * pulse * mix(0.3, 2.2, u_v.x));
}`,
  ring: `
void main() {
  vec2 c = C();
  float R = mix(0.5, 1.7, u_v.y) * (1.0 - pow(1.0 - u_p, 3.0));
  float wob = (noise(normalize(c + 0.0001) * 1.6 + vec2(u_seed * 20.0, u_time * 2.0)) - 0.5) * u_v.w * 0.5;
  float d = abs(length(c) - R * (1.0 + wob));
  float w = mix(0.02, 0.22, u_w.y);
  float a = (exp(-d * d / (w * w)) + 0.35 * exp(-d * d / (w * w * 9.0))) * (1.0 - u_p * 0.6);
  emit(mix(u_color, vec3(1.0), exp(-d * d / (w * w * 0.2)) * 0.6), a * mix(0.4, 2.4, u_v.x));
}`,
  circle: `
void main() {
  float spin = u_time * mix(0.0, 1.6, u_v.z) + u_seed * TAU;
  float cs = cos(spin), sn = sin(spin);
  vec2 c = C();
  vec2 p = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) / mix(0.45, 1.15, u_v.y);
  float r = length(p), ang = atan(p.y, p.x);
  float n = floor(mix(3.0, 8.0, u_w.x) + 0.5);
  float d = min(abs(r - 1.0), abs(r - 0.84));
  // Marks between the two rings
  float ta = fract(ang / TAU * n * 4.0) - 0.5;
  d = min(d, abs(ta) * TAU / (n * 4.0) * r + step(r, 0.87) * 9.0 + step(0.97, r) * 9.0);
  // The star inside: each point joined to the next (from five points on, to the one after)
  float st = n < 4.5 ? 1.0 : 2.0;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= n) break;
    float a0 = TAU * float(i) / n, a1 = TAU * (float(i) + st) / n;
    d = min(d, seg(p, 0.84 * vec2(cos(a0), sin(a0)), 0.84 * vec2(cos(a1), sin(a1))));
  }
  // Drawn around, over its first third
  float reveal = smoothstep(0.0, 0.34, u_p) * 1.05;
  float shown = 1.0 - smoothstep(reveal - 0.04, reveal, fract(ang / TAU + 0.5));
  float w = 0.022;
  float line = exp(-d * d / (w * w)) + 0.3 * exp(-d * d / (w * w * 14.0));
  emit(mix(u_color, vec3(1.0), exp(-d * d / (w * w * 0.3)) * 0.7), line * shown * mix(0.4, 2.2, u_v.x));
}`,
  rays: `
void main() {
  vec2 c = C();
  float r = length(c), ang = atan(c.y, c.x) + u_time * mix(-0.2, 1.2, u_v.z) + u_seed * TAU;
  float n = floor(mix(4.0, 24.0, u_w.x) + 0.5);
  float k = ang / TAU * n, f = fract(k) - 0.5;
  float len = mix(0.6, 1.9, u_v.y) * mix(1.0, 0.35 + hash1(mod(floor(k), n)), u_v.w);
  float beam = exp(-f * f * 34.0) * (1.0 - smoothstep(0.0, len, r)) * smoothstep(0.02, 0.2, r);
  emit(mix(u_color, vec3(1.0), beam * 0.5), beam * mix(0.4, 2.4, u_v.x));
}`,
  sparks: `
void main() {
  vec2 c = C();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), sp = mix(0.6, 2.4, u_v.z), S = mix(0.5, 1.6, u_v.y);
  float sz = mix(0.012, 0.05, u_v.y), a = 0.0, hot = 0.0;
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float age = (u_p - h1 * 0.55) / mix(0.3, 0.45, h2);
    if (age < 0.0 || age > 1.0) continue;
    float ang = u_w.z > 0.5 && u_w.z < 1.5 ? 1.5708 + (h3 - 0.5) * 1.6 : h3 * TAU;
    vec2 dir = vec2(cos(ang), sin(ang));
    float inward = step(1.5, u_w.z);
    float travel = mix(1.0 - (1.0 - age) * (1.0 - age), 1.0 - age, inward);
    vec2 pos = dir * (S * mix(0.5, 1.3, h4) * travel * sp * 0.6 + 0.2);
    pos += vec2(sin(age * 9.0 + h2 * 40.0), cos(age * 7.0 + h3 * 40.0)) * u_v.w * 0.12 * age;
    pos.y -= (1.0 - step(0.5, u_w.z)) * 0.35 * age * age;
    vec2 tail = pos - dir * 0.12 * (1.0 - age) * sp * (1.0 - 2.0 * inward);
    float d = seg(c, pos, tail), f = (1.0 - age) * smoothstep(0.0, 0.1, age);
    a += exp(-d * d / (sz * sz)) * f;
    hot += exp(-d * d / (sz * sz * 0.25)) * f;
  }
  emit(mix(u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.8), a * mix(0.5, 3.0, u_v.x));
}`,
  motes: `
void main() {
  vec2 q = Q(), asp = ASPECT();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), a = 0.0, hot = 0.0;
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float age = (u_p - h1 * 0.5) / mix(0.45, 0.7, h2);
    if (age < 0.0 || age > 1.0) continue;
    float x = (h3 * 2.0 - 1.0) * 0.95 + sin(age * mix(2.0, 7.0, u_v.w) + h4 * 30.0) * u_v.w * 0.25;
    float y = mix(-1.0, 0.2, h4) + age * mix(0.5, 1.6, u_v.z) * 1.2;
    vec2 d = (q - vec2(x, y)) * asp;
    float sz = mix(0.03, 0.12, u_v.y) * mix(0.6, 1.2, h2);
    float f = sin(age * 3.14159) * (0.7 + 0.3 * sin(u_time * 8.0 + h1 * 50.0));
    a += exp(-dot(d, d) / (sz * sz)) * f;
    hot += exp(-dot(d, d) / (sz * sz * 0.2)) * f;
  }
  emit(mix(u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.7), a * mix(0.5, 3.0, u_v.x));
}`,
  drops: `
void main() {
  vec2 q = Q(), asp = ASPECT();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), a = 0.0, hot = 0.0;
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float age = (u_p - h1 * 0.5) / mix(0.4, 0.6, h2);
    if (age < 0.0 || age > 1.0) continue;
    float x = (h3 * 2.0 - 1.0) * 0.9 + sin(age * 4.0 + h4 * 20.0) * u_v.w * 0.08;
    float y = mix(1.05, 0.2, h4) - (age * age * mix(0.8, 2.2, u_v.z) + age * 0.3) * 1.6;
    vec2 p = (q - vec2(x, y)) * asp;
    float sz = mix(0.03, 0.09, u_v.y) * mix(0.7, 1.2, h2);
    // A round head, a tail thinning upwards (longer as it falls faster)
    float up = clamp(p.y / (sz * mix(2.0, 5.0, age)), 0.0, 1.0);
    float d = seg(p, vec2(0.0), vec2(0.0, sz * mix(2.0, 5.0, age))) / mix(1.0, 0.3, up);
    float f = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.75, 1.0, age));
    a += (1.0 - smoothstep(sz * 0.55, sz, d)) * f * 1.6;
    vec2 shine = p - vec2(-sz * 0.25, sz * 0.2);
    hot += exp(-dot(shine, shine) / (sz * sz * 0.08)) * f;
  }
  emit(mix(u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.6), a * mix(0.5, 3.0, u_v.x));
}`,
  mist: `
void main() {
  vec2 q = Q();
  float S = mix(0.6, 1.5, u_v.y), t = u_time * mix(0.1, 1.2, u_v.z);
  vec2 p = q * 1.6 / S + vec2(u_seed * 13.0, -t * 0.5);
  float n = fbm(p);
  float n2 = fbm(p * 1.9 + vec2(n * mix(0.3, 3.0, u_v.w), t * 0.4));
  float a = smoothstep(0.3, 0.85, n * 0.55 + n2 * 0.65) * exp(-dot(q, q) / (S * S * 0.8));
  emit(u_color * (0.7 + 0.6 * n2), a * mix(0.4, 2.6, u_v.x));
}`,
  arcs: `
void main() {
  vec2 c = C();
  float r = length(c), ang = atan(c.y, c.x);
  float n = floor(mix(1.0, 6.0, u_w.x) + 0.5), R = mix(0.6, 1.8, u_v.y);
  float flick = floor(u_time * mix(6.0, 22.0, u_v.z)), a = 0.0, hot = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float a0 = hash1(fi * 7.3 + flick * 0.37) * TAU;
    float off = (noise(vec2(r * 7.0 + fi * 11.0, flick * 3.1 + u_seed * 9.0)) - 0.5) * mix(0.3, 1.6, u_v.w)
      + (noise(vec2(r * 19.0 + fi * 5.0, flick)) - 0.5) * 0.35 * u_v.w;
    float da = ang - a0 - off * smoothstep(0.0, 0.5, r);
    da = atan(sin(da), cos(da));
    float d = abs(da) * r, w = 0.02;
    float on = step(r, R * mix(0.6, 1.0, hash1(fi * 3.0 + flick))) * step(0.3, hash1(fi + flick * 1.7));
    a += (exp(-d * d / (w * w)) + 0.3 * exp(-d * d / (w * w * 20.0))) * on;
    hot += exp(-d * d / (w * w * 0.3)) * on;
  }
  emit(mix(u_color, vec3(1.0), clamp(hot, 0.0, 1.0)), a * mix(0.5, 2.6, u_v.x));
}`,
}

/** The kinds of layer the browser can draw. */
export const LAYER_TYPES = Object.keys(BODIES)

/** A layer's whole fragment shader (null: a kind this browser's code doesn't know). */
export const fragmentOf = (type: string): string | null => (BODIES[type] ? NOISE + COMMON + BODIES[type] : null)
