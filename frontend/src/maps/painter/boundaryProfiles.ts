/** Project the different cross-sections of Low Poly and Epic Fantasy masonry into the boundary sprite pass. */
export const BOUNDARY_PROFILES = `
vec4 prismFace(vec2 p, vec2 d, vec2 n, float span, float t, float bottom, float top, bool cliff) {
  float halfWidth = t * 0.5;
  float overlap = uPx * 0.67;
  if (bottom > 0.0) bottom -= overlap;
  float wallEnds;
  vec4 hit = vec4(0.0);
  // The end closest to the viewer.
  if (!cliff && abs(n.x) > 0.02) {
    float end = d.y > 0.0 ? span : 0.0;
    vec2 q = p - d * end;
    float across = q.x / n.x;
    float z = n.y * across - q.y;
    float mask = cover(halfWidth - abs(across)) * cover(min(z - bottom, top - z));
    hit = vec4(end, z, 0.0, mask);
  }
  // The front, facing the foot of the boundary. The high side of a cliff does not show its face.
  if ((!cliff || vOut.y > 0.1) && abs(d.x) > 0.02) {
    vec2 q = p - n * halfWidth;
    float along = q.x / d.x;
    float z = d.y * along - q.y;
    wallEnds = cover(min(along, span - along) + overlap);
    float mask = wallEnds * cover(min(z - bottom, top - z));
    if (mask > 0.0) hit = vec4(along, z, 1.0, mask);
  }
  // Raised top. The across coordinate is available to catch light on the coping.
  vec2 q = p + vec2(0.0, top);
  float along = dot(q, d), across = dot(q, n);
  wallEnds = cover(min(along, span - along) + overlap);
  float mask = wallEnds * cover(halfWidth - abs(across));
  if (mask > 0.0) hit = vec4(along, top, 2.0, max(mask, hit.w));
  return hit;
}

// Use the upper face's color at a join, but preserve the cover of any solid face below.
vec4 addTier(vec4 base, vec4 next) {
  if (next.w <= 0.0) return base;
  return vec4(next.xyz, max(base.w, next.w));
}

vec4 profiledBoundary(vec2 P, vec2 d, vec2 n, float L, float width, float H, float look, float gaps, vec3 A, vec3 B, vec3 C) {
  vec2 p = vMap - P;
  float seed = vInfo.w;
  float origin = dot(P, d);
#ifdef MAP_BOUNDARIES_INKED
  bool cliff = false;
  bool castle = true;
#else
  bool cliff = look > 6.5;
  bool castle = look > 4.5 && !cliff;
#endif
  vec4 hit = vec4(0.0);
  float tier = 0.0;
  float crown = castle ? 0.75 : 0.90;
  float foot = cliff ? 0.34 : 0.24;
  float waist = cliff ? 0.67 : crown;
  float ledgeWidth = width * (cliff ? 0.44 : 0.88);
#ifdef MAP_BOUNDARIES_WEATHERED
  // Projecting piers break up the long vertical faces of the high curtain wall.
  float rib = H * 1.73;
  float pier = abs(fract((dot(p, d) + origin) / rib + 0.13) - 0.5);
  float baseWidth = width * (pier < 0.14 && castle ? 1.0 : 0.84);
  float bodyWidth = width * (pier < 0.095 && castle ? 0.90 : 0.57);
  if (cliff) {
    float stone = (dot(p, d) + origin) / H;
    float breakUp = noise(vec2(stone * 2.5, seed * 5.4));
    float shelf = noise(vec2(stone * 4.4 + 1.3, seed * 8.2));
    baseWidth = width * (0.67 + 0.31 * breakUp);
    bodyWidth = width * (0.33 + 0.39 * shelf);
    ledgeWidth = width * (0.19 + 0.32 * breakUp);
    foot += (breakUp - 0.5) * 0.13;
    waist += (shelf - 0.5) * 0.14;
  }
#else
  float baseWidth = width;
  float bodyWidth = width * (cliff ? 0.71 : 0.67);
#endif
  hit = prismFace(p, d, n, L, baseWidth, 0.0, H * foot, cliff);
  vec4 layer = prismFace(p, d, n, L, bodyWidth, H * foot, H * waist, cliff);
  if (layer.w > 0.0) { hit = addTier(hit, layer); tier = 1.0; }
  layer = prismFace(p, d, n, L, ledgeWidth, H * waist, H * (castle ? 0.81 : 1.0), cliff);
  if (layer.w > 0.0) { hit = addTier(hit, layer); tier = 2.0; }
  if (castle) {
    layer = prismFace(p, d, n, L, width * 0.61, H * 0.81, H, false);
    // Crenels interrupt the actual silhouette, including the top face.
    float pitch = H * 0.55;
    float stone = abs(fract((origin + layer.x) / pitch) - 0.5);
#ifdef MAP_BOUNDARIES_WEATHERED
    float merlon = cover((0.34 - stone) * pitch);
#elif defined(MAP_BOUNDARIES_INKED)
    float merlon = cover((0.27 - stone) * pitch);
#else
    float merlon = cover((0.26 - stone) * pitch);
#endif
    layer.w *= merlon;
    if (layer.w > 0.0) { hit = addTier(hit, layer); tier = 3.0; }
  }
  float u = hit.x + origin;
  if (hit.w < 0.004 || (gaps > 0.0 && noise(vec2(u / max(H * 1.4, 1.0), seed * 31.0)) < gaps)) return vec4(0.0);
  float z = hit.y / H;
  bool top = hit.z > 1.5;
  float sideLight = top ? 1.15 : hit.z > 0.5 ? 0.94 : 0.75;

#ifndef MAP_BOUNDARIES_INKED
  if (cliff) {
    // Large planes and ledges, with finer directional mineral marks on the Epic Fantasy rock.
    vec3 col;
#ifdef MAP_BOUNDARIES_WEATHERED
    float fracture = noise(vec2(u / (H * 0.26) + z * 0.52, z * 0.88 + seed));
    float stratum = fract(z * 5.4 + u / H * 0.34 + fracture * 0.45);
    float strata = cover((0.09 - abs(stratum - 0.17)) * H * 0.18);
    float cleft = smoothstep(0.52, 0.73, fracture);
    float seam = cleft * 0.64 + strata * 0.17;
    col = mix(A, B, clamp(0.12 + seam + (1.0 - z) * 0.18, 0.0, 1.0));
    col *= 1.0 + (1.0 - cleft) * 0.16 * smoothstep(0.11, 0.38, stratum) * (1.0 - stratum);
    float growth = smoothstep(0.38, 0.70, noise(vec2(u / (H * 0.31), tier + seed)));
    col = mix(col, C, growth * (top ? 0.70 : 0.45) * step(0.63, z));
    col = mix(col, A * 1.19, strata * 0.26 * MAP_BOUNDARIES_DETAIL);
#else
    float facet = facetLight(vec2(u / H + z * 0.52, z * 0.85) / MAP_BOUNDARIES_SCALE, seed);
    col = mix(A, B, clamp(0.30 + 0.20 * (1.0 - z) - facet * MAP_BOUNDARIES_CONTRAST, 0.07, 0.90));
    float rim = top ? step(1.5, tier) : cover((z - 0.88) * H);
    col = mix(col, C * (0.94 + facet * 0.31), rim * 0.92);
#endif
    float contact = smoothstep(0.0, 0.33, z);
    return vec4(col * sideLight, hit.w * contact);
  }
#endif

  float pitch = look > 3.5 && look < 4.5 ? 6.5 : 4.0;
  float course = z * pitch;
  float run = u / (H * (castle ? 0.52 : 0.65)) + floor(course) * 0.49;
  vec2 block = fract(vec2(run, course));
  float joint = min(min(block.x, 1.0 - block.x) * 1.6, min(block.y, 1.0 - block.y));
  float size = H / pitch;
  float edge = cover(joint * size - size * 0.043);
  float tone = hash(floor(vec2(run, course)) + vec2(seed, tier));
  vec3 col = mix(mix(A, B, 0.68), A * (0.91 + 0.20 * tone), edge);
  if (top) col = mix(A, C, castle ? 0.12 : 0.47) * (0.94 + 0.12 * tone);
#ifdef MAP_BOUNDARIES_WEATHERED
  float detail = smoothstep(1.8, 5.0, size / uPx) * MAP_BOUNDARIES_DETAIL;
  float wear = noise(vec2(run * 1.4, course * 1.3) + seed);
  float moss = smoothstep(0.49, 0.75, wear) * (1.0 - smoothstep(0.1, 0.57, z)) * detail;
  col *= 0.93 + detail * ((wear - 0.42) * 0.39 + smoothstep(0.64, 0.94, block.y) * 0.15);
  col = mix(col, A * vec3(0.56, 0.69, 0.44), moss);
  if (!top && castle && tier < 1.5) {
    float slit = cover((0.035 - abs(fract(u / (H * 1.2)) - 0.5)) * H);
    col = mix(col, B * 0.38, slit * cover(min(z - 0.45, 0.70 - z) * H));
  }
#elif defined(MAP_BOUNDARIES_INKED)
  float detail = smoothstep(1.2, 4.4, size / uPx) * MAP_BOUNDARIES_DETAIL;
  float hatch = step(0.74, fract(run * 5.0 + course * 1.62));
  float shade = hatch * (1.0 - smoothstep(0.3, 0.85, block.y));
  if (!top) col = mix(col, B * 0.65, shade * detail * 0.55);
  float rim = cover((0.018 - abs(z - 0.77)) * H) + cover((0.015 - abs(z - 0.9)) * H) * step(2.5, tier);
  col = mix(col, B * 0.63, rim * 0.54 * (top ? 0.0 : 1.0));
  float slit = cover((0.038 - abs(fract(u / (H * 0.93)) - 0.5)) * H) * cover(min(z - 0.40, 0.63 - z) * H);
  if (!top && tier < 1.5) col = mix(col, B * 0.38, slit);
  if (top || tier > 1.5) col = mix(col, A * 1.13, 0.48);
#else
  // Broad bevels and brighter top faces keep the miniature readable at small scales.
  if (!top) col *= 1.0 + 0.20 * smoothstep(0.65, 0.92, block.y) * edge;
  col *= tier > 1.5 && tier < 2.5 ? 1.13 : 1.0;
#endif
  return vec4(col * sideLight, hit.w);
}
`
