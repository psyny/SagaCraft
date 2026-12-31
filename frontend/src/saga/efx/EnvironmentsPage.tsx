import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import type { EfxCatalog, EfxLayer, Environment, EnvironmentKind } from '../../api/types'
import Segmented from '../../components/Segmented'
import EfxLayerView from '../../efx/EfxLayerView'
import { useSaga } from '../SagaContext'
import { MapWeatherPreview } from './weatherSample'
import EffectImport from './EffectImport'
import { download, effectFile, withoutPictures } from './effectFile'
import EffectStack from './EffectStack'
import RandomEnvironmentButton from './RandomEnvironment'

const isWeather = (kind: EnvironmentKind) => kind !== 'stage'

/** What the server takes: pictures by id (their signed URLs are only for drawing); a map weather's height (plan 87). */
export function forServer(layer: EfxLayer): EfxLayer {
  return { effects: layer.effects.map((e) => ({ ...e, params: Object.fromEntries(Object.entries(e.params).filter(([k]) => !k.endsWith('_url'))) })),
    ...(layer.height !== undefined ? { height: layer.height } : {}) }
}

/** The three layers stacked, as on a Stage; a ghost of a Stage between near and fore to judge readability. */
export function EnvironmentPreview({ env, sample, paused = false }: { env: Pick<Environment, 'far' | 'near' | 'fore'>; sample: boolean; paused?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div className="efx-preview" ref={box}>
      <EfxLayerView layer={env.far} paused={paused} />
      <EfxLayerView layer={env.near} paused={paused} />
      {sample && (
        <div className="efx-sample" aria-hidden>
          <div className="efx-sample-map" />
          <div className="efx-sample-cards">{[0, 1, 2, 3].map((i) => <div key={i} className="efx-sample-card" />)}</div>
        </div>
      )}
      <EfxLayerView layer={env.fore} paused={paused} />
      {document.documentElement.requestFullscreen && ( // iPhones have no fullscreen for pages
        <button className="small ghost efx-preview-full" aria-label="Fullscreen preview" title="Fullscreen preview"
          onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen())?.catch(() => undefined)}>⤢</button>
      )}
    </div>
  )
}

type SaveStatus = 'waiting' | 'saved' | 'failed'
interface Edit {
  latest: Environment
  timer?: number
  queued?: Environment
  promise?: Promise<void>
}

export default function EnvironmentsPage({ section = 'stage' }: { section?: 'stage' | 'weather' }) {
  const { sagaId, isAdmin } = useSaga()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const enteredFromLibrary = state?.efxLibrary === true
  const currentId = Number(params.get('edit'))
  const kind: EnvironmentKind = section === 'stage' ? 'stage' : params.get('maps') === 'local' ? 'local_weather' : 'weather'
  if (!isAdmin) return <div className="page-message">Only the Saga's admins build environments.</div>
  const open = (id: number | null) => {
    if (id === null && enteredFromLibrary) {
      navigate(-1)
      return
    }
    const next = new URLSearchParams(params)
    if (id === null) {
      next.delete('edit')
      setParams(next, { replace: true })
      return
    }
    next.set('edit', String(id))
    setParams(next, { replace: currentId > 0, state: { efxLibrary: enteredFromLibrary || currentId === 0 } })
  }
  return <EnvironmentEditor key={`${sagaId}/${kind}`} sagaId={sagaId} kind={kind} currentId={currentId} open={open}
    setMaps={(maps) => setParams(maps === 'local' ? { maps } : {}, { replace: true })} />
}

