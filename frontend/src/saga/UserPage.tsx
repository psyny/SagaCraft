/**
 * Saga → User (everyone): your account (password, sign out) and how you show in this Saga: your display name (plan 42:
 * each Saga's), your colour (your
 * characters' token borders, pings; picked under the Saga's player colours, plan 108) and your dice style (the Dice roller's 3D dice; a live preview of the one picked or
 * pointed at, in your colour).
 * See docs/concepts/sagas-and-access.md ("Your account").
 */
import { useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import Token from '../components/Token'
import DiceScene from '../dice/DiceScene'
import { DIE_STYLE_GROUPS, DIE_STYLES } from '../dice/styles'
import { ANY_COLOR, ColorChoice } from './PlayerColors'
import { useSaga } from './SagaContext'
import { setAnimateMaps, useAnimateMaps } from '../maps/animation'

export default function UserPage() {
  const { sagaId, saga, refreshSaga } = useSaga()
  const { me, reload, signOut } = useAuth()
  const mine = saga.members.find((m) => m.id === saga.me.member_id)
  const [name, setName] = useState(mine?.display_name ?? '')
  const [password, setPassword] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const color = mine?.color ?? '#d6a84a'
  const [hover, setHover] = useState<string | null>(null)
  const shownStyle = hover ?? saga.me.die_style ?? 'minimal'
  // The styles' group on show (only here: a member's style is just its key): the picked style's, until another is opened
  const pickedGroup = DIE_STYLES.find(([k]) => k === saga.me.die_style)?.[3] ?? DIE_STYLE_GROUPS[0]
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const group = openGroup ?? pickedGroup

  const noteTimer = useRef(0)
  const run = async (action: () => Promise<unknown>, done: string) => {
    setError('')
    setNote('')
    try {
      await action()
      setNote(done)
      window.clearTimeout(noteTimer.current)
      noteTimer.current = window.setTimeout(() => setNote(''), 2500)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const saveName = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => { await api.updateMyMember(sagaId, { display_name: name }); await refreshSaga(); await reload() }, 'Name saved.')
  }
  const savePassword = (e: FormEvent) => {
    e.preventDefault()
    if (next !== again) return setError('The new passwords differ')
    void run(async () => {
      await api.updateAccount({ password, new_password: next })
      setPassword(''); setNext(''); setAgain('')
    }, 'Password changed.')
  }
  const cosmetic = (body: { color?: string | null; die_style?: string; dice_still?: boolean; dice_simple?: boolean; tactical_aa?: boolean; tactical_shadows?: boolean }) =>
    void run(async () => { await api.updateMyMember(sagaId, body); await refreshSaga() }, 'Saved.')

  return (
    <div className="page user-page">
      {/* "Saved." in the header's own spot: the page doesn't move when it comes and goes */}
      <header className="page-header"><h1>User</h1><span className={`save-note ${note ? 'on' : ''}`} role="status">{note}</span></header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <div className="user-columns">
        <section className="settings-card">
          <h2>Account</h2>
          <form className="form" onSubmit={savePassword}>
            <label>Current password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <label>New password<input type="password" autoComplete="new-password" minLength={6} value={next} onChange={(e) => setNext(e.target.value)} /></label>
            <label>New password again<input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
            <div className="button-row"><button disabled={!password || next.length < 6 || !again}>Change the password</button>
              <span className="muted small">At least 6 characters.</span></div>
          </form>
          <div className="button-row user-sign-out">
            <span className="muted small">Signed in as <strong>{me?.login}</strong>, your login in every Saga</span>
            <span className="spacer" />
            <button onClick={signOut}>Sign out</button>
          </div>
        </section>
        <DeviceCard />
        <section className="settings-card">
          <h2>In {saga.name}</h2>
          <form className="form" onSubmit={saveName}>
            <label>Display name<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
            <div className="button-row"><button className="primary" disabled={!name.trim() || name.trim() === (mine?.display_name ?? '')}>Save the name</button>
              <span className="muted small">Shown to everyone in this Saga (each Saga has its own).</span></div>
          </form>
          <div className="field">
            <span className="field-label">Your colour</span>
            <div className="user-color">
              <Token id="me" icon={null} name={mine?.display_name ?? '?'} color={color} size={64} />
              <ColorChoice rules={saga.player_colors ?? ANY_COLOR} members={saga.members} me={mine} onPick={(c) => cosmetic({ color: c })} />
            </div>
            <span className="muted small">The border of your characters' tokens on maps (several players: white), and later your pings.
              {saga.me.color === null && ' This one was given to you: pick your own.'}</span>
          </div>
          <div className="field">
            <span className="field-label">Dice</span>
            <div className="dice-style-picker">
              <DiceScene width={200} height={150} preview tray={[
                { id: 1, sides: 20, color, style: shownStyle }, { id: 2, sides: 6, color, style: shownStyle },
              ]} />
              <div className="dice-style-choice">
                <span className="dice-style-row-label">Group</span>
                <div className="chips" role="tablist" aria-label="Dice style groups">
                  {DIE_STYLE_GROUPS.map((g) => (
                    <button key={g} type="button" role="tab" aria-selected={g === group} className={`chip ${g === group ? 'on' : ''}`}
                      onClick={() => setOpenGroup(g)}>
                      {g}{g === pickedGroup && g !== group && <span className="dice-style-mine" title="Your style is in this group" />}
                    </button>
                  ))}
                </div>
                <span className="dice-style-row-label">Style</span>
                <div className="dice-styles" onPointerLeave={() => setHover(null)}>
                  {DIE_STYLES.filter(([, , , g]) => g === group).map(([key, label, hint]) => (
                    <button key={key} type="button" title={hint} className={`dice-style ${saga.me.die_style === key ? 'on' : ''}`}
                      onPointerEnter={() => setHover(key)} onFocus={() => setHover(key)} onClick={() => cosmetic({ die_style: key })}>
                      <strong className="small">{label}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <span className="muted small">{DIE_STYLES.find(([k]) => k === shownStyle)?.[2]} Your dice on the Dice roller, in your colour.</span>
          </div>
          <div className="field">
            <span className="field-label">Performance <span className="muted small">(on your screen only)</span></span>
            <label className="check">
              <input type="checkbox" checked={saga.me.dice_still} onChange={(e) => cosmetic({ dice_still: e.target.checked })} />
              Turn off dice animations
            </label>
            <span className="muted small">Rolled dice show where they land, without the throw; the tray's dice stay still.</span>
            <label className="check">
              <input type="checkbox" checked={saga.me.dice_simple} onChange={(e) => cosmetic({ dice_simple: e.target.checked })} />
              Simplify dice visuals
            </label>
            <span className="muted small">Everyone's dice as plain 3D dice in their colour, without their style's textures and effects
              (the lightest to draw). The preview above still shows your style.</span>
            {/* Plan 65: the tactical map (3D) on this screen */}
            <label className="check">
              <input type="checkbox" checked={Boolean(saga.me.tactical_aa)} onChange={(e) => cosmetic({ tactical_aa: e.target.checked })} />
              Tactical map: smooth edges (anti-aliasing)
            </label>
            <label className="check">
              <input type="checkbox" checked={Boolean(saga.me.tactical_shadows)} onChange={(e) => cosmetic({ tactical_shadows: e.target.checked })} />
              Tactical map: contact shadows
            </label>
            <span className="muted small">The 3D board's edges smoothed, and the light's shadows on it (heights read at a glance). Both cost the most to draw.</span>
          </div>
        </section>
      </div>
    </div>
  )
}

/** This device's own choices (kept on it, not on the account): animated maps (plan 49). */
function DeviceCard() {
  const animate = useAnimateMaps()
  return (
    <section className="settings-card">
      <h2>On this device</h2>
      <label className="check">
        <input type="checkbox" checked={animate} onChange={(e) => setAnimateMaps(e.target.checked)} />
        Animate maps <span className="muted small">(water, trees, sails, fireflies, the weather; off draws them still: lighter for older devices)</span>
      </label>
    </section>
  )
}
