/**
 * Plan 108: a Saga's player colours.
 * - `PlayerColors` (Saga → Members, the DM): players pick from the Saga's swatches (add, remove, may they share one)
 *   or any colour (Custom); each swatch shows who has it. Every change saves at once.
 * - `ColorChoice` (Saga → User): a member's pick under those rules: a free swatch (a taken one shows whose and can't
 *   be picked), any colour in Custom. A DM always picks any colour: black and white (theirs alone) or a custom one.
 * The server checks every pick (services/access.py). See docs/concepts/sagas-and-access.md ("Player colours").
 */
import { useState } from 'react'
import { api } from '../api'
import type { Member, PlayerColorRules } from '../api/types'
import ColorPicker from '../components/ColorPicker'
import Segmented from '../components/Segmented'
import { useSaga } from './SagaContext'

/** Read where the server sends no rules: any colour. */
export const ANY_COLOR: PlayerColorRules = { mode: 'custom', swatches: [], repeat: true, dm: ['#ffffff', '#000000'] }
export const MAX_SWATCHES = 24
const DM_NAMES: Record<string, string> = { '#ffffff': 'White', '#000000': 'Black' }

/** Pure: the players on a colour (only players hold one), but one member. */
export function holders(members: Member[], color: string, butId?: number): Member[] {
  return members.filter((m) => m.role === 'player' && m.id !== butId && m.color.toLowerCase() === color)
}

/** Pure: members on a colour that isn't their role's to pick (kept until they pick another). */
export function offPalette(members: Member[], rules: PlayerColorRules): Member[] {
  return members.filter((m) => m.role !== 'admin' && !rules.swatches.includes(m.color.toLowerCase()))
}

const names = (members: Member[]) => members.map((m) => m.display_name).join(', ')

export default function PlayerColors({ act }: { act: (action: () => Promise<unknown>) => Promise<boolean> }) {
  const { sagaId, saga } = useSaga()
  const rules = saga.player_colors ?? ANY_COLOR
  const [draft, setDraft] = useState('#c05ad8')
  const save = (changes: Partial<Omit<PlayerColorRules, 'dm'>>) => void act(() => api.updatePlayerColors(sagaId, changes))
  const color = draft.toLowerCase()
  const refused = rules.dm.includes(color) ? 'Black and white are the DMs\'' : rules.swatches.includes(color) ? 'Already a swatch'
    : rules.swatches.length >= MAX_SWATCHES ? `At most ${MAX_SWATCHES} colours` : ''
  const kept = offPalette(saga.members, rules)

  return (
    <section className="panel player-colors">
      <h2>Player colours</h2>
      <p className="muted small">Each member's colour: their characters' token borders, their pings and dice. They pick it on Saga → User.</p>
      <Segmented<PlayerColorRules['mode']> value={rules.mode} options={[['swatches', 'Swatches'], ['custom', 'Custom']]}
        onChange={(mode) => mode !== rules.mode && save({ mode })} />
      {rules.mode === 'custom' ? (
        <p className="muted small">Everyone picks any colour; nothing stops two players from picking the same.</p>
      ) : (
        <>
          <ul className="player-swatches" aria-label="Player swatches">
            {rules.swatches.map((c) => {
              const who = holders(saga.members, c)
              return (
                <li key={c} className="player-swatch">
                  <span className="swatch-dot" style={{ background: c }} />
                  <span className={who.length ? '' : 'muted'}>{names(who) || 'Free'}</span>
                  <button type="button" className="chip-x" aria-label={`Remove ${c}`} disabled={rules.swatches.length < 2}
                    title={rules.swatches.length < 2 ? 'Keep at least one colour' : who.length ? `Remove (${names(who)} keeps it until they pick another)` : 'Remove'}
                    onClick={() => save({ swatches: rules.swatches.filter((s) => s !== c) })}>✕</button>
                </li>
              )
            })}
            {rules.dm.map((c) => (
              <li key={c} className="player-swatch reserved" title="Black and white are the DMs'">
                <span className="swatch-dot" style={{ background: c }} />
                <span className="muted">{DM_NAMES[c] ?? c}: DMs{saga.members.some((m) => m.role === 'admin' && m.color === c)
                  && ` (${names(saga.members.filter((m) => m.role === 'admin' && m.color === c))})`}</span>
              </li>
            ))}
          </ul>
          <div className="row player-swatch-add">
            <input type="color" value={draft} aria-label="New swatch colour" onChange={(e) => setDraft(e.target.value)} />
            <button type="button" className="small" disabled={Boolean(refused)} title={refused}
              onClick={() => save({ swatches: [...rules.swatches, color] })}>＋ Add this colour</button>
            {refused && <span className="muted small">{refused}</span>}
          </div>
          <label className="check">
            <input type="checkbox" checked={rules.repeat} onChange={(e) => save({ repeat: e.target.checked })} />
            Players may share a colour
          </label>
          {kept.length > 0 && (
            <div className="player-colors-kept">
              {kept.map((m) => (
                <span key={m.id} className="player-swatch">
                  <span className="swatch-dot" style={{ background: m.color }} />
                  {m.display_name}: custom colour
                </span>
              ))}
              <span className="muted small">Not one of the colours above: theirs until they pick another.</span>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** A member's colour pick (Saga → User) under the Saga's rules. */
export function ColorChoice({ rules, members, me, onPick }: {
  rules: PlayerColorRules; members: Member[]; me: Member | undefined; onPick: (color: string) => void
}) {
  const mine = (me?.color ?? '').toLowerCase()
  if (rules.mode === 'custom') return <ColorPicker label="Your colour" value={mine || '#d6a84a'} onChange={onPick} />
  const dm = me?.role === 'admin'
  const options = dm ? rules.dm : rules.swatches
  return (
    <div className="color-choice" role="group" aria-label="Your colour">
      {options.map((c) => {
        const who = dm ? [] : holders(members, c, me?.id)
        const taken = me?.role === 'player' && !rules.repeat && who.length > 0
        const label = dm ? DM_NAMES[c] ?? c : c
        return (
          <span key={c} className={`color-choice-item ${taken ? 'taken' : ''}`}>
            <button type="button" className={`swatch ${c === mine ? 'on' : ''}`} style={{ background: c }} disabled={taken}
              aria-pressed={c === mine} aria-label={`Your colour ${label}${who.length ? `, ${names(who)}'s` : ''}`}
              title={taken ? `${names(who)}'s` : who.length ? `Also ${names(who)}'s` : undefined} onClick={() => c !== mine && onPick(c)} />
            {who.length > 0 && <span className="muted small color-choice-who">{names(who)}</span>}
          </span>
        )
      })}
      {dm && <ColorPicker label="or any colour" value={mine || '#ffffff'} onChange={onPick} />}
      {!dm && mine && !options.includes(mine) && (
        <span className="muted small">Yours isn't one of this Saga's colours: it stays until you pick another.</span>
      )}
    </div>
  )
}
