/**
 * Random environments (plan 92): the DM picks one option in each of eight rows (Setting, Place, Colours, Mood, Time of
 * day, Weather, Magic, Energy) and Generate makes the Saga's "Random" environment from them (the dice keep to the
 * picks). The picks are kept in this browser (per Saga) as they're made: the window opens with them, and ↻ makes
 * another from them in one click.
 *
 * Plan 93: on top, the description's language, Describe in text and Describe in voice (it listens at once): the scene
 * said (the browser's speech recognition) or typed, in English or Brazilian Portuguese, read by the server into the
 * picks (they pop and glow, and keep a 🗣) and refinements (removable chips, kept with the picks: ↻ keeps them too).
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

/** Plan 93: the description, typed or said; Read it (or stopping the microphone) fills the matrix. */
function DescribeBox({ text, setText, lang, listening, error, busy, onStop, onRead, autoFocus }: {
  text: string; setText: (text: string) => void; lang: DescribeLanguage; listening: boolean; error: string; busy: boolean
  onStop: () => void; onRead: () => void; autoFocus: boolean
}) {
  return (
    <div className={`random-describe ${listening ? 'listening' : ''}`}>
      {listening && (
        <div className="random-listening-bar" role="status">
          <span className="random-mic-dot" aria-hidden /> Listening… say the scene, then Stop
          <span className="spacer" />
          <button type="button" className="small danger" onClick={onStop}>■ Stop</button>
        </div>
      )}
      <textarea rows={2} value={text} aria-label="Describe the scene" autoFocus={autoFocus} onChange={(e) => setText(e.target.value)}
        placeholder={lang === 'pt' ? 'Ex.: um porto medieval tranquilo ao anoitecer, com uma tempestade ao longe e janelas quentes'
          : 'E.g. a quiet medieval harbour at dusk, with a storm offshore and warm windows'}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onRead() } }} />
      <div className="random-describe-foot">
        {error && <span className="error-text small">{error}</span>}
        <span className="spacer" />
        <button type="button" className="small primary" disabled={!text.trim() || busy || listening} onClick={onRead}>
          {busy ? 'Reading…' : 'Read it'}
        </button>
      </div>
    </div>
  )
}

/** The matrix: one pick per row; Fill the rest, Clear, Generate (once every row has one); plan 93: on top, the
 *  description's language and Describe in text / in voice (which starts listening at once). */
