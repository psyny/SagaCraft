import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from '../api'
import type { ActionNotice, AttentionMessage, Calendar, CharacterType, MapMessage, Ruleset, SagaOverview, StageView } from '../api/types'
import { PingContext, usePingHub } from '../realtime/pings'
import { useSagaSocket, type SocketStatus } from '../realtime/useSagaSocket'
import ActionNotices, { type ShownNotice } from './ActionNotices'
import { characterTypes as typesOf } from './characterTypes'

/** `request`: the id of the change that did it (api/client: `stageAnswered`). */
type StageListener = (stageIds: number[], request?: string | null) => void
type LocationListener = (locationId: number) => void

interface SagaState {
  sagaId: number
  saga: SagaOverview
  ruleset: Ruleset
  /** The Saga's character types (the Characters tab's sections; plan 40: what categories were), in order. */
  characterTypes: CharacterType[]
  isAdmin: boolean
  live: StageView | null
  attention: (AttentionMessage & { nonce: number }) | null
  status: SocketStatus
  /** Goes up when tokens or a character's building session change (plan 105): lists that show them refetch. */
  tokensVersion: number
  refreshSaga: () => Promise<void>
  onStageUpdated: (listener: StageListener) => () => void
  /** A location's map changed: refetch it (filtered for this member). */
  onLocationUpdated: (listener: LocationListener) => () => void
  /** Lets the DM apply an updated live Stage right away (before the socket echo). */
  setLive: (stage: StageView | null) => void
}

export const SagaContext = createContext<SagaState | null>(null)

/** A template read longer ago than this is read again at the next refresh: its pictures' signed links don't last. */
const RULESET_MAX_AGE_MS = 30 * 60 * 1000
/** A player's screen reads a changed template once it has stopped changing for this long. */
const RULESET_SETTLE_MS = 4000
const RULESET_SETTLE_DM_MS = 800

