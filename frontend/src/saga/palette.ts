/**
 * Plan 142: a palette of player colours, made from three counts. Hues are spread evenly round the colour wheel
 * (from red); saturation and brightness each come in layers that start at full and step down evenly, never
 * reaching none (2 layers: full, then half), so no colour is white or black. Ordered by layer, the full one
 * first: every hue at full saturation and brightness, then every hue of the next saturation layer, and so on
 * through each brightness layer. Pure.
 */
export interface PaletteCounts { hues: number; saturations: number; values: number }

function hex(h: number, s: number, v: number): string {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [r, g, b].map((n) => Math.round((n + m) * 255).toString(16).padStart(2, '0')).join('')
}

/** A layer's share of full: layer 0 of any count is 1, the last one 1 / count. */
const layer = (index: number, count: number) => 1 - index / count

export function palette({ hues, saturations, values }: PaletteCounts): string[] {
  const colors: string[] = []
  for (let v = 0; v < values; v++) for (let s = 0; s < saturations; s++) for (let h = 0; h < hues; h++) {
    const color = hex((360 * h) / hues, layer(s, saturations), layer(v, values))
    if (!colors.includes(color)) colors.push(color)
  }
  return colors
}
