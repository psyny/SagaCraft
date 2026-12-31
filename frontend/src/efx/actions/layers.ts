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
uniform vec4 u_w;        // amount, width, direction, shape
uniform vec4 u_x;        // trail, flare, softness, -
uniform vec4 u_shift;    // its colour's range: lighter or darker from, to (-0.5..0.5); hue from, to (radians)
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
// The layer's colour at a point of its range (0..1): each kind runs through it its own way
vec3 tint(float k) {
  k = clamp(k, 0.0, 1.0);
  float light = mix(u_shift.x, u_shift.y, k), hue = mix(u_shift.z, u_shift.w, k);
  vec3 axis = vec3(0.57735);
  vec3 c = u_color * cos(hue) + cross(axis, u_color) * sin(hue) + axis * dot(axis, u_color) * (1.0 - cos(hue));
  c = light > 0.0 ? mix(c, vec3(1.0), light * 2.0) : c * (1.0 + light * 2.0);
  return clamp(c, 0.0, 1.0);
}
// env: the layer's fade (emit: its own, in and out)
void emitAt(vec3 col, float a, float env) {
  vec2 q = Q();
  // Nothing reaches the box's edge: it fades out, rounder than the box
  vec2 e = abs(q) / MARGIN;
  float edge = 1.0 - smoothstep(0.6, 1.0, max(max(e.x, e.y), length(e) * 0.88));
  a = clamp(a, 0.0, 6.0) * env * edge;
  float lit = 1.0 - exp(-a);   // a soft shoulder: bright, never a flat white
  gl_FragColor = vec4(col * lit, lit * u_solid);
}
void emit(vec3 col, float a) { emitAt(col, a, u_env); }
`

// Fire, the way games paint it: a plain shape (each layer's own), pushed about and eaten away by noise that climbs,
// then coloured in a few crisp bands from its edge to its heart
const FIRE = `
// x: how far it is pushed sideways; y: how much is eaten away (both stronger where "high" is)
vec2 flow(vec2 p, float t, float high) {
  float push = fbm(vec2(p.x * 1.7 + u_seed * 9.0, p.y * 1.3 - t * 1.5)) - 0.5;
  float eat = fbm(vec2(p.x * 3.4 - u_seed * 5.0 + push * 0.8, p.y * 2.4 - t * 2.5));
  return vec2(push * 2.0, max(eat - 0.3, 0.0) * 1.6);
}
// v: 0 at the fire's edge, 1 in its heart. It comes and goes by being eaten away, never by fading: a faded fire
// is a pale haze. Softness (u_x.z) widens the borders between its bands: 0 painted, 1 blurred
void fire(float v, float strength) {
  v -= (1.0 - u_env) * 1.3;
  float s = u_x.z, b = mix(0.03, 0.2, s);
  vec3 col = mix(tint(0.0) * 0.8, tint(0.4), smoothstep(0.23 - b, 0.23 + b, v));
  col = mix(col, mix(tint(1.0), vec3(1.0), 0.25), smoothstep(0.46 - b, 0.46 + b, v));
  col = mix(col, mix(tint(1.0), vec3(1.0), 0.85), smoothstep(0.74 - b * 1.5, 0.74 + b * 1.5, v));
  float a = smoothstep(0.0, mix(0.05, 0.6, s), v) * mix(0.75, 1.0, smoothstep(0.23 - b, 0.23 + b, v));
  emitAt(col, a * strength, 1.0);
}
`

const BODIES: Record<string, string> = {
  flame: FIRE + `
