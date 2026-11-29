/** A broken cut in the ground and the masonry of a spillway, on the painter's existing boundary edges. */
export const FANTASY_BOUNDARIES = `
vec4 fissureColor(vec2 P, vec2 d, vec2 normal, float span, float thickness, vec3 A, vec3 B, vec3 C) {
  vec2 local = vMap - P;
  float along = dot(local, d);
  float coordinate = (along + dot(P, d)) / max(thickness, uPx);
  float endWeight = smoothstep(0.0, thickness, min(along, span - along));
  float seam = noise(vec2(coordinate * 0.88, vInfo.w * 7.0));
  float tooth = abs(fract(coordinate * 1.48 + seam) - 0.5);
  float cross = dot(local, normal) - (seam - 0.5) * thickness * 0.40 * endWeight;
  float width = thickness * mix(0.32, 0.25 + tooth * 0.30, endWeight);
  float lip = width - abs(cross);
  float rock = smoothstep(0.21, 0.7, abs(cross) / max(width, uPx));
  vec3 col = mix(B, cross < 0.0 ? A : C, rock);
  col = mix(col, C, cover(lip - thickness * 0.21) * tooth * 0.45);
  float alpha = cover(lip) * cover(min(along, span - along)) * smoothstep(0.0, thickness * 0.13, lip + uPx);
  return vec4(col, alpha);
}

vec4 damFace(float face, float u, float z, float height, vec3 A, vec3 B, vec3 C) {
  float bay = max(height * 1.48, uPx * 6.0);
  float centre = abs(fract(u / bay) - 0.5);
  float coping = smoothstep(0.78, 0.85, z / height);
  if (face > 0.5) {
    float joints = 1.0 - cover((0.5 - centre) * bay - uPx * 0.5);
    return vec4(mix(C, A, joints * 0.65), 1.0);
  }
  float course = max(height * 0.18, uPx * 1.7);
  float row = floor(z / course);
  vec2 mortar = abs(fract(vec2(u / (course * 2.2) + row * 0.5, z / course)) - 0.5);
  float block = cover((0.5 - max(mortar.x, mortar.y)) * course - uPx * 0.4);
  float skirt = cover((0.20 + (1.0 - z / height) * 0.11 - centre) * bay);
  float opening = max(centre * 4.8, length(vec2(centre * 4.8, (z / height - 0.23) * 2.2)));
  float slot = cover((1.0 - opening) * height) * (1.0 - coping);
  vec3 col = mix(B, mix(A, C, skirt * 0.18), block * 0.73 + 0.19);
  col = mix(col, mix(C, B, 0.36), coping);
  col = mix(col, B * 0.47, slot * 0.86);
  return vec4(col, smoothstep(0.0, height * 0.085, z));
}
`
