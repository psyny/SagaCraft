/**
 * A spell's sigil, drawn by the spellbook's sigil player in a frame (plan 124): wherever a spell is read. It is
 * drawn in once, then stays. The player's version is asked once per visit (`sigilVersion`).
 */
import { useEffect, useRef, useState } from 'react'
import { request } from '../api/client'
import { listen, sigilUrl, tell, type SigilSpell } from './frame'

let version: Promise<string> | null = null
/** The sigil player's version (its address changes when the player does). */
export function sigilVersion(): Promise<string> {
  if (!version) {
    version = request<{ sigil: string }>('/api/spellbooks/versions').then((v) => v.sigil)
    version.catch(() => { version = null })
  }
  return version
}

/** What of an archetype draws a sigil: its `data` under the key its category names (the server's `sigil`). */
export function sigilSpell(archetype: { key: string; name: string; data?: Record<string, unknown> }, key: string | undefined): SigilSpell | null {
  const params = key ? archetype.data?.[key] : null
  if (!params || typeof params !== 'object') return null
  const sigil = params as Record<string, unknown>
  if (!Array.isArray(sigil.essence_top) || !sigil.essence_top.length) return null
  // The sigil's own level (plan 137: a book whose spells have no levels says which frame each is drawn in), or the spell's
  const own = typeof sigil.level === 'number' && Number.isFinite(sigil.level)
  const level = own ? (sigil.level as number) : Number(archetype.data?.level)
  return {
    id: (archetype.data?.id as number | string | undefined) ?? archetype.key, name: archetype.name,
    level: Number.isFinite(level) ? level : 0, school: String(sigil.school ?? archetype.data?.school ?? ''), sigil_params: sigil,
    ...(own ? { fixed: true } : {}),
  }
}

/** What a sigil is drawn from, in words: "Fire · Burst · far · burst". */
export function sigilWords(spell: SigilSpell): { essence: string[]; intent: string[]; reach: string; flow: string } {
  const p = spell.sigil_params as { essence_top?: unknown; intent_top?: unknown; reach?: unknown; flow?: unknown }
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : [])
  return { essence: list(p.essence_top), intent: list(p.intent_top), reach: String(p.reach ?? ''), flow: String(p.flow ?? '') }
}

export default function SigilView({ spell, level, animate = true, particles = false, className }: { spell: SigilSpell; level?: number; animate?: boolean; particles?: boolean; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [player, setPlayer] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => { let on = true; sigilVersion().then((v) => { if (on) setPlayer(v) }).catch(() => undefined); return () => { on = false } }, [])
  useEffect(() => listen(() => frame.current?.contentWindow, (message) => {
    if (message.type === 'sc.ready') tell(frame.current?.contentWindow, { type: 'sc.boot', mode: 'sigil', state: {} })
    if (message.type === 'sc.player') setReady(true)
  }), [])
  const key = `${spell.id}:${level ?? spell.level}`
  useEffect(() => {
    if (!ready) return
    // It stays: a day is longer than anyone reads a spell
    tell(frame.current?.contentWindow, { type: 'sc.cast', id: 1, spell, level: level ?? spell.level, animate, particles, seconds: 86400 })
  }, [ready, key, animate]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`sigil-view ${className ?? ''}`} role="img" aria-label={`${spell.name}'s sigil`}>
      {player && <iframe ref={frame} title={`${spell.name}'s sigil`} src={sigilUrl(player)} sandbox="allow-scripts" tabIndex={-1} />}
    </div>
  )
}