void main() {
  vec2 q = Q();
  float S = mix(0.55, 1.25, u_v.y), t = u_time * mix(0.7, 2.4, u_v.z);
  float h = (q.y + 1.05) / (2.1 * S * mix(0.35, 1.0, smoothstep(0.0, 0.3, u_p)));
  vec2 f = flow(q, t, h);
  float x = (q.x + f.x * mix(0.15, 0.7, u_v.w) * (0.15 + h)) / S;
  // A teardrop: wide low down, drawn to a point; its tongues reach unevenly
  float reach = mix(0.72, 1.1, noise(vec2(x * 2.4 + u_seed * 7.0, t * 0.9)));
  float hh = h / reach;
  float w = 0.82 * pow(max(1.0 - hh, 0.0), 0.7) * (0.6 + 0.4 * smoothstep(0.0, 0.22, hh));
  // (nothing above its tip: there both terms are negative, and their product would light up)
  float v = (1.0 - abs(x) / max(w, 0.0001)) * max(1.0 - hh * 0.5, 0.0) * smoothstep(-0.03, 0.02, h) * step(hh, 1.0);
  // Eaten away as it rises: the top breaks into licks that come off
  v -= f.y * mix(0.25, 1.15, clamp(hh, 0.0, 1.0));
  fire(v, mix(0.6, 3.0, u_v.x));
}`,
  fireball: FIRE + `
void main() {
  vec2 p = C() / mix(0.35, 1.0, u_v.y);
  float t = u_time * mix(0.8, 2.6, u_v.z);
  float up = max(p.y, 0.0), torn = smoothstep(0.0, 0.7, up);
  vec2 f = flow(p, t, torn);
  float x = p.x + f.x * mix(0.15, 0.8, u_v.w) * up;
  // A ball, its upper side drawn up to a point; only what rises from it is eaten into licks
  float reach = mix(0.75, 1.15, noise(vec2(x * 2.2 + u_seed * 7.0, t * 0.9)));
  float r = length(vec2(x * (1.0 + 0.55 * up), p.y > 0.0 ? p.y * 0.5 / reach : p.y));
  float v = (1.0 - r) * 1.25 - f.y * mix(0.12, 1.1, torn);
  fire(v, mix(0.6, 3.0, u_v.x));
}`,
  wildfire: FIRE + `
void main() {
  vec2 q = Q();
  float t = u_time * mix(0.7, 2.4, u_v.z);
  float h = (q.y + 1.05) / 2.1;
  vec2 f = flow(q, t, h);
  float x = q.x + f.x * mix(0.1, 0.6, u_v.w) * (0.15 + h);
  // A row of tongues, each its own height; low intensity leaves a few apart, high joins them into a wall
  float height = mix(0.35, 1.25, u_v.y) * mix(0.4, 1.0, smoothstep(0.0, 0.3, u_p));
  float lump = noise(vec2(x * 2.6 + u_seed * 7.0, t * 0.5)), tongue = noise(vec2(x * 6.5 - u_seed * 3.0, t * 0.9));
  float top = height * (0.25 + 0.6 * lump + 0.35 * tongue);
  float hh = h / max(top, 0.01);
  float apart = mix(0.62, -0.15, u_v.x), stand = noise(vec2(x * 3.6 + u_seed * 13.0, t * 0.15));
  float v = (1.0 - hh) * 0.82 * smoothstep(-0.03, 0.02, h) * (1.0 - smoothstep(0.95, 1.25, abs(q.x)))
    * smoothstep(apart - 0.02, apart + 0.2, stand);
  v -= f.y * mix(0.25, 1.0, clamp(hh, 0.0, 1.0));
  fire(v, mix(0.6, 3.0, u_v.x));
}`,
  glow: `
void main() {
  float r = length(C()) / mix(0.5, 1.6, u_v.y);
  float pulse = 1.0 + 0.25 * sin(u_time * mix(1.0, 12.0, u_v.z) + u_seed * TAU);
  emit(tint(r), exp(-r * r * 1.8) * pulse * mix(0.3, 2.2, u_v.x));
}`,
  ring: `
void main() {
  vec2 c = C();
  float R = mix(0.5, 1.7, u_v.y) * (1.0 - pow(1.0 - u_p, 3.0));
  float wob = (noise(normalize(c + 0.0001) * 1.6 + vec2(u_seed * 20.0, u_time * 2.0)) - 0.5) * u_v.w * 0.5;
  float d = abs(length(c) - R * (1.0 + wob));
  float w = mix(0.02, 0.22, u_w.y);
  float a = (exp(-d * d / (w * w)) + 0.35 * exp(-d * d / (w * w * 9.0))) * (1.0 - u_p * 0.6);
  emit(mix(tint(u_p), vec3(1.0), exp(-d * d / (w * w * 0.2)) * 0.6), a * mix(0.4, 2.4, u_v.x));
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
  emit(mix(tint(r), vec3(1.0), exp(-d * d / (w * w * 0.3)) * 0.7), line * shown * mix(0.4, 2.2, u_v.x));
}`,
  rays: `
