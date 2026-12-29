/**
 * Tokens (plan 105): how the DM lets players build. A character token (a level, maybe a type) lets its player create
 * one; a level-up opens a character one level further; a reset clears a character down to who it is, to be built
 * again to a level (asked first: it can't be undone); picks add to one of the creation's choices. An unused one is
 * taken back with ✕.
 */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { CharacterGroup, TokensOverview } from '../api/types'
import Modal from '../components/Modal'
import { useSaga } from './SagaContext'

const SESSION_WORDS = { create: 'being created', level: 'levelling up', reset: 'being rebuilt' } as const

/** A character's level in words: "level 3", "level 3 → 4" while a level-up waits. */
export function levelWords(level: number | null, allowed: number | null): string {
  if (level === null) return ''
  return allowed !== null && allowed > level ? `level ${level} → ${allowed}` : `level ${level}`
}

/** A player's tokens and characters in a line (the Members page; they're given under Characters → Tokens). */
export function MemberTokens({ memberId }: { memberId: number }) {
  const { sagaId, tokensVersion, isAdmin } = useSaga()
  const [data, setData] = useState<TokensOverview | null>(null)
  useEffect(() => {
    if (isAdmin) api.tokens(sagaId).then(setData).catch(() => undefined)
  }, [sagaId, tokensVersion, isAdmin])
  if (!data) return null
  const tokens = data.tokens.filter((t) => t.member_id === memberId)
  const characters = data.characters.filter((c) => c.member_ids.includes(memberId))
  const words = [
    ...tokens.map((t) => `a character token${t.level ? ` (level ${t.level})` : ''}`),
    ...characters.map((c) => `${c.name ?? '???'}${c.level !== null ? `, ${levelWords(c.level, c.allowed)}` : ''}${c.open ? ` (${SESSION_WORDS[c.open]})` : ''}`),
  ]
  return words.length ? <div className="muted small">{words.join(' · ')}</div> : null
}

