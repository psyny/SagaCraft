/**
 * EFX - Actions (plans 122, 139, backend set_types/ability_efx.py). What was just done is shown to everyone, then
 * goes, as its kind is set up: a spell's sigil (drawn by the spellbook's sigil player, in a frame) or its name in
 * words, over a dark film, on the character's card in the Actors Scene or at the centre. One at a time, in order. It
 * never catches clicks.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { listen, sigilUrl, tell } from '../../../spellbook/frame'
import type { SetViewProps } from '../../types'
import { captionOf, detailOf, drawsSigil, KINDS, placeOf, toPlay, type AbilityEfxContent, type AbilityUse, type Box } from './types'

/** The caster's card on this Stage, in the Set's own pixels (the Stage may be zoomed). */
function cardBox(root: HTMLElement, use: AbilityUse): Box | null {
  const own = root.getBoundingClientRect()
  const scale = root.offsetWidth ? own.width / root.offsetWidth : 1
  for (const id of use.actor_ids ?? []) {
    const card = document.querySelector(`[data-card-id="${id}"]`)
    const r = card?.getBoundingClientRect()
    if (!r || !r.width || !scale) continue
    return { left: (r.left - own.left) / scale, top: (r.top - own.top) / scale, width: r.width / scale, height: r.height / scale }
  }
  return null
}

export default function AbilityEfxView({ set, mode }: SetViewProps) {
  const content = set.content as AbilityEfxContent
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const seen = useRef<Set<number> | null>(null)
  const [queue, setQueue] = useState<AbilityUse[]>([])
  const [ready, setReady] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [box, setBox] = useState<{ box: Box; on: 'caster' | 'center' } | null>(null)
  const now = queue[0] ?? null
  const settings = now ? content.kinds?.[now.kind] ?? null : null
  const drawn = drawsSigil(settings, now)
  // The sigil player is there while some kind draws sigils
  const sigils = KINDS.some((k) => content.kinds?.[k.key]?.style === 'sigil' && content.kinds[k.key].mode !== 'none')

  // New uses join the line (what was there when this browser arrived is history)
  useEffect(() => {
    const first = seen.current === null
    if (first) seen.current = new Set()
    const fresh = toPlay(content.uses ?? [], seen.current!, first)
    for (const use of content.uses ?? []) seen.current!.add(use.id)
    if (fresh.length) setQueue((q) => [...q, ...fresh])
    // Cleared by the DM: what's showing goes
    if (!(content.uses ?? []).length) { setQueue([]); tell(frame.current?.contentWindow, { type: 'sc.clear' }) }
  }, [content.uses])

  const next = (id: number) => {
    setLeaving(true)
    window.setTimeout(() => { setLeaving(false); setQueue((q) => (q[0]?.id === id ? q.slice(1) : q)) }, 350)
  }
  const done = useRef(next)
  done.current = next

  // The sigil player: started once, told each sigil, says when one has gone
  useEffect(() => listen(() => frame.current?.contentWindow, (message) => {
    if (message.type === 'sc.ready') tell(frame.current?.contentWindow, { type: 'sc.boot', mode: 'sigil', state: {} })
    if (message.type === 'sc.player') setReady(true)
    if (message.type === 'sc.done') done.current(message.id)
  }), [])

  useLayoutEffect(() => {
    if (!now || !settings || !root.current) return setBox(null)
    setBox(placeOf(settings, set.width, root.current.offsetHeight || set.height, cardBox(root.current, now)))
  }, [now?.id, settings?.mode, settings?.size, set.width, set.height]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!now) return
    if (!settings) { done.current(now.id); return }
    if (!drawn) {  // in words
      const timer = window.setTimeout(() => done.current(now.id), (settings.seconds + 1) * 1000)
      return () => window.clearTimeout(timer)
    }
    if (!ready) {  // the player isn't there yet: it gets a moment, then the line moves
      const timer = window.setTimeout(() => done.current(now.id), 12000)
      return () => window.clearTimeout(timer)
    }
    tell(frame.current?.contentWindow, {
      type: 'sc.cast', id: now.id, spell: now.spell, level: now.level, animate: settings.animate, particles: settings.particles,
      seconds: settings.seconds, draw: settings.draw,
    })
    // The player says when it's done; should it not, the line still moves
    const timer = window.setTimeout(() => done.current(now.id), (settings.seconds + settings.draw + 9) * 1000)
    return () => window.clearTimeout(timer)
  }, [now?.id, ready, drawn]) // eslint-disable-line react-hooks/exhaustive-deps

  const caption = now && settings && (settings.names || !drawn) ? captionOf(now) : null
  const detail = now && !drawn ? detailOf(now) : ''
  const showing = Boolean(now && settings && box && !leaving && (!drawn || ready))
  return (
    <div ref={root} className="ability-efx" data-testid="ability-efx">
      {mode === 'build' && !now && (
        <div className="panel-empty efx-empty">What is done shows here: a spell cast from a sheet, an action run (try it: Test, in its settings)</div>
      )}
      <div className={`ability-use on-${box?.on ?? 'center'} ${drawn ? 'as-sigil' : 'as-info'} ${showing ? 'showing' : ''}`} aria-hidden={!showing}
        style={{ ...(box?.box ?? { left: 0, top: 0, width: 0, height: 0 }), ['--film' as string]: String((settings?.film ?? 80) / 100), ['--use-color' as string]: now?.color || '#e8d5a3' }}>
        <div className="ability-film" />
        {/* Kept loaded while the Set is on the Stage: a sigil starts at once */}
        {sigils && content.player && (
          <iframe ref={frame} className="ability-sigil" title="Spell sigil" src={sigilUrl(content.player)} sandbox="allow-scripts" tabIndex={-1}
            style={{ visibility: drawn ? 'visible' : 'hidden' }} />
        )}
        {now && !drawn && (
          <div className="ability-info">
            {caption?.who && box?.on !== 'caster' && <span className="ability-who" role="status">{caption.who}</span>}
            <div className="ability-name">{now.name}</div>
            {(detail || caption?.level) && <div className="ability-detail">{[detail, caption?.level].filter(Boolean).join(' · ')}</div>}
          </div>
        )}
        {caption && drawn && (
          <div className="ability-caption" role="status">
            {caption.who && box?.on !== 'caster' && <span className="ability-who">{caption.who}</span>}
            <strong>{caption.what}</strong>
            {caption.level && <span className="ability-level">{caption.level}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