export function RandomMatrix({ sagaId, initial, initialTags = [], busy, onGenerate }: {
  sagaId: number; initial: Choices | null; initialTags?: string[]; busy: boolean; onGenerate: (recipe: Recipe) => void
}) {
  const matrix = useMatrix(sagaId)
  const [picks, setPicks] = useState<Choices>(initial ?? {})
  const [tags, setTags] = useState<string[]>(initialTags)
  const [inferred, setInferred] = useState<RandomDescription['inferred']>({})
  // Plan 93: describing it
  const [mode, setMode] = useState<'text' | 'voice' | null>(null)
  const [text, setText] = useState('')
  const [lang, setLang] = useState<DescribeLanguage>(initialLanguage)
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState('')
  // Each reading replays the "heard" animation (its cells and chips mount again)
  const [heard, setHeard] = useState<{ n: number; rows: number; tags: number } | null>(null)
  useEffect(() => keep(sagaId, { choices: picks, tags }), [sagaId, picks, tags])

  const interpret = async (description: string) => {
    if (!description.trim()) return
    setReading(true)
    setReadError('')
    try {
      const result = await api.describeRandom(sagaId, { text: description, language: lang, previous: picks })
      setPicks(result.choices)
      setInferred(result.inferred)
      setTags(result.tags)
      setHeard((h) => ({ n: (h?.n ?? 0) + 1, rows: Object.keys(result.inferred).length, tags: result.tags.length }))
    } catch (e) {
      setReadError((e as Error).message)
    } finally {
      setReading(false)
    }
  }
  const speech = useSpeech(text, setText, (said) => void interpret(said))
  const speak = () => {
    setMode('voice')
    setText('')
    void speech.start(lang, '')
  }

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
  const n = heard?.n ?? 0
  return (
    <div className="random-env">
      <div className="random-top">
        <select className="small" aria-label="Language" value={lang} disabled={speech.listening}
          onChange={(e) => { const next = e.target.value as DescribeLanguage; setLang(next); keepLanguage(next) }}>
          {(Object.keys(LANGUAGE_NAMES) as DescribeLanguage[]).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
        </select>
        <button type="button" className={`small ${mode === 'text' ? 'on' : ''}`} aria-pressed={mode === 'text'} disabled={speech.listening}
          onClick={() => setMode(mode === 'text' ? null : 'text')}>⌨ Describe in text</button>
        <button type="button" className={`small ${mode === 'voice' ? 'on' : ''}`} aria-pressed={mode === 'voice'}
          disabled={!speech.available || speech.listening} onClick={speak}
          title={speech.available ? 'Say the scene you want: it listens at once' : 'This browser can\'t listen: describe it in text'}>🎤 Describe in voice</button>
        <span className="muted small random-top-hint">or pick one in each row: the dice keep to your picks</span>
      </div>
      {mode && (
        <DescribeBox text={text} setText={setText} lang={lang} listening={speech.listening} error={speech.error || readError}
          busy={reading} onStop={speech.stop} onRead={() => void interpret(text)} autoFocus={mode === 'text'} />
      )}
      {heard && heard.rows + heard.tags > 0 && (
        <div key={`said-${n}`} className="random-heard-summary" role="status">
          🗣 From your words: {heard.rows} {heard.rows === 1 ? 'row' : 'rows'}{heard.tags ? `, ${heard.tags} ${heard.tags === 1 ? 'refinement' : 'refinements'}` : ''}
          <span className="muted"> · change anything before Generate</span>
        </div>
      )}
      {heard && heard.rows + heard.tags === 0 && (
        <div key={`none-${n}`} className="random-heard-summary none" role="status">Nothing in that matched a row: try other words, or pick by hand.</div>
      )}
      <div className="random-matrix">
        {rows.map((row, r) => (
          <div key={row.key} className={`random-row ${inferred[row.key] ? 'inferred' : ''}`} role="radiogroup" aria-label={row.name}
            style={{ '--row': r } as React.CSSProperties}>
            <span className="random-row-name" title={inferred[row.key] ? `From your words: ${inferred[row.key].words.join(', ')}` : undefined}>
              {row.name}{inferred[row.key] && <span className="random-heard" aria-label="from your words"> 🗣</span>}
            </span>
            {row.options.map((option) => {
              const on = picks[row.key] === option.key
              const fromWords = on && Boolean(inferred[row.key])
              return (
                <button key={fromWords ? `${option.key}-${n}` : option.key} type="button" role="radio" aria-checked={on}
                  className={`random-cell ${on ? 'on' : ''} ${fromWords ? 'heard' : ''}`} onClick={() => pick(row.key, option.key)}
                  title={fromWords ? `From your words: ${inferred[row.key].words.join(', ')}` : undefined}>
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
        {tags.map((tag, i) => (
          <span key={`${tag}-${n}`} className={`chip small random-tag ${heard ? 'fresh' : ''}`} style={{ '--i': i } as React.CSSProperties}>{tagName(tag)}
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
        <button type="button" className="small ghost" onClick={() => { setPicks({}); setTags([]); setInferred({}); setHeard(null) }}
          disabled={!Object.keys(picks).length && !tags.length}>Clear</button>
        <span className="spacer" />
        {missing.length > 0 && <span className="muted small">{missing.length === 1 ? `Still to pick: ${missing[0].name}` : `${missing.length} rows to pick`}</span>}
        <button type="button" className="primary" disabled={missing.length > 0 || busy} onClick={() => onGenerate({ choices: picks, tags })}>
          {busy ? 'Generating…' : 'Generate'}
        </button>
      </div>
      <p className="muted small random-note">It's kept as <b>Random</b> (each one replaces the last): to keep one you like, duplicate it on the EFX page.</p>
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