export default function TokensWindow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sagaId, tokensVersion } = useSaga()
  const [data, setData] = useState<TokensOverview | null>(null)
  const [parties, setParties] = useState<CharacterGroup[]>([])
  const [error, setError] = useState('')
  const [level, setLevel] = useState<Record<number, number>>({})
  const [type, setType] = useState('')
  const [newRolls, setNewRolls] = useState(false)
  // The character about to be reset, and the level it will be built to (asked before anything is cleared)
  const [resetting, setResetting] = useState<{ id: number; level: number } | null>(null)
  const load = useCallback(() => api.tokens(sagaId).then(setData).catch((e: Error) => setError(e.message)), [sagaId])
  useEffect(() => {
    if (!open) return
    void load()
    api.characterGroups(sagaId).then((list) => setParties(list.filter((g) => g.player_party))).catch(() => undefined)
  }, [open, load, sagaId, tokensVersion])
  const run = (call: Promise<TokensOverview>) => { setError(''); call.then(setData).catch((e: Error) => setError(e.message)) }
  if (!open) return null
  const levels = data?.levels ?? false
  // A new token starts at the party's level (the highest a player's character has)
  const partyLevel = Math.max(1, ...(data?.characters ?? []).map((c) => c.level ?? 0))
  return (
    <Modal open title="Tokens" onClose={onClose} className="tokens-modal">
      {error && <div className="error">{error}</div>}
      {!data ? <p className="muted">Loading…</p> : (
        <div className="tokens-window">
          <p className="muted small">Players build their own characters with what you give here. You're told when a token is used; nothing waits for your approval.</p>
          {!levels && <p className="muted small">This Saga's template doesn't say what a level is (Template → Creation): character tokens make a character, and "＋ pick" gives one more pick in a choice.</p>}
          {levels && parties.length > 0 && (
            <div className="button-row">
              {parties.map((g) => <button key={g.id} className="primary" onClick={() => run(api.levelUp(sagaId, { group_id: g.id }))}>⬆ Level up {g.name}</button>)}
            </div>
          )}
          {data.types.length > 1 && (
            <label className="inline small">New characters are
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">the player's choice</option>
                {data.types.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
              </select></label>
          )}
          {(data.members ?? []).map((m) => {
            const tokens = data.tokens.filter((t) => t.member_id === m.id)
            const characters = data.characters.filter((c) => c.member_ids.includes(m.id))
            const wanted = level[m.id] ?? partyLevel
            return (
              <section key={m.id} className="tokens-member">
                <header>
                  <span className="tokens-dot" style={{ background: m.color }} aria-hidden />
                  <strong>{m.name}</strong>
                  {tokens.map((t) => (
                    <span key={t.id} className="chip small">
                      Character{t.level ? ` · level ${t.level}` : ''}{t.type ? ` · ${data.types.find((x) => x.key === t.type)?.name ?? t.type}` : ''}
                      <button type="button" className="chip-x" aria-label={`Take ${m.name}'s character token back`} onClick={() => run(api.takeToken(sagaId, t.id))}>✕</button>
                    </span>
                  ))}
                  <span className="spacer" />
                  {levels && (
                    <label className="inline small">level
                      <input type="number" min={1} max={30} value={wanted} aria-label={`${m.name}: the new character's level`}
                        onChange={(e) => setLevel({ ...level, [m.id]: Math.max(1, Math.min(30, Math.round(Number(e.target.value)) || 1)) })} /></label>
                  )}
                  <button className="small" onClick={() => run(api.giveToken(sagaId, m.id, levels ? wanted : null, type || null))}>＋ Character token</button>
                </header>
                {characters.map((c) => (
                  <div key={c.id} className="tokens-character">
                    <span className="tokens-name">{c.name ?? '???'} <span className="muted small">{levelWords(c.level, c.allowed)}</span></span>
                    {c.open && <span className="chip small on">{SESSION_WORDS[c.open]}
                      <button type="button" className="chip-x" aria-label={`Take back what's open on ${c.name}`} title="Take it back: its choices are locked as they are"
                        onClick={() => run(api.tokenClose(sagaId, c.id))}>✕</button></span>}
                    {Object.entries(c.extra).map(([path, n]) => (
                      <span key={path} className="chip small">{n > 0 ? '+' : ''}{n} {data.slots.find((s) => `*:${s.key}` === path)?.name ?? path}
                        <button type="button" className="chip-x" aria-label="Take it back" onClick={() => run(api.tokenPoints(sagaId, c.id, path.slice(2), -n))}>✕</button></span>
                    ))}
                    <span className="spacer" />
                    {levels && <button className="small" onClick={() => run(api.levelUp(sagaId, { resource_ids: [c.id] }))}>⬆ Level up</button>}
                    <button className="small" title="Cleared down to its name, pictures and players, to be built again"
                      onClick={() => setResetting(resetting?.id === c.id ? null : { id: c.id, level: Math.max(1, c.level ?? 0, c.allowed ?? 0) })}>↺ Reset</button>
                    {data.slots.length > 0 && (
                      <select className="small" value="" aria-label={`Give ${c.name} one more pick`} onChange={(e) => e.target.value && run(api.tokenPoints(sagaId, c.id, e.target.value, 1))}>
                        <option value="">＋ pick…</option>
                        {data.slots.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                      </select>
                    )}
                    {resetting?.id === c.id && (
                      <div className="tokens-reset" role="group" aria-label={`Reset ${c.name ?? 'this character'}`}>
                        <span className="small">Everything but its name, pictures and players is cleared: its choices, scores, values and inventory. This can't be undone.</span>
                        {levels && (
                          <label className="inline small">Built again to level
                            <input type="number" min={1} max={30} value={resetting.level} aria-label={`${c.name}: the level it's built again to`}
                              onChange={(e) => setResetting({ id: c.id, level: Math.max(1, Math.min(30, Math.round(Number(e.target.value)) || 1)) })} /></label>
                        )}
                        <label className="check small"><input type="checkbox" checked={newRolls} onChange={(e) => setNewRolls(e.target.checked)} /> Roll new scores too</label>
                        <span className="spacer" />
                        <button className="small" onClick={() => setResetting(null)}>Cancel</button>
                        <button className="small danger" onClick={() => { run(api.tokenReset(sagaId, c.id, levels ? resetting.level : null, newRolls)); setResetting(null) }}>Reset {c.name ?? 'it'}</button>
                      </div>
                    )}
                  </div>
                ))}
                {!characters.length && !tokens.length && <p className="muted small">No character yet.</p>}
              </section>
            )
          })}
          {!(data.members ?? []).length && <p className="muted">No players in this Saga yet (Saga → Members).</p>}
        </div>
      )}
    </Modal>
  )
}
