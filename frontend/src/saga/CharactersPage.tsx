import { motion } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Counter, ImageValue, Resource, TokensOverview } from '../api/types'
import Modal from '../components/Modal'
import Picture from '../components/Picture'
import { Bar } from '../stage/sets/actorsScene/AttributeDisplays'
import { parseValueInput } from '../stage/sets/actorsScene/layout'
import CharacterForm from './CharacterForm'
import { useSaga } from './SagaContext'
import CharacterSheetModal from './sheet/CharacterSheet'
import TokensWindow, { levelWords } from './TokensWindow'

const SORT_KEY = 'sagacraft.characterSort'

/** Sort keys: name and date created always, plus every number, counter and calculated variable (plan 38). */
export function sortOptions(attributes: { key: string; name: string; type: string }[]): [string, string][] {
  const numbers = attributes.filter((a) => ['number', 'counter', 'calculated'].includes(a.type))
  return [['name', 'Name'], ...numbers.map((a) => [a.key, a.name] as [string, string]), ['created', 'Date created']]
}

/** A value to sort by: a number, a counter's current value. */
const sortNumber = (raw: unknown): number => {
  const value = raw !== null && typeof raw === 'object' && 'current' in raw ? (raw as { current: unknown }).current : raw
  return typeof value === 'number' ? value : -Infinity
}

/** Characters in a sort order: names A→Z, numbers high→low, newest first; ties by name. */
export function sortCharacters(list: Resource[], key: string): Resource[] {
  const byName = (a: Resource, b: Resource) => a.name.localeCompare(b.name)
  return [...list].sort((a, b) => {
    if (key === 'name') return byName(a, b)
    if (key === 'created') return (b.created_at || '').localeCompare(a.created_at || '') || byName(a, b)
    const value = (r: Resource) => sortNumber(r.attributes[key])
    return (value(b) === value(a) ? 0 : value(b) > value(a) ? 1 : -1) || byName(a, b)
  })
}

/**
 * The Saga's characters, one section per type (DnD Lite: Players, Major NPCs, Minor NPCs).
 * Clicking a character opens its editor when this member may edit it (its sheet is one click away there), else its
 * sheet.
 */
