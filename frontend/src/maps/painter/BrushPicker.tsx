/**
 * The brush picker (plan 79), every painter tool's first button: the brush's picture and name. It opens **Pick a
 * brush**: the theme (the map's: changing it changes the map's) and the tool's categories on top, then the category's
 * brushes as cards (their picture as the map draws them, their name) in a scrollable tray, the current one marked. A
 * click on a card picks it and closes the window. Pictures come as they're drawn (painter/thumbnails.ts); meanwhile,
 * and where they can't be, a card shows the brush's three colours.
 */
import { useState } from 'react'
import type { MapKind, PaintPack, PaintType } from '../../api/types'

type Named = { key: string; name: string }
import Modal from '../../components/Modal'
import { useBrushPicture } from './thumbnails'

function Picture({ pack, type, kind, className }: { pack: PaintPack; type: PaintType; kind: MapKind; className: string }) {
  const url = useBrushPicture(pack, type, kind)
  const [a, b, c] = type.colors
  return url
    ? <img className={className} src={url} alt="" draggable={false} />
    : <span className={`${className} brush-swatch`} style={{ background: `linear-gradient(135deg, ${a} 0 52%, ${b} 52% 76%, ${c} 76%)` }} />
}

export default function BrushPicker({ pack, kind, themes, theme, setTheme, categories, category, types, current, onPick }: {
  pack: PaintPack
  kind: MapKind
  themes: Named[]
  theme: string
  setTheme: (key: string) => void
  /** The tool's categories offered (in the theme, for the map kind). */
  categories: Named[]
  /** The current brush's category. */
  category: string
  /** The tool's brushes offered. */
  types: PaintType[]
  current: PaintType | null
  onPick: (type: PaintType) => void
}) {
  const [open, setOpen] = useState(false)
  const [browsing, setBrowsing] = useState(category)
  const shown = categories.some((c) => c.key === browsing) ? browsing : categories.some((c) => c.key === category) ? category : categories[0]?.key
  const show = () => { setBrowsing(category); setOpen(true) }
  return (
    <>
      <button type="button" className="map-tool menu-tool brush-button" aria-haspopup="dialog" title="Pick a brush"
        aria-label={current ? `Type: ${current.name}` : 'Pick a brush'} onClick={show}>
        {current && <Picture pack={pack} type={current} kind={kind} className="brush-mini" />}
        <span className="map-tool-text">{current ? current.name : 'No brushes for this theme and map kind'}</span>
        <span className="caret">▾</span>
      </button>
      <Modal open={open} title="Pick a brush" onClose={() => setOpen(false)} wide className="brush-picker-modal">
        <div className="brush-picker" role="dialog" aria-label="Pick a brush">
          <div className="brush-picker-head">
            {themes.length > 1 && (
              <div className="segmented" role="group" aria-label="Theme">
                {themes.map((t) => (
                  <button key={t.key} type="button" className={t.key === theme ? 'on' : ''} aria-pressed={t.key === theme} onClick={() => setTheme(t.key)}>{t.name}</button>
                ))}
              </div>
            )}
            <div className="brush-categories" role="group" aria-label="Category">
              {categories.map((c) => (
                <button key={c.key} type="button" className={`chip ${c.key === shown ? 'on' : ''}`} aria-pressed={c.key === shown}
                  onClick={() => setBrowsing(c.key)}>{c.name}</button>
              ))}
            </div>
          </div>
          {categories.length === 0 ? <p className="muted">No brushes for this theme and map kind: try another theme.</p> : (
            <div className="brush-tray" aria-label="Brushes">
              {types.filter((t) => t.category === shown).map((t) => (
                <button key={t.key} type="button" className={`brush-card ${t.key === current?.key ? 'on' : ''}`}
                  aria-pressed={t.key === current?.key} title={t.name} onClick={() => { onPick(t); setOpen(false) }}>
                  <span className="brush-picture"><Picture pack={pack} type={t} kind={kind} className="brush-preview" /></span>
                  <span className="brush-name">{t.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
