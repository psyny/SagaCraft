/**
 * A spell's sigil as a small picture that opens large (plan 130): drawn in again, with what it is drawn from, and
 * at each level the spell can be cast at (the frame grows with the level).
 */
import { useEffect, useState } from 'react'
import Modal from '../components/Modal'
import type { SigilSpell } from './frame'
import SigilThumb from './SigilThumb'
import SigilView, { sigilWords } from './SigilView'
import { legend, sigilSymbols, type SigilSymbols } from './symbols'

/** The highest level the sigil player has a frame for. */
export const TOP_SIGIL_LEVEL = 9

/** `still`: the small one is a plain picture (its lines in the spell's colour, nothing moving); opened, it is drawn in as ever. */
export default function SigilButton({ spell, className, still }: { spell: SigilSpell; className?: string; still?: boolean }) {
  const [open, setOpen] = useState(false)
  const [level, setLevel] = useState(spell.level)
  const words = sigilWords(spell)
  // Plan 138: opened, it is read with what its symbols mean (their words alone until the meanings are there)
  const [symbols, setSymbols] = useState<SigilSymbols | null>(null)
  useEffect(() => {
    if (!open || symbols) return
    let on = true
    void sigilSymbols().then((found) => { if (on && found) setSymbols(found) })
    return () => { on = false }
  }, [open, symbols])
  const rows = symbols ? legend(spell, symbols) : []
  const levels = Array.from({ length: Math.max(0, TOP_SIGIL_LEVEL - spell.level) + 1 }, (_, i) => spell.level + i)
  return (
    <>
      <button type="button" className={`sigil-open ${className ?? ''}`} title={`${spell.name}'s sigil: see it drawn`} aria-label={`${spell.name}'s sigil: see it drawn`}
        onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setLevel(spell.level); setOpen(true) }}>
        {still ? <SigilThumb spell={spell} large className="sigil-still" /> : <SigilView spell={spell} />}
      </button>
      {open && (
        <Modal open title={`${spell.name}'s sigil`} onClose={() => setOpen(false)} className="sigil-modal">
          <div className="sigil-large">
            <SigilView key={level} spell={spell} level={level} particles className="sigil-large-view" />
            {rows.length > 0 ? (
              <dl className="sigil-legend">
                {rows.map((row) => <div key={`${row.label}-${row.name}`}><dt>{row.label}</dt><dd><strong>{row.name}</strong> {row.meaning}</dd></div>)}
              </dl>
            ) : (
            <p className="sigil-words">
              {words.essence.map((e) => <span key={e} className="chip small">{e}</span>)}
              {words.intent.map((i) => <span key={i} className="chip small">{i}</span>)}
              {words.reach && <span className="muted small">reach: {words.reach}</span>}
              {words.flow && <span className="muted small">flow: {words.flow}</span>}
            </p>
            )}
            {spell.level > 0 && levels.length > 1 && !spell.fixed && (
              <div className="sigil-levels" role="group" aria-label="The level it is cast at">
                <span className="muted small">Cast at level</span>
                {levels.map((n) => (
                  <button key={n} type="button" className={`chip small ${n === level ? 'on' : ''}`} aria-pressed={n === level} onClick={() => setLevel(n)}>{n}</button>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