void main() {
  vec2 c = C();
  float r = length(c), ang = atan(c.y, c.x) + u_time * mix(-0.2, 1.2, u_v.z) + u_seed * TAU;
  float n = floor(mix(4.0, 24.0, u_w.x) + 0.5);
  float k = ang / TAU * n, f = fract(k) - 0.5;
  float len = mix(0.6, 1.9, u_v.y) * mix(1.0, 0.35 + hash1(mod(floor(k), n)), u_v.w);
  float beam = exp(-f * f * 34.0) * (1.0 - smoothstep(0.0, len, r)) * smoothstep(0.02, 0.2, r);
  emit(mix(tint(hash1(mod(floor(k), n) + 40.0)), vec3(1.0), beam * 0.5), beam * mix(0.4, 2.4, u_v.x));
}`,
  sparks: `
// Where a spark is at this age of its flight
vec2 sparkAt(float age, vec2 dir, float reach, float h2, float h3) {
  float inward = step(1.5, u_w.z);
  vec2 pos = dir * (reach * mix(1.0 - (1.0 - age) * (1.0 - age), 1.0 - age, inward) + 0.2);
  pos += vec2(sin(age * 9.0 + h2 * 40.0), cos(age * 7.0 + h3 * 40.0)) * u_v.w * 0.12 * age;
  pos.y -= (1.0 - step(0.5, u_w.z)) * 0.35 * age * age;
  return pos;
}
void main() {
  vec2 c = C();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), sp = mix(0.6, 2.4, u_v.z), S = mix(0.5, 1.6, u_v.y);
  float sz = mix(0.008, 0.06, u_w.y), a = 0.0, hot = 0.0;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float age = (u_p - h1 * 0.55) / mix(0.3, 0.45, h2);
    if (age < 0.0 || age > 1.0) continue;
    float ang = u_w.z > 0.5 && u_w.z < 1.5 ? 1.5708 + (h3 - 0.5) * 1.6 : h3 * TAU;
    vec2 dir = vec2(cos(ang), sin(ang));
    float reach = S * mix(0.5, 1.3, h4) * sp * 0.6;
    vec2 pos = sparkAt(age, dir, reach, h2, h3);
    vec2 rel = c - pos;
    float f = (1.0 - age) * smoothstep(0.0, 0.1, age);
    float best = exp(-dot(rel, rel) / (sz * sz));
    // The trail: the way it came, thinner and fainter the farther back
    if (u_x.x > 0.001) {
      vec2 prev = pos;
      for (int k = 1; k <= 5; k++) {
        float fk = float(k);
        vec2 at = sparkAt(max(age - fk * u_x.x * 0.07, 0.0), dir, reach, h2, h3);
        float d = seg(c, prev, at), wk = sz * (1.0 - fk * 0.14);
        best = max(best, exp(-d * d / (wk * wk)) * (1.0 - fk * 0.17));
        prev = at;
      }
    }
    // The flare: a star of light on its head
    float star = exp(-abs(rel.x) / (sz * 0.35)) * exp(-abs(rel.y) / (sz * 5.0)) + exp(-abs(rel.y) / (sz * 0.35)) * exp(-abs(rel.x) / (sz * 5.0));
    float w = (best + star * u_x.y * 1.6) * f;
    a += w;
    col += tint(hash1(fi * 17.3 + 5.0)) * w;
    hot += (exp(-dot(rel, rel) / (sz * sz * 0.3)) + star * u_x.y) * f;
  }
  emit(mix(a > 0.0001 ? col / a : u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.8), a * mix(0.5, 3.0, u_v.x));
}`,
  motes: `
