/**
 * Saga → Settings (the DM):
 * - the Saga's **cover**: the picture behind its card on the home page (plan 119),
 * - **Actions**: roll an action's dice on the live Stage's dice roller (on by default; plan 37),
 * - the **live link**, a web address showing the live Stage, as a viewer, to anyone who has it (a TV, a tablet, a
 *   second screen at the table), with no sign-in and nothing else of the app. Off by default; "New link" makes a new
 *   address (screens on the old one stop). See services/live_link.py.
 */
import { useState } from 'react'
import { api } from '../api'
import ImageUploader from '../components/imageEditor/ImageUploader'
import Modal from '../components/Modal'
import Picture from '../components/Picture'
import Segmented from '../components/Segmented'
import { useSaga } from './SagaContext'

/** Pure: the live screen's full address for a token. */
export const liveUrl = (token: string, origin = window.location.origin) => `${origin}/live/${token}`

/** Copy text. The Clipboard API only exists on HTTPS and localhost: over a LAN address (a phone at the table on
 *  http://192.168…) fall back to the old copy command. */
async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw new Error('copy refused')
}

export default function SagaSettingsPage() {
  const { sagaId, saga, isAdmin, refreshSaga } = useSaga()
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [covering, setCovering] = useState(false)
  if (!isAdmin) return <div className="page-message">Only the Saga's admins change its settings.</div>
  const token = saga.live_token ?? null
  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      await refreshSaga()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const copy = async () => {
    if (!token) return
    try {
      await copyText(liveUrl(token))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Copying was refused: select the address and copy it.')
    }
  }
  return (
    <div className="page settings-page">
      <header className="page-header"><h1>Settings</h1></header>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <section className="settings-card">
        <h2>Cover</h2>
        <p className="muted">The picture behind this Saga's card on its members' home page. A wide picture works best (3:1): the card shows its middle.</p>
        {saga.cover && <Picture url={saga.cover.url} mode="full" fill={saga.cover.fill} className="saga-cover-preview" alt="The Saga's cover" />}
        <div className="button-row">
          <button onClick={() => setCovering(true)}>{saga.cover ? 'Change…' : 'Choose a picture…'}</button>
          {saga.cover && <button className="ghost danger" onClick={() => void run(() => api.setCover(sagaId, null))}>Remove</button>}
        </div>
        <Modal open={covering} wide title="The Saga's cover" onClose={() => setCovering(false)}>
          {covering && (
            <ImageUploader sagaId={sagaId} category="cover" defaultRatio="3:1" onCancel={() => setCovering(false)} onUploaded={(file, fill) => {
              setCovering(false)
              void run(() => api.setCover(sagaId, file.id, fill))
            }} />
          )}
        </Modal>
      </section>
      <section className="settings-card">
        <h2>Actions</h2>
        <p className="muted">When an action rolls dice (a formula like "1d8 + con"), throw them on the live Stage's dice roller, in
          the dice of the character's player, with the action's result. A secret action (only the DM is told) is never thrown there.</p>
        <Segmented<'off' | 'on'> value={saga.settings?.action_dice === false ? 'off' : 'on'} options={[['off', 'Off'], ['on', 'Roll their dice']]}
          onChange={(v) => void run(() => api.updateSettings(sagaId, { action_dice: v === 'on' }))} />
      </section>
      <section className="settings-card">
        <h2>Conditions</h2>
        <p className="muted">What conditions do at a turn's start or end (a burn's damage, a time running out) waits for your
          review on the Turns toolbar (“⚑”): you confirm it, edit it or ignore it. Off: it's applied at once (questions
          like “Does it end?” still wait for you).</p>
        <Segmented<'off' | 'on'> value={saga.settings?.conditions_review === false ? 'off' : 'on'} options={[['off', 'Apply at once'], ['on', 'Review effects']]}
          onChange={(v) => void run(() => api.updateSettings(sagaId, { conditions_review: v === 'on' }))} />
        <p className="muted">When a confirmed effect rolls dice, throw them on the live Stage's dice roller.</p>
        <Segmented<'off' | 'on'> value={saga.settings?.conditions_dice === false ? 'off' : 'on'} options={[['off', 'Off'], ['on', 'Throw effects’ dice']]}
          onChange={(v) => void run(() => api.updateSettings(sagaId, { conditions_dice: v === 'on' }))} />
      </section>
      <section className="settings-card">
        <h2>Live link</h2>
        <p className="muted">A web address that shows the live Stage, as a viewer sees it, to anyone who opens it: no sign-in,
          and nothing else of the Saga. Handy for a TV, a tablet or a second screen at the table.</p>
        <Segmented<'off' | 'on'> value={token ? 'on' : 'off'} options={[['off', 'Off'], ['on', 'On']]}
          onChange={(v) => void run(() => api.setLiveLink(sagaId, v === 'on'))} />
        {token && (
          <>
            <div className="live-link-row">
              <input readOnly value={liveUrl(token)} aria-label="Live link" onFocus={(e) => e.target.select()} />
              <button className="primary" onClick={() => void copy()}>{copied ? 'Copied ✓' : 'Copy'}</button>
              <a className="button-link" href={liveUrl(token)} target="_blank" rel="noreferrer">Open ↗</a>
            </div>
            <div className="button-row">
              <button onClick={() => window.confirm('Make a new link? Screens on the current one stop and need the new address.')
                && void run(() => api.newLiveLink(sagaId))}>New link</button>
              <span className="muted small">Anyone with the address can watch: share it like a key. A new link (or Off) cuts off the old one.</span>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
