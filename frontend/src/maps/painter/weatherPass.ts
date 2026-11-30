/**
 * The map weather among the map's things (plan 87). Its layer at the map's height is drawn over the ground, under the
 * sprites (painter/gridPass.ts). Then this pass draws it again over what the sprites cover, by how high their visible
 * surface stands: things lower than the weather's height are inside it (veiled, most at the ground), taller ones rise
 * out of it (mist among the trees: their trunks in it, their crowns clear). The sprites' cover pass (painter/
 * spriteShader.ts, `uEmitPass` 2) gives, per pixel, how much they cover (R) and their surface's height (G, of
 * `uRiseMax`, premultiplied by the cover). The weather's alpha is left out of the painting's (its alpha is the bloom's
 * light).
 */
export const VEIL_FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform sampler2D uWeather;  // the weather at the map's height, premultiplied, the canvas's size
uniform sampler2D uCover;    // the sprites' cover and height
uniform float uHeight;       // how high the weather reaches (map px)
uniform float uRiseMax;      // the cover's heights' scale (map px)

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 cover = texture2D(uCover, uv);
  vec4 weather = texture2D(uWeather, uv);
  float rise = cover.g / max(cover.r, 0.004) * uRiseMax;
  float veil = cover.r * (1.0 - smoothstep(0.0, max(uHeight, 1.0), rise));
  gl_FragColor = weather * veil;
}
`
