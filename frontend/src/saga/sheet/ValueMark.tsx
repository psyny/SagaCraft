import { useId } from 'react'
import type { ValueMark as Mark } from '../../api/types'
import { ShapeParts } from '../conditions/ShapeGlyph'
import { shapeOf } from '../conditions/shapes'

/**
 * A value's icon (plan 149): a shape of the library beside a bar, a number or discrete icons, as tall as the value.
 * Flat: its colour; gradient: that colour, lighter at the top and darker at the bottom (as a bar's gradient).
 * `blank`: the same room with nothing drawn (the other side of the value, so the value stays in the middle).
 */
export default function ValueMark({ mark, blank = false, className = '' }: { mark: Mark; blank?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  const shape = shapeOf(mark.shape)
  if (!shape) return null
  if (blank) return <span className={`value-mark blank ${className}`} aria-hidden />
  const color = mark.color ?? 'var(--text)'
  const gradient = mark.style === 'gradient'
  return (
    <svg className={`value-mark ${className}`} viewBox="0 0 24 24" role="img" aria-label={shape.name} focusable="false">
      {gradient && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0" stopColor={`color-mix(in srgb, ${color} 55%, white)`} />
            <stop offset="0.5" stopColor={color} />
            <stop offset="1" stopColor={`color-mix(in srgb, ${color} 60%, black)`} />
          </linearGradient>
        </defs>
      )}
      <ShapeParts shape={shape} color={gradient ? `url(#${id})` : color} />
    </svg>
  )
}
