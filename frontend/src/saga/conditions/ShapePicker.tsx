/**
 * The shape picker (plan 91): the library's shapes, searched by name and tags ("fire", "fear", "modern", "sci-fi"),
 * each drawn in the condition's colours. Enter picks the first one found.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import ShapeGlyph from './ShapeGlyph'
import { searchShapes, SHAPES } from './shapes'

const ERA = { modern: 'Modern', future: 'Futuristic' } as const

export default function ShapePicker({ value, color, background, onPick }: {
  value?: string | null; color: string; background: string; onPick: (key: string) => void
}) {
  const [query, setQuery] = useState('')
  const found = useMemo(() => searchShapes(query), [query])
  // Focused once its popover shows (hidden while it's placed, it can't take focus as it mounts); not on touch screens
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: fine)').matches) return
    const timer = window.setTimeout(() => field.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div className="shape-picker">
      <input ref={field} type="search" className="shape-search" placeholder={`Search ${SHAPES.length} shapes: fire, fear, modern, sci-fi…`}
        aria-label="Search shapes" value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); onPick(found[0].key) } }} />
      {found.length === 0 ? <p className="muted small">No shape for “{query}”.</p> : (
        <div className="shape-grid" role="listbox" aria-label="Shapes">
          {found.map((shape) => (
            <button key={shape.key} type="button" role="option" aria-selected={shape.key === value} aria-label={shape.name}
              className={`shape-option ${shape.key === value ? 'on' : ''}`} title={`${shape.name}${shape.era ? ` (${ERA[shape.era]})` : ''}: ${shape.tags.join(', ')}`}
              onClick={() => onPick(shape.key)}>
              <span className="shape-swatch" style={{ background, boxShadow: `inset 0 0 0 1.5px ${color}` }}><ShapeGlyph shape={shape} color={color} /></span>
              <span className="shape-name">{shape.name}</span>
              {shape.era && <span className="shape-era">{ERA[shape.era]}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
