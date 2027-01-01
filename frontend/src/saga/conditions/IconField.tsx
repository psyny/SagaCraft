import { useState } from 'react'
import Popover, { anchorOf, type Anchor } from '../../components/Popover'
import ShapeGlyph from './ShapeGlyph'
import ShapePicker from './ShapePicker'
import { shapeOf } from './shapes'

/**
 * Picking an icon (plan 149): a button showing the shape picked (or "No icon") that opens the library to search, and
 * one to take the icon away. For a value's icon and an action's.
 */
export default function IconField({ value, color, label, onPick }: {
  value?: string | null; color?: string | null; label: string; onPick: (key: string | null) => void
}) {
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const shape = shapeOf(value)
  const tint = color || 'var(--text)'
  return (
    <span className="icon-field">
      <button type="button" className="small icon-field-pick" aria-label={label} aria-haspopup="listbox" aria-expanded={Boolean(anchor)}
        onClick={(e) => setAnchor(anchorOf(e.currentTarget))}>
        {shape ? <><ShapeGlyph shape={shape} color={tint} /> {shape.name}</> : 'No icon'}
      </button>
      {shape && <button type="button" className="small ghost" aria-label={`${label}: none`} title="No icon" onClick={() => onPick(null)}>✕</button>}
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} className="shape-pop">
          <ShapePicker value={value} color={tint} background="var(--panel-2)" onPick={(key) => { onPick(key); setAnchor(null) }} />
        </Popover>
      )}
    </span>
  )
}

/** An action's icon before its name (nothing when it has none). */
export function ActionIcon({ icon, color }: { icon?: string | null; color?: string | null }) {
  return shapeOf(icon) ? <ShapeGlyph shape={icon} color={color || 'currentColor'} className="action-icon" /> : null
}
