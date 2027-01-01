/**
 * EFX - Actions (plans 122, 139, backend set_types/ability_efx.py). What was just done is shown to everyone, then
 * goes, as its kind is set up: a spell's sigil (drawn by the spellbook's sigil player, in a frame) or its name in
 * words, over a dark film, on the character's card in the Actors Scene or at the centre. One at a time, in order. It
 * never catches clicks.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { nameOutline } from '../../../color/theory'
import ActionEffectPlayer, { type PlayTarget } from '../../../efx/actions/ActionEffectPlayer'
import { listen, sigilUrl, tell } from '../../../spellbook/frame'
import type { SetViewProps } from '../../types'
import { captionOf, detailOf, KINDS, placeOf, styleOf, toPlay, type AbilityEfxContent, type AbilityUse, type Box } from './types'

/** The caster's card on this Stage, in the Set's own pixels (the Stage may be zoomed). */
function cardBox(root: HTMLElement, use: Pick<AbilityUse, 'actor_ids'>): Box | null {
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

/** Is one of these actors drawn as a standee (a cutout: nothing behind it to darken)? */
function onStandee(ids: number[]): boolean {
  return ids.some((id) => document.querySelector(`[data-card-id="${id}"] .standee-clip`))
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
  // Plan 144: done by several characters at once (a group's action reached them): in words on each one's card
  const [others, setOthers] = useState<Box[]>([])
  // Shown on a standee: no film (the character is a cutout)
  const [bare, setBare] = useState(false)
  const now = queue[0] ?? null
  const settings = now ? content.kinds?.[now.kind] ?? null : null
  const style = styleOf(settings, now, content.effects)
  const drawn = style === 'sigil'
  const simple = style === 'simple'
  const effect = simple && now ? content.effects?.[String(now.effect)] ?? null : null
  // Plan 141: where a Simplified effect plays: on every character it was done by that has a card here, else the middle
  const [plays, setPlays] = useState<PlayTarget[]>([])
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
    if (!now || !settings || !root.current) { setPlays([]); setOthers([]); return setBox(null) }
    const height = root.current.offsetHeight || set.height
    const first = placeOf(settings, set.width, height, cardBox(root.current, now))
    // Plan 145: what a group's action made characters do shows on them: none of them here, nothing shows
    if (now.grouped && settings.mode === 'caster' && first.on !== 'caster') { setPlays([]); setOthers([]); setBox(null); done.current(now.id); return }
    setBox(first)
    const cutout = onStandee([...(now.actor_ids ?? []), ...(now.targets ?? []).flatMap((t) => t.actor_ids ?? [])])
    setBare(cutout && first.on === 'caster')
    const rest: Box[] = []
    if (first.on === 'caster' && !simple && !drawn) {
      for (const target of now.targets ?? []) {
        const placed = placeOf(settings, set.width, height, cardBox(root.current, target))
        if (placed.on === 'caster' && (placed.box.left !== first.box.left || placed.box.top !== first.box.top)) rest.push(placed.box)
      }
    }
    setOthers(rest)
    if (!simple) return setPlays([])
    const tints = (target?: NonNullable<AbilityUse['targets']>[number]) => ({ player: target?.player ?? now.color, group: target?.group, archetype: now.tint })
    const found: PlayTarget[] = []
    if (settings.mode === 'caster') {
      for (const target of now.targets ?? []) {
        const card = cardBox(root.current, target)
        if (card && card.width > 8 && card.height > 8) found.push({ box: card, tints: tints(target), seed: now.id + target.resource_id * 7919 })
      }
    }
    setBare(cutout && found.length > 0)
    if (!found.length) {
      // The middle: a card's shape, so an effect built for a character looks itself
      const tall = Math.max(60, (Math.min(set.width, height) * settings.size) / 100)
      found.push({ box: { left: (set.width - tall * 0.72) / 2, top: (height - tall) / 2, width: tall * 0.72, height: tall }, tints: tints(now.targets?.[0]), seed: now.id })
    }
    setPlays(found)
  }, [now?.id, simple, settings?.mode, settings?.size, set.width, set.height]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!now) return
    if (!settings) { done.current(now.id); return }
    if (simple) {  // the effect says when it has played; should it not, the line still moves
      const timer = window.setTimeout(() => done.current(now.id), 12000)
      return () => window.clearTimeout(timer)
    }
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
  }, [now?.id, ready, drawn, simple]) // eslint-disable-line react-hooks/exhaustive-deps

  const caption = now && settings && (settings.names || !drawn) ? captionOf(now) : null
  const detail = now && !drawn ? detailOf(now) : ''
  const showing = Boolean(now && settings && box && !leaving && !simple && (!drawn || ready))
  const height = root.current?.offsetHeight || set.height
  const film = (fallback: number) => String(bare ? 0 : (settings?.film ?? fallback) / 100)
  // Words in the colour of whoever did it, with that colour's outline (the one rule: nameOutline)
  const ink = now?.color || '#e8d5a3'
  const inked = { ['--use-color' as string]: ink, ['--use-outline' as string]: nameOutline(ink) }
  return (
    <div ref={root} className="ability-efx" data-testid="ability-efx">
      {mode === 'build' && !now && (
        <div className="panel-empty efx-empty">What is done shows here: a spell cast from a sheet, an action run (try it: Test, in its settings)</div>
      )}
      {/* Plan 141: a Simplified effect, on each character's card at once */}
      {simple && now && effect && plays.map((play, i) => (
        <div key={`${now.id}/${i}`} className={`ability-simple ${leaving ? '' : 'showing'}`} data-testid="ability-simple"
          style={{ ...play.box, ['--film' as string]: film(0), ['--use-color' as string]: now.tint || now.color || '#e8d5a3' }}>
          <div className="ability-film" />
          {effect.level && typeof now.level === 'number' && now.level > 0 && <span className="ability-simple-level">{now.level}</span>}
          {settings?.names && <span className="ability-simple-name" role="status">{now.name}</span>}
        </div>
      ))}
      {simple && now && effect && plays.length > 0 && (
        <ActionEffectPlayer effect={effect} targets={plays} width={set.width} height={height} playId={now.id} onDone={(id) => done.current(Number(id))} />
      )}
      <div className={`ability-use on-${box?.on ?? 'center'} ${drawn ? 'as-sigil' : 'as-info'} ${showing ? 'showing' : ''}`} aria-hidden={!showing}
        style={{ ...(box?.box ?? { left: 0, top: 0, width: 0, height: 0 }), ['--film' as string]: film(80), ...inked }}>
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
      {now && showing && others.map((place, i) => (
        <div key={`${now.id}/${i}`} className="ability-use on-caster as-info showing" data-testid="ability-use-other"
          style={{ ...place, ['--film' as string]: film(80), ...inked }}>
          <div className="ability-film" />
          <div className="ability-info">
            <div className="ability-name">{now.name}</div>
            {detail && <div className="ability-detail">{detail}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}
