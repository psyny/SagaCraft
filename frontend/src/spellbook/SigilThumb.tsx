/**
 * A spell's sigil, small and still, for a list (plan 134). Asked for when it comes into view; an empty place until
 * the picture is there, and when it can't be drawn.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { SigilSpell } from './frame'
import { sigilPicture } from './sigilPictures'

/** True where every picture is wanted at once, in view or not (pages about to be printed). */
export const EagerSigils = createContext(false)

export default function SigilThumb({ spell, level, className }: { spell: SigilSpell; level?: number; className?: string }) {
  const place = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const eager = useContext(EagerSigils)
  const key = `${spell.id}:${level ?? spell.level}`
  useEffect(() => {
    let on = true
    setUrl(null)
    const ask = () => { sigilPicture(spell, level).then((found) => { if (on) setUrl(found) }) }
    const element = place.current
    if (eager || !element || typeof IntersectionObserver === 'undefined') { ask(); return () => { on = false } }
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { seen.disconnect(); ask() }
    }, { rootMargin: '200px' })
    seen.observe(element)
    return () => { on = false; seen.disconnect() }
  }, [key, eager]) // eslint-disable-line react-hooks/exhaustive-deps
  const style = (spell.sigil_params.style ?? {}) as { color_1?: unknown }
  const glow = typeof style.color_1 === 'string' ? style.color_1 : undefined
  return (
    <span ref={place} className={`sigil-thumb ${url ? 'drawn' : ''} ${className ?? ''}`} aria-hidden="true" style={glow ? ({ '--sigil-glow': glow } as React.CSSProperties) : undefined}>
      {url && <img src={url} alt="" draggable={false} />}
    </span>
  )
}
