/**
 * Plan 116: the fill colour a new picture starts with: the average of what it shows (its transparent parts don't
 * count), a little darker, as #rrggbb. Nothing to average (or no canvas): black.
 */
const SIDE = 32
const DARKER = 0.65

export async function averageFill(blob: Blob): Promise<string> {
  try {
    const url = URL.createObjectURL(blob)
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error('no picture'))
        img.src = url
      })
      const canvas = document.createElement('canvas')
      canvas.width = SIDE
      canvas.height = SIDE
      const ctx = canvas.getContext('2d')
      if (!ctx) return '#000000'
      ctx.drawImage(image, 0, 0, SIDE, SIDE)
      const { data } = ctx.getImageData(0, 0, SIDE, SIDE)
      let r = 0, g = 0, b = 0, weight = 0
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255
        r += data[i] * a; g += data[i + 1] * a; b += data[i + 2] * a; weight += a
      }
      if (weight < 1) return '#000000'
      const hex = (sum: number) => Math.max(0, Math.min(255, Math.round((sum / weight) * DARKER))).toString(16).padStart(2, '0')
      return `#${hex(r)}${hex(g)}${hex(b)}`
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch {
    return '#000000'
  }
}