export default function CharactersPage() {
  const { sagaId, ruleset, isAdmin, saga, characterTypes, tokensVersion } = useSaga()
  const [characters, setCharacters] = useState<Resource[]>([])
  const [editing, setEditing] = useState<Resource | { typeKey: string } | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [quick, setQuick] = useState<{ id: number; text: string } | null>(null)
  const [sort, setSortState] = useState(() => localStorage.getItem(SORT_KEY) || 'name')
  const types = ruleset.kinds.character?.types || {}

  const load = useCallback(() => api.resources(sagaId, 'character').then(setCharacters), [sagaId])
  // Plan 105: tokens (a player's own: what lets them create a character) and what's open on each character
  const [tokens, setTokens] = useState<TokensOverview | null>(null)
  const [tokensOpen, setTokensOpen] = useState(false)
  const [tokenError, setTokenError] = useState('')
  useEffect(() => {
    void load()
    api.tokens(sagaId).then(setTokens).catch(() => undefined)
  }, [load, sagaId, tokensVersion])
  const sessionOf = (id: number) => tokens?.characters.find((c) => c.id === id)
  // A player's character token becomes a character of theirs, opened to build at once
  const spend = (tokenId: number, typeKey?: string) => {
    setTokenError('')
    api.spendToken(sagaId, tokenId, typeKey ? { type: typeKey } : {})
      .then((made) => { void load(); setEditing(made) })
      .catch((e: Error) => setTokenError(e.message))
  }

  const allAttributes = Object.values(types).flatMap((t) => t.attributes)
  const sorts = sortOptions(allAttributes.filter((a, i) => allAttributes.findIndex((b) => b.key === a.key) === i))
  const sortKey = sorts.some(([k]) => k === sort) ? sort : 'name'
  const setSort = (key: string) => {
    localStorage.setItem(SORT_KEY, key)
    setSortState(key)
  }

  const counterKey = (r: Resource) =>
    types[r.type]?.attributes.find((a) => a.type === 'counter' && r.attributes[a.key] !== undefined)?.key

  const applyQuick = async (r: Resource) => {
    const key = counterKey(r)
    const counter = key ? (r.attributes[key] as Counter) : null
    const value = quick && counter ? parseValueInput(quick.text, counter.current) : null
    setQuick(null)
    if (!key || value === null) return
    const updated = await api.changeCounter(sagaId, r.id, key, { current: value })
    setCharacters((list) => list.map((c) => (c.id === r.id ? updated : c)))
  }

  const mine = (r: Resource) => ((r.attributes.controllers as number[]) || []).includes(saga.me.member_id)
  // One section per character type (plan 40: what the categories were)
  const known = new Set(characterTypes.map((t) => t.key))
  const sections = [
    ...characterTypes.map((t) => ({ key: t.key, typeKey: t.key as string | null, title: t.plural || t.name, filter: (r: Resource) => r.type === t.key })),
    { key: '__other', typeKey: null, title: 'Other', filter: (r: Resource) => !known.has(r.type) },
  ]
    .map((section) => {
      const list = sortCharacters(characters.filter(section.filter), sortKey)
      // Your own characters first, in the chosen order
      return { ...section, list: [...list.filter(mine), ...list.filter((c) => !mine(c))] }
    })
    .filter((s) => s.list.length > 0 || (isAdmin && s.typeKey !== null))

  // The DM; whoever may change a variable; its players (they style its token, share it)
  const canEdit = (r: Resource) => isAdmin || r.editable.length > 0 || r.presentation !== undefined

  return (
    <div className="page">
      <header className="page-header">
        <h1>Characters</h1>
        {isAdmin && (
          <div className="button-row">
            <Link className="button-link" to={`/s/${sagaId}/saga/template?sub=types`} title="Add, rename and set up character types (Saga → Template → Characters → Types)">Types</Link>
            <button onClick={() => setTokensOpen(true)} title="Let players create, level up or rebuild their characters">Tokens…</button>
            <button className="primary" onClick={() => setEditing({ typeKey: characterTypes[0]?.key ?? '' })}>＋ New character</button>
          </div>
        )}
        {!isAdmin && (tokens?.tokens.length ?? 0) > 0 && (
          <div className="button-row">
            {tokens!.tokens.flatMap((t) => (t.type || tokens!.types.length < 2 ? [{ t, type: undefined as { key: string; name: string } | undefined }] : tokens!.types.map((type) => ({ t, type })))
              .map(({ t, type }) => (
                <button key={`${t.id}-${type?.key ?? ''}`} className="primary" onClick={() => spend(t.id, type?.key)}>
                  ＋ New {type ? type.name.toLowerCase() : 'character'}{t.level ? ` (level ${t.level})` : ''}
                </button>
              )))}
          </div>
        )}
      </header>
      {tokenError && <div className="error">{tokenError}</div>}
      {characters.length > 0 && (
        <div className="list-toolbar">
          <span className="field-label">Sort</span>
          <select value={sortKey} aria-label="Sort" onChange={(e) => setSort(e.target.value)}>
            {sorts.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </div>
      )}
      {characters.length === 0 && <p className="muted">{isAdmin ? 'No characters yet: create the party and their foes.' : 'Nothing to see yet.'}</p>}

      {characters.length > 0 && sections.map((section) => (
        <section key={section.key} className="character-section">
          <h2>
            {section.title} <span className="muted small">{section.list.length}</span>
            {isAdmin && section.typeKey !== null && (
              <button className="small ghost" onClick={() => setEditing({ typeKey: section.typeKey! })}>＋</button>
            )}
          </h2>
          {section.list.length === 0 && <p className="muted small">None yet.</p>}
          <div className="character-grid">
            {section.list.map((r) => {
              const portrait = r.attributes.portrait as ImageValue | undefined
              const key = counterKey(r)
              const counter = key ? (r.attributes[key] as Counter) : null
              const canQuick = key && r.editable.includes(key)
              const level = typeof r.attributes.level === 'number' ? r.attributes.level : null
              return (
                <motion.div layout key={r.id} className={`character-tile ${mine(r) ? 'mine' : ''}`} onClick={() => (canEdit(r) ? setEditing(r) : setViewing(r.id))}>
                  <Picture url={portrait?.url} mode="face" face={portrait?.face} fill={portrait?.fill} className="tile-pic" />
                  <div className="tile-body">
                    <div className="tile-name">{r.name ?? '???'}</div>
                    {(() => {
                      const state = sessionOf(r.id)
                      if (!state?.open || !(isAdmin || mine(r))) return null
                      return <span className="chip small on tile-token">{state.open === 'create' ? (isAdmin ? 'Being created' : 'Finish building')
                        : state.open === 'level' ? (isAdmin ? `Levelling up: ${levelWords(state.level, state.allowed)}` : 'Level up available') : (isAdmin ? 'Being rebuilt' : 'Rebuild available')}</span>
                    })()}
                    <div className="muted small">
                      {types[r.type]?.name || r.type}
                      {(sessionOf(r.id)?.level ?? level) !== null ? ` · level ${sessionOf(r.id)?.level ?? level}` : ''}{mine(r) ? ' · yours' : ''}{isAdmin && r.instanceable ? ' · instanceable' : ''}
                    </div>
                    {counter && (
                      <div className="tile-hp" onClick={(e) => {
                        if (!canQuick) return
                        e.stopPropagation()
                        setQuick({ id: r.id, text: '' })
                      }}>
                        {quick?.id === r.id ? (
                          <input className="quick-input" autoFocus placeholder="-7, +3 or 15" value={quick.text}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setQuick({ id: r.id, text: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void applyQuick(r)
                              if (e.key === 'Escape') setQuick(null)
                            }}
                            onBlur={() => setQuick(null)} />
                        ) : (
                          <Bar current={counter.current} max={counter.max} />
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              )
            })}
          </div>
        </section>
      ))}

      <CharacterSheetModal
        sagaId={sagaId}
        resourceId={viewing}
        refreshKey={JSON.stringify(characters.find((c) => c.id === viewing)?.updated_at ?? '')}
        onClose={() => setViewing(null)}
        onEdit={(() => {
          const r = characters.find((c) => c.id === viewing)
          return r && canEdit(r) ? () => { setViewing(null); setEditing(r) } : undefined
        })()}
      />

      <Modal open={editing !== null} full title={editing && 'id' in editing ? editing.name : 'New character'} onClose={() => setEditing(null)}
        actions={editing && 'id' in editing ? (
          <>
            {isAdmin && tokens?.levels && sessionOf(editing.id) && (
              <button className="small" title="Its players may build it one level further" onClick={() => api.levelUp(sagaId, { resource_ids: [editing.id] }).then(setTokens).catch((e: Error) => setTokenError(e.message))}>
                ⬆ Level up{sessionOf(editing.id)?.open === 'level' ? ` (${levelWords(sessionOf(editing.id)!.level, sessionOf(editing.id)!.allowed)})` : ''}
              </button>
            )}
            <button className="small" onClick={() => setViewing(editing.id)} title="Its sheet, as it shows">❏ Sheet</button>
          </>
        ) : undefined}>
        {editing !== null && (
          <CharacterForm
            tabbed
            key={'id' in editing ? editing.id : `new-${editing.typeKey}`}
            kind="character"
            resource={'id' in editing ? editing : undefined}
            typeKey={'id' in editing ? undefined : editing.typeKey}
            onDone={() => {
              setEditing(null)
              void load()
            }}
          />
        )}
      </Modal>
      <TokensWindow open={tokensOpen} onClose={() => setTokensOpen(false)} />
    </div>
  )
}
