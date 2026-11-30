/**
 * The painter's grid pass (plan 61): with the map's grid over the terrain, the ground pass (terrain, routes) is drawn
 * into a texture of its own, and this pass draws it with the grid's lines into the painting's texture; the sprites
 * (scenery, boundaries, effects, features) go over that. Plan 87: it also lays the map weather's layer at the map's
 * height (a picture the canvas's size, premultiplied) over the ground and its lines, under the sprites; with the
 * weather alone it draws no lines (`uLines`). The lines are the map shader's (maps/shader.ts GRID_GEOMETRY,
 * GRID_LINE): their style, glow and colour mode (contrast and inverse against the ground's colour). On map Sets, none on
 * tiles the fog hides from the viewer; the fog itself is drawn over the painting by the map shader. The ground's alpha
 * (how much it lights itself, the bloom's) is kept.
 */
import { GRID_GEOMETRY, GRID_LINE } from '../shader'

export const GRID_PASS_FRAGMENT = `
precision highp float;
uniform vec2 uRes;          // canvas pixels
uniform vec4 uView;         // the part of the map the canvas covers (map px)
uniform sampler2D uGround;  // the ground pass, the canvas's size
uniform sampler2D uFog;     // per tile (maps/geometry.ts fogBytes)
uniform float uHasFog;
uniform float uGridSeen;    // lines only on known and visible tiles
uniform vec2 uFogSize;      // columns, rows
uniform float uGridType;    // 1 square, 2 hex
uniform float uSize;
uniform vec2 uOrigin;
uniform vec3 uGridColor;
uniform float uGridOpacity;
uniform float uGridMode;    // 0 colour, 1 contrast, 2 inverse
uniform float uLine;        // line width, canvas pixels
uniform float uGridStyle;   // 0 solid, 1 dots, 2 crosshairs
uniform float uGlow;        // the glow's reach, canvas pixels (0: none)
uniform vec3 uGlowColor;
uniform float uGlowOpacity;
uniform float uLines;       // the grid's lines (0: only the weather)
uniform sampler2D uWeather; // the weather at the map's height (plan 87), premultiplied
uniform float uHasWeather;

const float SQRT3 = 1.7320508;
${GRID_GEOMETRY}
${GRID_LINE}

void main() {
  float q = uRes.x / uView.z;
  vec2 p = uView.xy + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / q;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 ground = texture2D(uGround, uv);
  vec4 weather = texture2D(uWeather, uv) * uHasWeather;
  vec3 col = ground.rgb;
  float edge;
  vec2 tile = tileOf(p, edge);
  float own = uHasFog > 0.5 && uGridSeen > 0.5 ? texture2D(uFog, (tile + 0.5) / uFogSize).r : 1.0;
  if (uLines > 0.5 && inside(tile) && own >= 0.25) {
    vec2 g = gridLine(p, tile, edge, q);
    col = mix(col, uGlowColor, g.y);
    if (g.x > 0.0) col = mix(col, gridLineColor(col), uGridOpacity * g.x);
  }
  col = col * (1.0 - weather.a) + weather.rgb;
  gl_FragColor = vec4(col, ground.a);
}
`