function EnvironmentEditor({ sagaId, kind, currentId, open, setMaps }: {
  sagaId: number; kind: EnvironmentKind; currentId: number; open: (id: number | null) => void
  setMaps: (maps: 'world' | 'local') => void
}) {
  const [catalog, setCatalog] = useState<EfxCatalog | null>(null)
  const [list, setList] = useState<Environment[] | null>(null)
  const [sample, setSample] = useState(false)
  const [paused, setPaused] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Partial<Record<number, SaveStatus>>>({})
  const edits = useRef(new Map<number, Edit>())
  const draft = list?.find((env) => env.id === currentId)
  const saving = status[currentId]

  const flush = useCallback((edit: Edit) => {
    window.clearTimeout(edit.timer)
    const env = edit.latest
    if (edit.queued === env) return edit.promise
    edit.queued = env
    const promise = (edit.promise ?? Promise.resolve()).catch(() => undefined).then(async () => {
      try {
        const saved = await api.updateEnvironment(sagaId, env.id, {
          name: env.name, far: forServer(env.far), near: forServer(env.near), fore: forServer(env.fore),
        })
        if (edit.latest !== env) return
        setStatus((previous) => ({ ...previous, [env.id]: 'saved' }))
        if (env.name !== saved.name) {
          setList((previous) => previous?.map((item) => item === env ? { ...item, name: saved.name } : item) ?? previous)
        }
      } catch (e) {
        if (edit.latest === env) {
          edit.queued = undefined
          setStatus((previous) => ({ ...previous, [env.id]: 'failed' }))
          setError((e as Error).message)
        }
        throw e
      }
    })
    edit.promise = promise
    return promise
  }, [sagaId])

  useEffect(() => {
    let live = true
    Promise.all([api.efxCatalog(sagaId), api.environments(sagaId, kind)]).then(([catalog, environments]) => {
      if (!live) return
      setCatalog(catalog)
      setList(environments)
    }).catch((e: Error) => { if (live) setError(e.message) })
    const pending = edits.current
    return () => {
      live = false
      for (const edit of pending.values()) void flush(edit)?.catch(() => undefined)
    }
  }, [sagaId, kind, flush])

  const change = (next: Environment) => {
    if (busy) return
    const edit = edits.current.get(next.id) ?? { latest: next }
    edit.latest = next
    edits.current.set(next.id, edit)
    setList((previous) => previous?.map((env) => env.id === next.id ? next : env) ?? previous)
    setStatus((previous) => ({ ...previous, [next.id]: 'waiting' }))
    window.clearTimeout(edit.timer)
    edit.timer = window.setTimeout(() => void flush(edit)?.catch(() => undefined), 420)
  }

  const leave = () => {
    const edit = edits.current.get(currentId)
    if (edit) void flush(edit)?.catch(() => undefined)
    open(null)
  }

  const create = async (body: { example?: string; copy_of?: number; name?: string; far?: unknown; near?: unknown; fore?: unknown }) => {
    setBusy(true)
    setError('')
    try {
      const original = body.copy_of !== undefined ? edits.current.get(body.copy_of) : undefined
      if (original) await flush(original)
      const made = await api.createEnvironment(sagaId, { ...body, kind })
      setList((previous) => [...(previous ?? []), made])
      open(made.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // Plan 92: the "Random" environment made (again) from the DM's choices, opened in the editor
  const randomize = async ({ choices, tags }: { choices: Record<string, string>; tags: string[] }) => {
    setBusy(true)
    try {
      const pending = edits.current.get(currentId)
      if (pending) await flush(pending)
      const { environment } = await api.randomEnvironment(sagaId, { choices, tags })
      setList((previous) => previous?.some((env) => env.id === environment.id)
        ? previous.map((env) => env.id === environment.id ? environment : env)
        : [...(previous ?? []), environment])
      open(environment.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (env: Environment) => {
    if (!window.confirm(isWeather(kind) ? `Delete "${env.name}"? Maps with this weather will have none.` : `Delete "${env.name}"? Stages showing it will show none.`)) return
    setBusy(true)
    try {
      const edit = edits.current.get(env.id)
      if (edit) {
        window.clearTimeout(edit.timer)
        await edit.promise?.catch(() => undefined)
      }
      await api.deleteEnvironment(sagaId, env.id)
      edits.current.delete(env.id)
      setList((previous) => previous?.filter((item) => item.id !== env.id) ?? previous)
      open(null)
    } catch (e) {
      const pending = edits.current.get(env.id)
      if (pending) void flush(pending)?.catch(() => undefined)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!catalog || !list) return <div className="page-message">{error || 'Loading…'}</div>
  const weather = isWeather(kind)
  const local = kind === 'local_weather'
  const examples = kind === 'local_weather' ? catalog.local_weather_examples : weather ? catalog.weather_examples : catalog.examples
  const title = weather ? 'Map weather' : 'Environments'
  if (!draft) return (
    <div className="page page-full efx-page efx-library">
      <header className="location-header efx-library-head">
        <h1>{title}</h1>
        {weather && <Segmented<'world' | 'local'> value={local ? 'local' : 'world'} onChange={setMaps} options={[['world', 'World maps'], ['local', 'Local maps']]} />}
        <div className="efx-library-actions">
          <button className="primary small" disabled={busy} onClick={() => void create({})}>＋ New</button>
          <select className="small" disabled={busy} value="" aria-label="Start from an example" onChange={(e) => e.target.value && void create({ example: e.target.value })}>
            <option value="">From an example…</option>
            {examples.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          <EffectImport type="environment" kind={kind} disabled={busy} onError={setError}
            onImport={(file) => void create({ name: file.name, far: file.data.far, near: file.data.near, fore: file.data.fore })} />
          {!weather && <RandomEnvironmentButton sagaId={sagaId} label generate={randomize} />}
        </div>
      </header>
      {error && <div className="error" role="alert">{error}</div>}
      {list.length ? (
        <ul className="efx-gallery">
          {list.map((env) => (
            <li key={env.id}>
              <button className="efx-gallery-card" disabled={busy} onClick={() => open(env.id)}>
                <EnvironmentThumbnail env={env} />
                <span>{env.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="page-message">{weather ? 'No map weather yet.' : 'No environments yet.'}</div>}
    </div>
  )

  return (
    <div className="page page-full efx-page efx-editing">
      <header className="efx-editor-head">
        <button type="button" className="small" onClick={leave} disabled={busy} aria-label={`Back to ${title.toLowerCase()}`}>‹ {title}</button>
        <input className="title-input" value={draft.name} maxLength={80} aria-label="Name" onChange={(e) => change({ ...draft, name: e.target.value })} />
        <span className="muted small" role="status">{saving === 'waiting' ? 'Saving…' : saving === 'saved' ? 'Saved' : saving === 'failed' ? 'Save failed' : ''}</span>
        {saving === 'failed' && <button className="small" onClick={() => { setError(''); change(draft) }}>Retry save</button>}
        {!weather && draft.name === 'Random' && <RandomEnvironmentButton sagaId={sagaId} label generate={randomize} />}
        <button className="small" disabled={busy} onClick={() => void create({ copy_of: draft.id })}>Duplicate</button>
        <button className="small" title="Save it as a file, to import in another Saga (its pictures stay here)"
          onClick={() => download(effectFile('environment', draft.name, { far: withoutPictures(draft.far), near: withoutPictures(draft.near), fore: withoutPictures(draft.fore) }, draft.kind))}>Export</button>
        <button className="small ghost danger" disabled={busy} onClick={() => void remove(draft)}>Delete</button>
      </header>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="efx-workspace">
        <div className="efx-composition">
          <div className="efx-preview-frame">
            {weather ? <MapWeatherPreview near={draft.near} fore={draft.fore} local={local} />
              : <EnvironmentPreview env={draft} sample={sample} paused={paused} />}
            {!weather && <div className="efx-preview-tools">
              <button type="button" className="small ghost" onClick={() => setPaused(!paused)}>{paused ? 'Play motion' : 'Pause motion'}</button>
              <label className="check small"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} /> Sample Stage</label>
            </div>}
          </div>
        </div>
        <EffectStack key={draft.id} env={draft} catalog={catalog} weather={weather} onChange={change} />
      </div>
    </div>
  )
}

const pendingThumbnails = new Set<() => void>()
let thumbnailFrame = 0

function nextThumbnail() {
  const render = pendingThumbnails.values().next().value
  if (render) {
    pendingThumbnails.delete(render)
    render()
  }
  thumbnailFrame = pendingThumbnails.size ? requestAnimationFrame(nextThumbnail) : 0
}

function queueThumbnail(render: () => void) {
  pendingThumbnails.add(render)
  if (!thumbnailFrame) thumbnailFrame = requestAnimationFrame(nextThumbnail)
  return () => pendingThumbnails.delete(render)
}

function EnvironmentThumbnail({ env }: { env: Environment }) {
  const box = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === 'undefined') return
    let cancel: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      cancel?.()
      if (entry.isIntersecting) cancel = queueThumbnail(() => setVisible(true))
      else setVisible(false)
    }, { rootMargin: '100px' })
    observer.observe(box.current)
    return () => { cancel?.(); observer.disconnect() }
  }, [])
  return (
    <div ref={box} className="efx-gallery-art" aria-hidden>
      {env.kind !== 'stage' && <div className={`efx-sample-ground ${env.kind === 'local_weather' ? 'local' : 'world'}`} />}
      {visible && <>
        <EfxLayerView layer={env.far} snapshot />
        <EfxLayerView layer={env.near} snapshot />
        <EfxLayerView layer={env.fore} snapshot />
      </>}
    </div>
  )
}