float fill(float sd) { return 1.0 - smoothstep(-0.07, 0.07, sd); }
// One mote's light at this point: round, a star, a diamond, a ring, a skull, a bone or a heart
float mote(vec2 d, float sz) {
  float r2 = dot(d, d);
  if (u_w.w < 0.5) return exp(-r2 / (sz * sz));
  if (u_w.w < 1.5) return exp(-r2 / (sz * sz * 0.25)) + exp(-abs(d.x * d.y) / (sz * sz * 0.03)) * exp(-r2 / (sz * sz * 4.0));
  if (u_w.w < 2.5) { float m = abs(d.x) + abs(d.y); return (1.0 - smoothstep(sz * 0.85, sz * 1.15, m)) * 0.8 + exp(-m * m / (sz * sz * 3.0)) * 0.3; }
  if (u_w.w < 3.5) { float ring = sqrt(r2) - sz * 0.8; return exp(-ring * ring / (sz * sz * 0.05)); }
  vec2 p = d / sz;
  if (u_w.w < 4.5) {
    float head = min(length(p - vec2(0.0, 0.22)) - 0.8, max(abs(p.x) - 0.46, abs(p.y + 0.55) - 0.4));
    float eyes = length(vec2(abs(p.x) - 0.33, p.y - 0.12)) - 0.23;
    float nose = length(vec2(p.x * 1.6, p.y + 0.3)) - 0.13;
    float teeth = max(abs(abs(p.x) - 0.16) - 0.04, abs(p.y + 0.82) - 0.16);
    return fill(head) * (1.0 - fill(min(min(eyes, nose), teeth)));
  }
  if (u_w.w < 5.5) {
    vec2 b = vec2(p.x + p.y, p.y - p.x) * 0.7071;   // on a slant
    return fill(min(seg(b, vec2(-0.75, 0.0), vec2(0.75, 0.0)) - 0.17, length(vec2(abs(b.x) - 0.85, abs(b.y) - 0.24)) - 0.3));
  }
  // A heart: two round lobes over a long sharp point
  vec2 hp = vec2(abs(p.x) * 0.58, p.y * 0.58 + 0.56);
  vec2 lobe = hp - vec2(0.25, 0.75), tip = hp - 0.5 * max(hp.x + hp.y, 0.0);
  float sd = hp.x + hp.y > 1.0 ? length(lobe) - 0.35355 : sqrt(min(dot(hp - vec2(0.0, 1.0), hp - vec2(0.0, 1.0)), dot(tip, tip))) * sign(hp.x - hp.y);
  return fill(sd * 1.7);
}
vec2 moteAt(float age, float h3, float h4) {
  return vec2((h3 * 2.0 - 1.0) * 0.95 + sin(age * mix(2.0, 7.0, u_v.w) + h4 * 30.0) * u_v.w * 0.25,
              mix(-1.0, 0.2, h4) + age * mix(0.5, 1.6, u_v.z) * 1.2);
}
void main() {
  vec2 q = Q(), asp = ASPECT();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), a = 0.0, hot = 0.0;
  float drawn = step(3.5, u_w.w);   // a drawn shape: larger, and no white heart to wash it out
  vec3 col = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float age = (u_p - h1 * 0.5) / mix(0.45, 0.7, h2);
    if (age < 0.0 || age > 1.0) continue;
    vec2 d = (q - moteAt(age, h3, h4)) * asp;
    float sz = mix(0.03, 0.12, u_v.y) * mix(0.6, 1.2, h2) * mix(1.0, 1.7, drawn);
    float f = sin(age * 3.14159) * (0.7 + 0.3 * sin(u_time * 8.0 + h1 * 50.0));
    float w = mote(d, sz) * f;
    hot += exp(-dot(d, d) / (sz * sz * 0.2)) * f * (1.0 - drawn);
    // The trail: where it has just been, on its own path, smaller and fainter
    if (u_x.x > 0.001) {
      for (int k = 1; k <= 6; k++) {
        float fk = float(k);
        float before = age - fk * 0.016 * mix(0.6, 2.2, u_x.x);
        if (before < 0.0) break;
        vec2 dk = (q - moteAt(before, h3, h4)) * asp;
        float sk = sz * (0.85 - fk * 0.1) * mix(1.0, 0.45, drawn);
        w += exp(-dot(dk, dk) / (sk * sk)) * f * (0.45 - fk * 0.065);
      }
    }
    a += w;
    col += tint(hash1(fi * 17.3 + 5.0)) * w;
  }
  emit(mix(a > 0.0001 ? col / a : u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.7), a * mix(0.5, 3.0, u_v.x));
}`,
  drops: `
