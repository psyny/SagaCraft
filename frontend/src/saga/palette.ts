/**
 * Plan 142: a palette of player colours, made from three counts. Hues are spread evenly round the colour wheel
 * (from red), at full saturation and brightness: the first layer. More saturation layers add the same hues less
 * saturated (still at full brightness), more brightness layers the same hues darker (still at full saturation):
 * each steps down evenly from the full hues and never reaches none (2 layers: full, then half), so no colour is
 * white or black. Saturation and brightness are never lowered together. To tell the layers further apart, every
 * other one (the 2nd, the 4th...) sits **between** the hues: one colour between each two neighbours, so one fewer
 * than the hues (10 hues: 9); the layers in between (the 3rd, the 5th...) are on the hues again. Pure.
 */
export interface PaletteCounts { hues: number; saturations: number; values: number }

function hex(h: number, s: number, v: number): string {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [r, g, b].map((n) => Math.round((n + m) * 255).toString(16).padStart(2, '0')).join('')
}

/** A layer's share of full: layer 0 of any count is 1, the last one 1 / count. */
const layer = (index: number, count: number) => 1 - index / count

export interface PaletteLayer { colors: string[]; between: boolean }

/** The palette layer by layer: the full hues, then the paler layers, then the darker ones. */
export function paletteLayers({ hues, saturations, values }: PaletteCounts): PaletteLayer[] {
  const row = (saturation: number, value: number, between: boolean): PaletteLayer => ({
    between,
    colors: Array.from({ length: hues - (between ? 1 : 0) }, (_, h) => hex((360 * (h + (between ? 0.5 : 0))) / hues, saturation, value)),
  })
  const layers = [row(1, 1, false)]
  for (let s = 1; s < saturations; s++) layers.push(row(layer(s, saturations), 1, s % 2 === 1))
  for (let v = 1; v < values; v++) layers.push(row(1, layer(v, values), v % 2 === 1))
  return layers
}

/** Every colour of the palette, in order, each once. */
export function palette(counts: PaletteCounts): string[] {
  return [...new Set(paletteLayers(counts).flatMap((l) => l.colors))]
}