export function SagaProvider({ sagaId, children }: { sagaId: number; children: ReactNode }) {
  const [saga, setSaga] = useState<SagaOverview | null>(null)
  const [ruleset, setRuleset] = useState<Ruleset | null>(null)
  const [live, setLive] = useState<StageView | null>(null)
  const [attention, setAttention] = useState<SagaState['attention']>(null)
  const [error, setError] = useState('')
  const listeners = useRef(new Set<StageListener>())
  const locationListeners = useRef(new Set<LocationListener>())

  // The Saga changed (its members, template...): everything the pages read from it again, the template's rules too
  // (new variables, types, actions, archetypes show in forms and sheets without reloading the page)
  // The template is big (a megabyte and more with a full game's rules): it's read again only when the Saga says it
  // changed (`template_version`), or once its pictures' signed links are getting old. A name, a colour or a member
  // changing reads the small overview alone. Refreshes asked for while one runs become one more, not one each.
  const loaded = useRef<{ saga: number; version: number | undefined; at: number } | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const later = useRef<number | null>(null)
  useEffect(() => () => { if (later.current !== null) window.clearTimeout(later.current) }, [sagaId])
  const refreshSaga = useCallback(async () => {
    if (running.current) { again.current = true; return running.current }
    const once = async () => {
      const overview = await api.saga(sagaId)
      const had = loaded.current
      const stale = !had || had.saga !== sagaId || had.version !== overview.template_version || overview.template_version === undefined
        || Date.now() - had.at > RULESET_MAX_AGE_MS
      // The DM editing the template makes a change at every click: the new rules (hundreds of KB) are read once the
      // edits pause, not after each one: players after a longer pause, the DM's own screen after a short one (the
      // Template page shows each edit from its own answer; the rules are for the forms and sheets opened next)
      const version = overview.template_version
      const settle = Boolean(had) && had!.saga === sagaId && version !== undefined && Date.now() - had!.at <= RULESET_MAX_AGE_MS
      const wait = overview.me.role === 'admin' ? RULESET_SETTLE_DM_MS : RULESET_SETTLE_MS
      if (later.current !== null) { window.clearTimeout(later.current); later.current = null }
      if (stale && settle) {
        later.current = window.setTimeout(() => {
          later.current = null
          api.ruleset(sagaId).then((rules) => {
            loaded.current = { saga: sagaId, version, at: Date.now() }
            setRuleset(rules)
          }).catch(() => undefined)
        }, wait)
      } else if (stale) {
        const rules = await api.ruleset(sagaId)
        loaded.current = { saga: sagaId, version, at: Date.now() }
        setRuleset(rules)
      }
      setSaga(overview)
    }
    running.current = (async () => {
      try {
        do { again.current = false; await once() } while (again.current)
      } finally { running.current = null }
    })()
    return running.current
  }, [sagaId])

  useEffect(() => {
    setSaga(null)
    loaded.current = null
    Promise.all([api.saga(sagaId), api.ruleset(sagaId)])
      .then(([overview, rules]) => {
        loaded.current = { saga: sagaId, version: overview.template_version, at: Date.now() }
        setSaga(overview)
        setRuleset(rules)
      })
      .catch((e: Error) => setError(e.message))
  }, [sagaId])
  const characterTypes = useMemo(() => (ruleset ? typesOf(ruleset) : []), [ruleset])

  // Actions someone else ran (the DM: every one; everyone: those that tell everyone)
  const [notices, setNotices] = useState<ShownNotice[]>([])
  const noticeId = useRef(0)
  const dismissNotice = useCallback((id: number) => setNotices((list) => list.filter((n) => n.id !== id)), [])
  const [tokensVersion, setTokensVersion] = useState(0)
  const pings = usePingHub()
  const status = useSagaSocket(sagaId, (message) => {
    if (message.type === 'ping' || message.type === 'token_drag' || message.type === 'token_route' || message.type === 'action_focus') pings.emit(message as unknown as MapMessage)
    if (message.type === 'live_stage') setLive((message.stage as StageView | null) ?? null)
    if (message.type === 'saga_updated') void refreshSaga()
    if (message.type === 'stage_updated') listeners.current.forEach((l) => l(message.stage_ids as number[], message.request as string | null | undefined))
    if (message.type === 'attention') setAttention({ ...(message as unknown as AttentionMessage), nonce: Date.now() })
    if (message.type === 'location_updated') locationListeners.current.forEach((l) => l(message.id as number))
    if (message.type === 'tokens') setTokensVersion((n) => n + 1)
    if (message.type === 'action_notice') setNotices((list) => [...list.slice(-4), { ...(message as unknown as ActionNotice), id: ++noticeId.current }])
  })

  const onStageUpdated = useCallback((listener: StageListener) => {
    listeners.current.add(listener)
    return () => {
      listeners.current.delete(listener)
    }
  }, [])

  const onLocationUpdated = useCallback((listener: LocationListener) => {
    locationListeners.current.add(listener)
    return () => {
      locationListeners.current.delete(listener)
    }
  }, [])

  if (error) return <div className="page-message">{error}</div>
  if (!saga || !ruleset) return <div className="page-message">Opening the saga…</div>

  return (
    <SagaContext.Provider
      value={{
        sagaId,
        saga,
        ruleset,
        characterTypes,
        isAdmin: saga.me.role === 'admin',
        live,
        attention,
        status,
        tokensVersion,
        refreshSaga,
        onStageUpdated,
        onLocationUpdated,
        setLive,
      }}
    >
      <PingContext.Provider value={pings.subscribe}>{children}</PingContext.Provider>
      <ActionNotices notices={notices} onDismiss={dismissNotice} sagaId={saga.me.role === 'admin' ? sagaId : undefined} />
    </SagaContext.Provider>
  )
}

/** The Saga's calendar where there's no Saga context (the live link's screen: pages/LiveScreen.tsx). */
export const CalendarContext = createContext<Calendar | null>(null)

/** The calendar dates are read with: the Saga's, else the live screen's. */
export function useCalendar(): Calendar | null {
  const saga = useContext(SagaContext)
  const live = useContext(CalendarContext)
  return saga?.saga.calendar ?? live
}

/** The Saga, when inside one (Set views also render in tests and previews, outside a Saga, and on the live link's
 * screen, where they only show). */
export function useOptionalSaga(): SagaState | null {
  return useContext(SagaContext)
}

export function useSaga(): SagaState {
  const value = useContext(SagaContext)
  if (!value) throw new Error('useSaga outside SagaProvider')
  return value
}