void main() {
  vec2 q = Q(), asp = ASPECT();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), a = 0.0, hot = 0.0;
  vec3 col = vec3(0.0);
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
    float w = (1.0 - smoothstep(sz * 0.55, sz, d)) * f * 1.6;
    a += w;
    col += tint(hash1(fi * 17.3 + 5.0)) * w;
    vec2 shine = p - vec2(-sz * 0.25, sz * 0.2);
    hot += exp(-dot(shine, shine) / (sz * sz * 0.08)) * f;
  }
  emit(mix(a > 0.0001 ? col / a : u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.6), a * mix(0.5, 3.0, u_v.x));
}`,
  splashes: `
// The spots it bursts from, one after the other
vec2 spot(float j) { return vec2(hash1(j * 4.7 + 60.0) - 0.5, hash1(j * 8.3 + 61.0) - 0.5) * 1.3; }
void main() {
  vec2 c = C();
  float n = floor(mix(4.0, 28.0, u_w.x) + 0.5), S = mix(0.5, 1.5, u_v.y), force = mix(0.6, 1.9, u_v.z);
  float a = 0.0, hot = 0.0;
  vec3 col = vec3(0.0);
  // Each spot's splash: a ragged blot that spreads, then is gone
  for (int j = 0; j < 3; j++) {
    float fj = float(j), age = (u_p - fj * 0.2) / 0.55;
    if (age < 0.0 || age > 1.0) continue;
    vec2 rel = c - spot(fj);
    float edge = noise(normalize(rel + 0.0001) * 2.2 + vec2(fj * 9.0, u_seed * 30.0)) + 0.5 * noise(normalize(rel + 0.0001) * 6.0 + vec2(u_seed * 17.0, fj * 5.0));
    float R = S * 0.36 * (1.0 - pow(1.0 - age, 4.0)) * (0.45 + 0.75 * edge);
    float w = (1.0 - smoothstep(R * 0.8, R, length(rel))) * (1.0 - smoothstep(0.5, 1.0, age)) * 1.4;
    a += w;
    col += tint(hash1(fj * 2.9 + 62.0)) * w;
  }
  // The drops it throws: up and out, then falling
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0), h4 = hash1(fi * 13.9 + 4.0);
    float j = mod(fi, 3.0);
    float age = (u_p - j * 0.2 - h1 * 0.05) / mix(0.4, 0.62, h2);
    if (age < 0.0 || age > 1.0) continue;
    float ang = 1.5708 + (h3 - 0.5) * mix(1.4, 6.2, u_v.w);
    vec2 vel = vec2(cos(ang), sin(ang)) * mix(0.5, 1.3, h4) * force;
    vec2 pos = spot(j) + vel * age - vec2(0.0, 1.5 * age * age);
    vec2 going = vel - vec2(0.0, 3.0 * age);
    float sz = S * mix(0.03, 0.075, h2) * (1.0 - age * 0.45);
    // A round head, a tail thinning behind it (longer the faster it goes)
    vec2 tail = -normalize(going + 0.0001) * sz * min(length(going) * 2.2, 4.5);
    vec2 rel = c - pos;
    float back = clamp(dot(rel, tail) / max(dot(tail, tail), 0.00001), 0.0, 1.0);
    float d = length(rel - tail * back) / mix(1.0, 0.3, back);
    float f = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.8, 1.0, age));
    float w = (1.0 - smoothstep(sz * 0.55, sz, d)) * f * 1.6;
    a += w;
    col += tint(hash1(fi * 17.3 + 5.0)) * w;
    vec2 shine = rel - vec2(-sz * 0.25, sz * 0.25);
    hot += exp(-dot(shine, shine) / (sz * sz * 0.08)) * f;
  }
  emit(mix(a > 0.0001 ? col / a : u_color, vec3(1.0), clamp(hot, 0.0, 1.0) * 0.6), a * mix(0.5, 3.0, u_v.x));
}`,
  vines: `
