/**
 * Random environments (plan 92): the DM picks one option in each of eight rows (Setting, Place, Colours, Mood, Time of
 * day, Weather, Magic, Energy) and Generate makes the Saga's "Random" environment from them (the dice keep to the
 * picks). The picks are kept in this browser (per Saga) as they're made: the window opens with them, and ↻ makes
 * another from them in one click.
 */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import type { RandomRow } from '../../api/types'
import Modal from '../../components/Modal'

type Choices = Record<string, string>

const KEY = (sagaId: number) => `sagacraft.randomEnvironment.${sagaId}`

export function lastChoices(sagaId: number): Choices | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(sagaId)) || 'null')
    return raw && typeof raw === 'object' ? raw as Choices : null
  } catch {
    return null
  }
}

const keep = (sagaId: number, choices: Choices) => localStorage.setItem(KEY(sagaId), JSON.stringify(choices))

// The rows are the server's (one fetch per page load)
let rowsCache: Promise<RandomRow[]> | null = null
function useRows(sagaId: number): RandomRow[] | null {
  const [rows, setRows] = useState<RandomRow[] | null>(null)
  useEffect(() => {
    rowsCache ??= api.randomMatrix(sagaId).then((r) => r.rows).catch((e) => { rowsCache = null; throw e })
    let live = true
    rowsCache.then((r) => { if (live) setRows(r) }).catch(() => undefined)
    return () => { live = false }
  }, [sagaId])
  return rows
}

/** A palette's colours, as a little wheel. */
function Swatch({ colours }: { colours: string[] }) {
  const step = 100 / colours.length
  const conic = colours.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')
  return <span className="random-swatch" style={{ background: `conic-gradient(${conic})` }} />
}

/** The matrix: one pick per row; Fill the rest, Clear, Generate (once every row has one). */
export function RandomMatrix({ sagaId, initial, busy, onGenerate }: {
  sagaId: number; initial: Choices | null; busy: boolean; onGenerate: (choices: Choices) => void
}) {
  const rows = useRows(sagaId)
  const [picks, setPicks] = useState<Choices>(initial ?? {})
  useEffect(() => keep(sagaId, picks), [sagaId, picks])
  if (!rows) return <p className="muted">Loading…</p>
  const missing = rows.filter((row) => !row.options.some((o) => o.key === picks[row.key]))
  const fill = () => setPicks((p) => ({ ...p, ...Object.fromEntries(missing.map((row) => [row.key, row.options[Math.floor(Math.random() * row.options.length)].key])) }))
  return (
    <div className="random-env">
      <p className="muted small">One choice in each row: the dice keep to them. It's kept as <b>Random</b> (each one replaces the last):
        to keep one you like, duplicate it on the EFX page.</p>
      <div className="random-matrix">
        {rows.map((row) => (
          <div key={row.key} className="random-row" role="radiogroup" aria-label={row.name}>
            <span className="random-row-name">{row.name}</span>
            {row.options.map((option) => {
              const on = picks[row.key] === option.key
              return (
                <button key={option.key} type="button" role="radio" aria-checked={on} className={`random-cell ${on ? 'on' : ''}`}
                  onClick={() => setPicks((p) => ({ ...p, [row.key]: option.key }))}>
                  <span className="random-icon" aria-hidden>{option.swatch ? <Swatch colours={option.swatch} /> : option.icon}</span>
                  <span className="random-cell-name">{option.name}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="random-actions">
        <button type="button" className="small" onClick={fill} disabled={!missing.length} title="A random choice in each row without one">🎲 Fill the rest</button>
        <button type="button" className="small ghost" onClick={() => setPicks({})} disabled={!Object.keys(picks).length}>Clear</button>
        <span className="spacer" />
        {missing.length > 0 && <span className="muted small">{missing.length === 1 ? `Still to pick: ${missing[0].name}` : `${missing.length} rows to pick`}</span>}
        <button type="button" className="primary" disabled={missing.length > 0 || busy} onClick={() => onGenerate(picks)}>
          {busy ? 'Generating…' : 'Generate'}
        </button>
      </div>
    </div>
  )
}

/**
 * 🎲: the matrix in a window; ↻ (once something was made here): another from the same picks. `generate` makes it
 * (a Stage: and shows it there); errors stay with the caller.
 */
export default function RandomEnvironmentButton({ sagaId, generate, label = false }: {
  sagaId: number; generate: (choices: Choices) => Promise<unknown>; label?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // The picks kept: read again when the window closes (it keeps them as they're made)
  const [last, setLast] = useState<Choices | null>(() => lastChoices(sagaId))
  useEffect(() => { if (!open) setLast(lastChoices(sagaId)) }, [open, sagaId])
  const complete = last && Object.keys(last).length >= 8 ? last : null
  const make = async (choices: Choices) => {
    setBusy(true)
    try {
      await generate(choices)
      keep(sagaId, choices)
      setLast(choices)
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="small" onClick={() => setOpen(true)} aria-label="Random environment"
        title="A random environment, from your choices">🎲{label && ' Random…'}</button>
      {complete && (
        <button type="button" className="small" disabled={busy} onClick={() => void make(complete).catch(() => undefined)}
          aria-label="Another random environment" title="Another random environment from the same choices">↻</button>
      )}
      <Modal open={open} wide title="A random environment" onClose={() => setOpen(false)} className="random-env-modal">
        {open && <RandomMatrix sagaId={sagaId} initial={last} busy={busy} onGenerate={(choices) => void make(choices).catch(() => undefined)} />}
      </Modal>
    </>
  )
}
