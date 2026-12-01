import { shapeOf, type ConditionShape } from './shapes'

/** A library shape's parts, in `color`, for an SVG drawn on its 24 x 24 box (plan 91). */
export function ShapeParts({ shape, color }: { shape: ConditionShape; color: string }) {
  return (
    <>
      {shape.parts.map((part, i) => part.w
        ? <path key={i} d={part.d} fill="none" stroke={color} strokeWidth={part.w} strokeLinecap="round" strokeLinejoin="round" />
        : <path key={i} d={part.d} fill={color} fillRule="evenodd" />)}
    </>
  )
}

/** A library shape as an icon (null when the key isn't one: the caller shows the letter). */
export default function ShapeGlyph({ shape, color = 'currentColor', className = '' }: { shape: string | ConditionShape | null | undefined; color?: string; className?: string }) {
  const found = typeof shape === 'string' || shape == null ? shapeOf(shape) : shape
  if (!found) return null
  return (
    <svg className={`shape-glyph ${className}`} viewBox="0 0 24 24" aria-hidden focusable="false">
      <ShapeParts shape={found} color={color} />
    </svg>
  )
}