void main() {
  vec2 q = Q(), asp = ASPECT();
  float n = floor(mix(1.0, 8.0, u_w.x) + 0.5), t = u_time * mix(0.4, 3.2, u_v.z);
  float grown = 1.0 - pow(1.0 - smoothstep(0.0, 0.6, u_p), 2.0);
  float amp = mix(0.02, 0.42, u_v.w), s = q.y + 1.12;   // s: how far up from where they sprout
  float a = 0.0, hot = 0.0, at = 0.0, shade = 1.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float h1 = hash1(fi * 3.1 + 1.0), h2 = hash1(fi * 5.7 + 2.0), h3 = hash1(fi * 9.3 + 3.0);
    float len = mix(0.5, 2.5, u_v.y) * mix(0.65, 1.0, h2) * grown;
    if (s < 0.0 || s > len) continue;
    float along = s / max(len, 0.001);
    float x = ((fi + 0.5) / n * 2.0 - 1.0) * 0.9 + (h1 - 0.5) * 1.1 / n + (h3 - 0.5) * 0.3 * s
      + (sin(s * mix(2.5, 4.5, h3) - t + h1 * TAU) + 0.3 * sin(s * 7.0 + t * 1.7 + h2 * TAU)) * amp * smoothstep(0.0, 0.9, s);
    float w = mix(0.03, 0.15, u_w.y) * mix(0.7, 1.1, h2) * pow(1.0 - along, 0.6);
    float d = (q.x - x) * asp.x;
    float m = 1.0 - smoothstep(w * 0.7, w, abs(d));
    if (m > a) {
      a = m;
      at = along;
      shade = 0.5 + 0.5 * (1.0 - abs(d) / max(w, 0.0001));   // rounder: darker to its sides
      hot = exp(-(d + w * 0.3) * (d + w * 0.3) / (w * w * 0.08)) * m;
    }
  }
  emit(mix(tint(at) * shade, vec3(1.0), hot * 0.3), a * mix(0.6, 3.0, u_v.x));
}`,
  mist: `
void main() {
  vec2 q = Q();
  float S = mix(0.6, 1.5, u_v.y), t = u_time * mix(0.1, 1.2, u_v.z);
  vec2 p = q * 1.6 / S + vec2(u_seed * 13.0, -t * 0.5);
  float n = fbm(p);
  float n2 = fbm(p * 1.9 + vec2(n * mix(0.3, 3.0, u_v.w), t * 0.4));
  float a = smoothstep(0.3, 0.85, n * 0.55 + n2 * 0.65) * exp(-dot(q, q) / (S * S * 0.8));
  emit(tint(smoothstep(0.25, 0.85, n2)) * (0.7 + 0.6 * n2), a * mix(0.4, 2.6, u_v.x));
}`,
  arcs: `
void main() {
  vec2 c = C();
  float r = length(c), ang = atan(c.y, c.x);
  float n = floor(mix(1.0, 6.0, u_w.x) + 0.5), R = mix(0.6, 1.8, u_v.y);
  float flick = floor(u_time * mix(6.0, 22.0, u_v.z)), a = 0.0, hot = 0.0;
  vec3 col = vec3(0.0);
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
    float lit = (exp(-d * d / (w * w)) + 0.3 * exp(-d * d / (w * w * 20.0))) * on;
    a += lit;
    col += tint(hash1(fi * 3.7 + flick * 0.91 + 30.0)) * lit;   // each flash its own
    hot += exp(-d * d / (w * w * 0.3)) * on;
  }
  emit(mix(a > 0.0001 ? col / a : u_color, vec3(1.0), clamp(hot, 0.0, 1.0)), a * mix(0.5, 2.6, u_v.x));
}`,
}

/** The kinds of layer the browser can draw. */
export const LAYER_TYPES = Object.keys(BODIES)

/** A layer's whole fragment shader (null: a kind this browser's code doesn't know). */
export const fragmentOf = (type: string): string | null => (BODIES[type] ? NOISE + COMMON + BODIES[type] : null)
