import { useEffect, useState, type CSSProperties } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { apiUrl } from '../api/client'
import type { Me, SagaRef } from '../api/types'
import { useAuth } from '../auth'
import { sizedUrl } from '../components/sizedUrl'
import { takeArrival } from './home/arrival'
import { toolsFor, type HomeTool } from './home/tools'

const ROLE_LABEL = { admin: 'DM', player: 'Player', viewer: 'Viewer' }
/** Covers are asked for at this width (one of the server's): a card's, at twice the density. */
const COVER_WIDTH = 1536

/** Where entering a Saga lands (plan 44): its Stage when one is live, else its Saga tab. */
export const sagaEntry = (saga: SagaRef) => (saga.live ? `/s/${saga.id}` : `/s/${saga.id}/saga`)

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Pure: a Saga card's line about who is in it ("DM: Rafa · 4 players · 1 viewer"). */
export function sagaPeople(saga: SagaRef): string {
  const dms = saga.dms ?? []
  return [
    dms.length ? `${dms.length > 1 ? 'DMs' : 'DM'}: ${dms.join(', ')}` : '',
    saga.players ? count(saga.players, 'player') : 'no players yet',
    saga.viewers ? count(saga.viewers, 'viewer') : '',
  ].filter(Boolean).join(' · ')
}

/** Pure: the colours of a Saga with no cover, from its name (the same Saga, the same colours). */
export function sagaHue(name: string): number {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) % 360
  return hash
}

function SagaCard({ saga }: { saga: SagaRef }) {
  const cover = saga.cover
  const style = (cover
    ? { backgroundColor: cover.fill ?? undefined, backgroundImage: `url("${apiUrl(sizedUrl(cover.url, COVER_WIDTH))}")` }
    : { '--saga-hue': sagaHue(saga.name) }) as CSSProperties
  return (
    <Link to={sagaEntry(saga)} className={`home-card saga-card ${cover ? 'has-cover' : 'no-cover'}`} style={style}>
      <span className="saga-card-shade" aria-hidden />
      <span className="saga-card-tags">
        {saga.live && <span className="role-badge live">Live now</span>}
        <span className={`role-badge role-${saga.role}`}>{ROLE_LABEL[saga.role]}</span>
      </span>
      <span className="saga-card-text">
        <span className="home-card-name">{saga.name}</span>
        <span className="home-card-line">{sagaPeople(saga)}</span>
        <span className="home-card-line dim">You: {saga.display_name}</span>
      </span>
    </Link>
  )
}

function ToolCard({ tool, me }: { tool: HomeTool; me: Me }) {
  const badge = tool.badge?.(me)
  return (
    <Link to={tool.to} className="home-card tool-card">
      <span className="tool-icon" aria-hidden>{tool.icon}</span>
      <span className="tool-text">
        <span className="home-card-name">{tool.name}</span>
        <span className="home-card-line">{tool.description}</span>
      </span>
      {badge && <span className="role-badge">{badge}</span>}
    </Link>
  )
}

export default function HomePage() {
  const { me, signOut, reload } = useAuth()
  // Arriving (not coming back): asked once
  const [arriving] = useState(takeArrival)
  // Which Sagas are live now (a Stage may have gone live since signing in), before going in
  const [fresh, setFresh] = useState(false)
  useEffect(() => { void reload().finally(() => setFresh(true)) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return null
  const tools = toolsFor(me)
  // Arriving with one saga and nothing else to do: go straight in
  // (the tools every account has aren't a reason to stop here)
  if (arriving && me.sagas.length === 1 && !tools.some((t) => t.available)) {
    return fresh ? <Navigate to={sagaEntry(me.sagas[0])} replace /> : <div className="page-message">Loading…</div>
  }

  return (
    <div className="page home-page">
      <header className="page-header">
        <h1 className="brand">SagaCraft</h1>
        <div className="row">
          <span className="muted">{me.login}</span>
          <button className="ghost" onClick={signOut}>Sign out</button>
        </div>
      </header>

      {tools.length > 0 && (
        <section className="home-section">
          <h2>Tools</h2>
          <div className="home-grid">
            {tools.map((tool) => <ToolCard key={tool.key} tool={tool} me={me} />)}
          </div>
        </section>
      )}

      <section className="home-section">
        <h2>Your sagas</h2>
        {me.sagas.length === 0 && <p className="muted">You're not in any saga yet. Ask your DM to add you.</p>}
        <div className="home-grid">
          {me.sagas.map((saga) => <SagaCard key={saga.id} saga={saga} />)}
        </div>
      </section>
    </div>
  )
}
