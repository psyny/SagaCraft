/**
 * Random environments (plan 92): the DM picks one option in each of eight rows (Setting, Place, Colours, Mood, Time of
 * day, Weather, Magic, Energy) and Generate makes the Saga's "Random" environment from them (the dice keep to the
 * picks). The picks are kept in this browser (per Saga) as they're made: the window opens with them, and ↻ makes
 * another from them in one click.
 *
 * Plan 93: 🎤 Describe it: the scene said (the browser's speech recognition) or typed, in English or Brazilian
 * Portuguese, read by the server into the picks (the rows it understood are marked) and refinements (removable chips,
 * kept with the picks: ↻ keeps them too).
 */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import type { RandomDescription, RandomRow } from '../../api/types'
import Modal from '../../components/Modal'
import { initialLanguage, keepLanguage, LANGUAGE_NAMES, useSpeech, type DescribeLanguage } from './speech'

type Choices = Record<string, string>
export type Recipe = { choices: Choices; tags: string[] }

const KEY = (sagaId: number) => `sagacraft.randomEnvironment.${sagaId}`
const TAGS_KEY = (sagaId: number) => `sagacraft.randomEnvironment.${sagaId}.tags`

const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}

export function lastChoices(sagaId: number): Choices | null {
  const raw = read(KEY(sagaId))
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Choices : null
}

export function lastTags(sagaId: number): string[] {
  const raw = read(TAGS_KEY(sagaId))
  return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === 'string') : []
}

const keep = (sagaId: number, recipe: Recipe) => {
  localStorage.setItem(KEY(sagaId), JSON.stringify(recipe.choices))
  localStorage.setItem(TAGS_KEY(sagaId), JSON.stringify(recipe.tags))
}

// The rows and refinements are the server's (one fetch per page load)
type Matrix = { rows: RandomRow[]; tags: { key: string; name: string }[] }
let matrixCache: Promise<Matrix> | null = null
function useMatrix(sagaId: number): Matrix | null {
  const [matrix, setMatrix] = useState<Matrix | null>(null)
  useEffect(() => {
    matrixCache ??= api.randomMatrix(sagaId).then((m) => ({ rows: m.rows, tags: m.tags ?? [] })).catch((e) => { matrixCache = null; throw e })
    let live = true
    matrixCache.then((m) => { if (live) setMatrix(m) }).catch(() => undefined)
    return () => { live = false }
  }, [sagaId])
  return matrix
}

/** A palette's colours, as a little wheel. */
function Swatch({ colours }: { colours: string[] }) {
  const step = 100 / colours.length
  const conic = colours.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')
  return <span className="random-swatch" style={{ background: `conic-gradient(${conic})` }} />
}

