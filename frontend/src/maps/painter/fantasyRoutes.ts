/** Connected Fantasy route profiles. The usual road spline supplies the deck and its cross-section. */
export const FANTASY_ROUTES = `
float routePattern(float progress, float span, float pitch) {
  // Whole repeats on a curve or arm line up at either end, including where widths change.
  return progress * max(1.0, floor(span / (uSize * pitch) + 0.5));
}

vec4 fantasyRoute(float look, vec2 p, vec2 centre, vec2 arc, float tangentX, float d, float w, vec3 A, vec3 B, vec3 C) {
  float front = (p.y - centre.y) / w;
  float facing = clamp(0.5 + front * 0.6, 0.0, 1.0);
  float pen = gPx * 0.32 + w * 0.02;
  float across = d / w;
  float progress = arc.x;
  float span = arc.y;
  vec3 col = A;
  float alpha = fill(d - w);
  if (look < 9.5) {                                   // covered bridge
    float tile = routePattern(progress, span, 0.081);
    float row = floor(across * 3.0);
    float shingle = abs(fract(tile + row * 0.5) - 0.5);
    float joints = step(0.43, shingle) * smoothstep(6.0, 12.0, w / gPx);
    float courses = inkLine((fract(across * 3.0 + 0.5) - 0.5) * w / 3.0, pen * 0.7);
    col = mix(C, A * 0.78, facing);
    col = mix(col, B, courses * 0.28 + joints * 0.26);
    col = mix(col, B, max(inkLine(d - w * 0.94, pen), inkLine(d, pen) * 0.8));
  } else if (look < 10.5 || (look > 13.5 && look < 14.5)) {   // viaduct and aqueduct
    bool aqueduct = look > 13.5;
    float bay = abs(fract(routePattern(progress, span, 0.40)) - 0.5);
    float deckWidth = w * (aqueduct ? 0.70 : 0.82);
    float rise = min(w * (aqueduct ? 2.6 : 3.25), uSize * 0.20) * abs(tangentX);
    float z = clamp((d - deckWidth) / max(rise, gPx), 0.0, 1.0);
    float arch = (length(vec2(bay / 0.36, (z - 1.0) * 1.14)) - 1.0) * max(rise, gPx);
    float wall = fill(d - deckWidth - rise) * fill(-front * w) * fill(-arch);
    float mortar = inkLine((fract(z * 4.0 + 0.5) - 0.5) * rise / 4.0, pen * 0.6);
    float archStones = inkLine(arch - pen * 1.4, pen * 2.8);
    vec3 masonry = mix(B, A * 0.86, clamp(0.49 - mortar * 0.20 + archStones * 0.30, 0.0, 1.0));
    float deck = fill(d - deckWidth);
    float cap = inkLine(d - deckWidth, pen * 1.8);
    float channel = aqueduct ? fill(d - w * 0.39) : 0.0;
    vec3 surface = mix(A, C, cap * 0.6);
    surface = mix(surface, C * (0.86 + 0.16 * (1.0 - across)), channel);
    alpha = max(wall, deck);
    col = mix(masonry, surface, deck / max(alpha, 0.001));
  } else if (look < 11.5) {                            // rope bridge
    float spanSag = abs(sin(progress * 3.14159));
    float edge = w * (1.0 - 0.20 * spanSag);
    float tick = abs(fract(routePattern(progress, span, 0.072) + 0.5) - 0.5);
    float plank = 1.0 - smoothstep(0.31, 0.46, tick);
    float deck = fill(d - edge) * plank;
    float rope = inkLine(d - edge, pen * 1.3);
    float peg = inkLine(d - edge, pen * 2.7) * (1.0 - smoothstep(0.035, 0.10, tick));
    col = mix(mix(A, C, (1.0 - tick * 2.0) * 0.48), B, max(rope, peg) * 0.82);
    alpha = max(deck, max(rope, peg));
  } else if (look < 12.5) {                            // stepping-stone ford
    float path = routePattern(progress, span, 0.16);
    float stoneSpan = abs(fract(path + 0.5) - 0.5);
    float stoneSeed = noise(centre / (uSize * 0.19));
    float edge = (length(vec2(stoneSpan * 3.08, across * (1.08 + stoneSeed * 0.48))) - 1.0) * w;
    col = mix(C, A, facing * 0.74 + stoneSeed * 0.16);
    col = mix(col, B, inkLine(edge, pen) * 0.75);
    alpha = fill(edge);
  } else if (look < 13.5) {                            // raised causeway
    float paver = abs(fract(routePattern(progress, span, 0.115)) - 0.5);
    float joint = inkLine(paver * uSize * 0.115, pen);
    vec3 deck = mix(A, B, joint * 0.5);
    col = mix(mix(B, C, 0.25 * (1.0 - facing)), deck, fill(d - w * 0.72));
    col = mix(col, C, inkLine(d - w * 0.79, pen * 1.4));
  } else if (look < 15.5) {                            // rock-cut steps
    float stepPos = fract(routePattern(progress, span, 0.082));
    col = mix(B, A, smoothstep(0.01, 0.41, stepPos));
    col = mix(col, C, inkLine((stepPos - 0.20) * uSize * 0.082, pen * 2.3));
    col = mix(col, B, inkLine(d - w * 0.94, pen) * 0.8);
  } else {                                           // dry river wash
    float stone = noise(p / (uSize * 0.049));
    float shape = noise(centre / (uSize * 0.24));
    float lip = d - w * (0.68 + shape * 0.58);
    col = mix(A, C, smoothstep(0.44, 0.74, stone) * 0.55);
    col = mix(col, B, inkLine(lip + w * 0.18, pen * 2.0) * (0.24 + shape * 0.59));
    alpha = fill(lip) * mix(0.46, 0.9, stone);
  }
  return vec4(col, alpha);
}
`
