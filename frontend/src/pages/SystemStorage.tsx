/**
 * System → Storage (plan 95): where the database's space goes, how long the storage cleanup keeps the undo history
 * and pictures nothing uses anymore, and Clean up now. The cleanup also runs by itself once a day (the server).
 */
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { CleanupRun, CleanupSettings, StorageOverview } from '../api/types'

export function formatSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

const amount = (count: number, bytes: number, unit = '') => `${count.toLocaleString()}${unit} · ${formatSize(bytes)}`
const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`

/** What goes, naming only what there is: "40 undo steps (2.0 MB) and 1 picture (48 KB)"; '' when nothing. */
function listed(steps: number, stepBytes: number, pictures: number, pictureBytes: number): string {
  return [
    steps ? `${plural(steps, 'undo step')} (${formatSize(stepBytes)})` : '',
    pictures ? `${plural(pictures, 'picture')} (${formatSize(pictureBytes)})` : '',
  ].filter(Boolean).join(' and ')
}

/** One cleanup in a sentence: when, who, what went. */
export function describeRun(run: CleanupRun): string {
  const when = new Date(run.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const deleted = listed(run.undo_steps, run.undo_bytes, run.pictures_deleted, run.pictures_bytes)
  const marked = run.pictures_marked ? `; ${plural(run.pictures_marked, 'picture')} found unused (kept for their days from now)` : ''
  return `${when} (${run.by ? `by ${run.by}` : 'daily'}): ${deleted ? `deleted ${deleted}` : 'nothing to delete'}${marked}.`
}

export default function SystemStorage() {
  const [page, setPage] = useState<StorageOverview | null>(null)
  const [days, setDays] = useState<CleanupSettings | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const show = (next: StorageOverview) => {
    setPage(next)
    setDays(next.settings)
  }
  useEffect(() => {
    api.systemStorage().then(show).catch((e: Error) => setError(e.message))
  }, [])

  if (!page || !days) return error ? <div className="error">{error}</div> : <p className="muted">Loading…</p>
  const changed = days.data_days !== page.settings.data_days || days.picture_days !== page.settings.picture_days
  const due = page.undo.due_count + page.pictures.due_count

  const setDay = (key: keyof CleanupSettings, value: number) => {
    setSaved(false)
    setDays({ ...days, [key]: value })
  }
  const save = async () => {
    setError('')
    try {
      show(await api.updateCleanup(days))
      setSaved(true)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const cleanUp = async () => {
    setError('')
    setBusy(true)
    try {
      show((await api.runCleanup()).overview)
      setConfirming(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const dayInput = (key: keyof CleanupSettings, label: string) => (
    <label>
      {label}
      <input type="number" aria-label={`${label} (days)`} min={page.limits.min} max={page.limits.max} step={1} value={days[key]}
        disabled={!page.can_edit} onChange={(e) => setDay(key, Math.round(Number(e.target.value)))} />
      days
    </label>
  )

  return (
    <section className="panel system-storage">
      <h2>Storage</h2>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      <p className="muted small">
        Everything is kept in the database, pictures included
        {page.database_bytes !== null && <>: <strong>{formatSize(page.database_bytes)}</strong> in all</>}. What a cleanup
        deletes leaves room for new data; the database's file doesn't get smaller.
      </p>
      <table className="table">
        <thead><tr><th /><th>Kept</th><th>Unused now</th><th>Deleted by the next cleanup</th></tr></thead>
        <tbody>
          <tr>
            <td>Pictures</td>
            <td>{amount(page.pictures.count, page.pictures.bytes)}</td>
            <td>{amount(page.pictures.unused_count, page.pictures.unused_bytes)}</td>
            <td>{amount(page.pictures.due_count, page.pictures.due_bytes)}</td>
          </tr>
          <tr>
            <td>Undo history</td>
            <td>{amount(page.undo.count, page.undo.bytes, ' steps')}</td>
            <td className="muted">—</td>
            <td>{amount(page.undo.due_count, page.undo.due_bytes, ' steps')}</td>
          </tr>
        </tbody>
      </table>

      <h3>Cleanup</h3>
      <p className="muted small">
        Runs by itself once a day. Deleting in SagaCraft is immediate; the undo history keeps what was changed or deleted
        so undo can bring it back, and goes after its days. A picture nothing uses anymore (a replaced portrait, a deleted
        character's, an upload never saved) goes once it has been unused this long.
      </p>
      <div className="cleanup-days">
        {dayInput('data_days', 'Undo history kept for')}
        {dayInput('picture_days', 'Unused pictures kept for')}
      </div>
      {page.can_edit && (
        <div className="button-row">
          <button className="primary" onClick={save} disabled={!changed}>Save</button>
          {saved && !changed && <span className="muted small">Saved.</span>}
          {changed && (
            <button type="button" className="ghost small" onClick={() => setDays(page.defaults)}>
              Defaults ({page.defaults.data_days} and {page.defaults.picture_days} days)
            </button>
          )}
        </div>
      )}

      <p className="small">
        <strong>Last cleanup:</strong> {page.last_run ? describeRun(page.last_run) : 'none yet.'}
      </p>
      {page.can_edit && (confirming ? (
        <div className="button-row">
          <span>Delete {listed(page.undo.due_count, page.undo.due_bytes, page.pictures.due_count, page.pictures.due_bytes)} for good?</span>
          <button className="danger" onClick={cleanUp} disabled={busy}>{busy ? 'Cleaning up…' : 'Delete for good'}</button>
          <button className="ghost" onClick={() => setConfirming(false)} disabled={busy}>Cancel</button>
        </div>
      ) : (
        <div className="button-row">
          <button onClick={() => (due ? setConfirming(true) : void cleanUp())} disabled={busy || changed}
            title={changed ? 'Save the days first' : 'Run the daily cleanup now'}>
            {busy ? 'Cleaning up…' : 'Clean up now'}
          </button>
        </div>
      ))}
    </section>
  )
}