/** Plan 93: say or type the scene; Read it fills the matrix (and stopping the microphone reads it at once). */
function Describe({ sagaId, picks, onRead }: { sagaId: number; picks: Choices; onRead: (result: RandomDescription) => void }) {
  const [text, setText] = useState('')
  const [lang, setLang] = useState<DescribeLanguage>(initialLanguage)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const interpret = async (description: string) => {
    if (!description.trim()) return
    setBusy(true)
    setError('')
    try {
      onRead(await api.describeRandom(sagaId, { text: description, language: lang, previous: picks }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const speech = useSpeech(text, setText, (heard) => void interpret(heard))
  return (
    <div className="random-describe">
      <div className="random-describe-head">
        <select className="small" aria-label="Language" value={lang} disabled={speech.listening}
          onChange={(e) => { const next = e.target.value as DescribeLanguage; setLang(next); keepLanguage(next) }}>
          {(Object.keys(LANGUAGE_NAMES) as DescribeLanguage[]).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
        </select>
        {speech.available
          ? speech.listening
            ? <button type="button" className="small danger" onClick={speech.stop}>■ Stop</button>
            : <button type="button" className="small" onClick={() => void speech.start(lang)} title="Say the scene you want">🎤 Speak</button>
          : <span className="muted small">This browser can't listen: type the scene.</span>}
        {speech.listening && <span className="random-listening" role="status">Listening…</span>}
      </div>
      <textarea rows={2} value={text} aria-label="Describe the scene" onChange={(e) => setText(e.target.value)}
        placeholder={lang === 'pt' ? 'Ex.: um porto medieval tranquilo ao anoitecer, com uma tempestade ao longe e janelas quentes'
          : 'E.g. a quiet medieval harbour at dusk, with a storm offshore and warm windows'}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void interpret(text) } }} />
      <div className="random-describe-foot">
        {(speech.error || error) && <span className="error-text small">{speech.error || error}</span>}
        <span className="spacer" />
        <button type="button" className="small primary" disabled={!text.trim() || busy || speech.listening} onClick={() => void interpret(text)}>
          {busy ? 'Reading…' : 'Read it'}
        </button>
      </div>
    </div>
  )
}

/** The matrix: one pick per row; Fill the rest, Clear, Generate (once every row has one); plan 93: describe it. */
export function RandomMatrix({ sagaId, initial, initialTags = [], busy, onGenerate }: {
  sagaId: number; initial: Choices | null; initialTags?: string[]; busy: boolean; onGenerate: (recipe: Recipe) => void
}) {
  const matrix = useMatrix(sagaId)
  const [picks, setPicks] = useState<Choices>(initial ?? {})
  const [tags, setTags] = useState<string[]>(initialTags)
  const [describing, setDescribing] = useState(false)
  const [inferred, setInferred] = useState<RandomDescription['inferred']>({})
  useEffect(() => keep(sagaId, { choices: picks, tags }), [sagaId, picks, tags])
  if (!matrix) return <p className="muted">Loading…</p>
  const { rows } = matrix
  const tagName = (key: string) => matrix.tags.find((t) => t.key === key)?.name ?? key
  const ordered = (keys: string[]) => matrix.tags.map((t) => t.key).filter((k) => keys.includes(k))
  const pick = (row: string, option: string) => {
    setPicks((p) => ({ ...p, [row]: option }))
    setInferred((i) => { const { [row]: _gone, ...rest } = i; return rest }) // eslint-disable-line @typescript-eslint/no-unused-vars
  }
  const missing = rows.filter((row) => !row.options.some((o) => o.key === picks[row.key]))
  const fill = () => setPicks((p) => ({ ...p, ...Object.fromEntries(missing.map((row) => [row.key, row.options[Math.floor(Math.random() * row.options.length)].key])) }))
  const read = (result: RandomDescription) => {
    setPicks(result.choices)
    setInferred(result.inferred)
    setTags(result.tags)
  }
  return (
    <div className="random-env">
      <div className="random-intro">
        <p className="muted small">One choice in each row: the dice keep to them. It's kept as <b>Random</b> (each one replaces the last):
          to keep one you like, duplicate it on the EFX page.</p>
        <button type="button" className={`small ${describing ? 'on' : ''}`} aria-expanded={describing} onClick={() => setDescribing(!describing)}
          title="Say or type the scene you want: it picks the rows for you">🎤 Describe it</button>
      </div>
      {describing && <Describe sagaId={sagaId} picks={picks} onRead={read} />}
      <div className="random-matrix">
        {rows.map((row) => (
          <div key={row.key} className={`random-row ${inferred[row.key] ? 'inferred' : ''}`} role="radiogroup" aria-label={row.name}>
            <span className="random-row-name" title={inferred[row.key] ? `From your words: ${inferred[row.key].words.join(', ')}` : undefined}>
              {row.name}{inferred[row.key] && <span className="random-heard" aria-label="from your words"> 🗣</span>}
            </span>
            {row.options.map((option) => {
              const on = picks[row.key] === option.key
              return (
                <button key={option.key} type="button" role="radio" aria-checked={on} className={`random-cell ${on ? 'on' : ''}`}
                  onClick={() => pick(row.key, option.key)}>
                  <span className="random-icon" aria-hidden>{option.swatch ? <Swatch colours={option.swatch} /> : option.icon}</span>
                  <span className="random-cell-name">{option.name}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="random-tags" aria-label="Refinements">
        <span className="random-row-name">Refinements</span>
        {tags.map((tag) => (
          <span key={tag} className="chip small random-tag">{tagName(tag)}
            <button type="button" className="ghost" aria-label={`Remove ${tagName(tag)}`} onClick={() => setTags(tags.filter((t) => t !== tag))}>✕</button>
          </span>
        ))}
        <select className="small" aria-label="Add a refinement" value="" onChange={(e) => e.target.value && setTags(ordered([...tags, e.target.value]))}>
          <option value="">＋ Refinement…</option>
          {matrix.tags.filter((t) => !tags.includes(t.key)).map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
      </div>
      <div className="random-actions">
        <button type="button" className="small" onClick={fill} disabled={!missing.length} title="A random choice in each row without one">🎲 Fill the rest</button>
        <button type="button" className="small ghost" onClick={() => { setPicks({}); setTags([]); setInferred({}) }}
          disabled={!Object.keys(picks).length && !tags.length}>Clear</button>
        <span className="spacer" />
        {missing.length > 0 && <span className="muted small">{missing.length === 1 ? `Still to pick: ${missing[0].name}` : `${missing.length} rows to pick`}</span>}
        <button type="button" className="primary" disabled={missing.length > 0 || busy} onClick={() => onGenerate({ choices: picks, tags })}>
          {busy ? 'Generating…' : 'Generate'}
        </button>
      </div>
    </div>
  )
}

/**
 * 🎲: the matrix in a window; ↻ (once something was made here): another from the same picks and refinements.
 * `generate` makes it (a Stage: and shows it there); errors stay with the caller.
 */
export default function RandomEnvironmentButton({ sagaId, generate, label = false }: {
  sagaId: number; generate: (recipe: Recipe) => Promise<unknown>; label?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // The picks kept: read again when the window closes (it keeps them as they're made)
  const [last, setLast] = useState<Recipe>(() => ({ choices: lastChoices(sagaId) ?? {}, tags: lastTags(sagaId) }))
  useEffect(() => { if (!open) setLast({ choices: lastChoices(sagaId) ?? {}, tags: lastTags(sagaId) }) }, [open, sagaId])
  const complete = Object.keys(last.choices).length >= 8 ? last : null
  const make = async (recipe: Recipe) => {
    setBusy(true)
    try {
      await generate(recipe)
      keep(sagaId, recipe)
      setLast(recipe)
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="small" onClick={() => setOpen(true)} aria-label="Random environment"
        title="A random environment, from your choices (or your words)">🎲{label && ' Random…'}</button>
      {complete && (
        <button type="button" className="small" disabled={busy} onClick={() => void make(complete).catch(() => undefined)}
          aria-label="Another random environment" title="Another random environment from the same choices">↻</button>
      )}
      <Modal open={open} wide title="A random environment" onClose={() => setOpen(false)} className="random-env-modal">
        {open && <RandomMatrix sagaId={sagaId} initial={last.choices} initialTags={last.tags} busy={busy}
          onGenerate={(recipe) => void make(recipe).catch(() => undefined)} />}
      </Modal>
    </>
  )
}
