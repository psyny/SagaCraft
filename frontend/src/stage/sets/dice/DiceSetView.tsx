/**
 * The Dice roller Set: the 3D dice (dice/DiceScene.tsx) over the Set, and one toolbar the DM places like any other
 * (Controls): the **tray**. Its columns are the roll types:
 * - the results above, a row per roll on the Set (newest at the bottom): who rolled on the left, each roll type's
 *   result over its button;
 * - at the bottom: minimize, Roll, Ask for a roll (the DM), Clear (your row: your waiting dice and your rolls), Clear
 *   all, hide the rolled dice and the spotlight (the DM), then the roll-type buttons, a number in a circle over each saying how many of it you're about to roll (click it: one less).
 * Who can roll (settings) adds dice and rolls their own; others watch. Each member's waiting dice are theirs (players
 * see only their own; the DM everyone's, and clicks a waiting die to pick, unseen, the number it lands on: plan 63, the
 * number shows over the die, to the DM only). Plan 63: at the end of the waiting dice, Roll and Call off (your waiting
 * dice back out; your rolls stay). Rolls stay
 * on the Set until cleared; new throws bounce off them. With no dice on it, the Set lets clicks through (registry:
 * passThrough). See set_types/dice.py.
 * Plan 107: roll requests (RollRequests.tsx): the DM asks characters for a roll (the tray's Ask button); the prompts
 * wait at the top of the tray (minimized too), a player's own to click, the DM's to roll for them, preset or call off;
 * an answered one is a row like any other, its result the dice plus the character's bonus. And the spotlight
 * (Spotlight.tsx): the DM's flashlight in the tray darkens the Stage on every screen, a ring of light around the
 * rolled dice, until the DM turns it off; a roll, a clear and
 * hiding the dice turn it off. A die you add shows at once, ahead of the server (plan 111): the dice added in a row go
 * to it in one request, once a second passes without another or at your next click on the tray; your clicks reach the
 * server one after the other, in order. The tray's windows (ask for a roll, what dice land on) are in its toolbar.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../../../api'
import { bestInk } from '../../../color/theory'
import type { SceneDie, SceneRoll, Spot, TrayEdge } from '../../../dice/DiceScene'
// three.js is big: the 3D dice load with the first Dice roller shown, not with the app
const DiceScene = lazy(() => import('../../../dice/DiceScene'))
import { ActionIcon } from '../../../saga/conditions/IconField'
import { useOptionalSaga } from '../../../saga/SagaContext'
import { TITLE_H } from '../../constants'
import EyeIcon from '../../../components/EyeIcon'
import Popover, { anchorOf, type Anchor } from '../../../components/Popover'
import { AskRollIcon, ClearAllIcon, ClearIcon, ExpandIcon, MinimizeIcon, RollIcon, SpotModeIcon } from '../../SetIcons'
import Toolbar from '../../Toolbar'
import type { SetViewProps } from '../../types'
import { AskForm, PresetPicker, Prompts, bonusText, type AskDraft } from './RollRequests'
import Spotlight from './Spotlight'
import { SPOT_MODES, type DiceContent, type Roll, type RollPrompt, type RollRequest, type RollType, type RolledGroup, type SpotMode } from './types'
import { useStagePaused } from '../../StagePaused'

const MIN_KEY = (setId: number) => `sagacraft.diceTray.${setId}.min`
const HIDDEN_KEY = (setId: number) => `sagacraft.diceTray.${setId}.hidden`
const AS_KEY = (sagaId: number | undefined) => `sagacraft.rollAs.${sagaId}`
/**
 * Pure (plan 120): who a member rolls as. A player: one of their characters, the first unless they picked another
 * (none: themself). The DM: themself unless they picked a character.
 */
export function rollAs(options: { id: number; name: string }[], picked: number | null, isDm: boolean): number | null {
  if (picked !== null && options.some((o) => o.id === picked)) return picked
  return isDm ? null : options[0]?.id ?? null
}
/** Results rows shown (the latest); the earlier ones open on demand. */
const ROWS = 4
/** One member's waiting dice at most (the server's MAX_TRAY). */
const MAX_TRAY = 30
/** A roll type added a moment ago, shown before the server answers. */
interface Ahead { id: number; type: RollType; sent?: Sent }
/** A request of dice shown ahead: how many dice the member's tray must hold for them to be there (null: not out yet),
 *  and, once answered, the content the screen had then (any later one is the server's word on it). */
interface Sent { need: number | null; dice: number; answered: boolean; answeredOn: unknown }
const diceOf = (type: RollType) => type.dice.reduce((n, d) => n + d.count, 0)
/** Dice added go to the server together, once no other has been added for this long (or with the next click on the tray). */
const ADD_WAIT_MS = 1000
let aheadId = 0
/** Pure: how many of each roll type a member is about to roll (their waiting dice, by roll type). */
export function waiting(content: DiceContent, memberId: number | null | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const type of content.roll_types) {
    const dice = content.tray.filter((d) => d.member_id === memberId && d.type_id === type.id).length
    const per = type.dice.reduce((n, d) => n + d.count, 0) || 1
    if (dice) out[type.id] = Math.max(1, Math.round(dice / per))
  }
  return out
}

/** Pure: how far (px of the Set) a box covers the Set from one edge (0: not against that edge, or not over the Set). */
export function coverFrom(edge: 'bottom' | 'top' | 'left' | 'right', setBox: DOMRect, box: DOMRect, scale: number): number {
  const across = edge === 'bottom' || edge === 'top'
  const overlaps = across ? box.right > setBox.left && box.left < setBox.right : box.bottom > setBox.top && box.top < setBox.bottom
  if (!overlaps) return 0
  const px = edge === 'bottom' ? setBox.bottom - box.top : edge === 'top' ? box.bottom - setBox.top
    : edge === 'left' ? box.right - setBox.left : setBox.right - box.left
  const size = across ? setBox.height : setBox.width
  return px > 0 && px < size * 0.6 ? px * scale : 0
}

export default function DiceSetView({ set, mode, editor }: SetViewProps) {
  const content = set.content as DiceContent
  const saga = useOptionalSaga()
  const role = saga?.saga.me.role
  const sagaId = editor?.sagaId ?? saga?.sagaId
  const isDm = role === 'admin' && Boolean(editor)
  const me = saga?.saga.me.member_id
  // Rolling: who may (the server says), on the Stage (not while building it)
  const paused = useStagePaused() // players: the DM paused the game (plan 58)
  const canRoll = Boolean(sagaId) && mode !== 'build' && (isDm || (role === 'player' && content.can_roll !== false && !paused))
  // Answering a roll request: its character's players whatever "who rolls" says (the server checks whose it is)
  const canAnswer = Boolean(sagaId) && mode !== 'build' && (isDm || (role === 'player' && !paused))
  const W = set.width, H = set.height - TITLE_H
  const [error, setError] = useState('')
  const [picking, setPicking] = useState<number | null>(null)
  const [allRows, setAllRows] = useState(true) // every row shows until the tray is told to keep only the latest
  // Rolled dice this person hid (a click on one): only for them, kept in this browser
  const [hiddenDice, setHiddenDice] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY(set.id)) || '[]') as number[]) } catch { return new Set() }
  })
  const hideDie = (id: number) => setHiddenDice((current) => {
    const ids = new Set(rolls.flatMap((r) => r.groups.flatMap((g) => g.dice.map((d) => d.id)))) // forget dice no longer there
    const next = new Set([...current].filter((d) => ids.has(d)))
    next.add(id)
    localStorage.setItem(HIDDEN_KEY(set.id), JSON.stringify([...next]))
    return next
  })
  // Plan 120: who they roll as (kept in this browser, per Saga)
  const asOptions = isDm ? content.ask?.characters ?? [] : content.roll_as ?? []
  const [pickedAs, setPickedAs] = useState<number | null>(() => {
    const kept = Number(localStorage.getItem(AS_KEY(sagaId)) ?? '')
    return kept > 0 ? kept : null
  })
  const as = rollAs(asOptions, pickedAs, isDm)
  const pickAs = (id: number | null) => { setPickedAs(id); localStorage.setItem(AS_KEY(sagaId), id === null ? '' : String(id)) }
  const rollArgs = as === null ? {} : { as }
  const [minimized, setMinimized] = useState(() => localStorage.getItem(MIN_KEY(set.id)) === '1')
  const minimize = (on: boolean) => { setMinimized(on); localStorage.setItem(MIN_KEY(set.id), on ? '1' : '0') }
  // Results show once their dice land (rolls there when this opened already have)
  const rolls = content.rolls ?? []
  const [landed, setLanded] = useState<Set<number>>(() => new Set(rolls.map((r) => r.id)))
  const land = (id: number) => setLanded((current) => (current.has(id) ? current : new Set(current).add(id)))
  const speed = content.speed ?? 2
  useEffect(() => {
    // In case the throw can't be drawn (no WebGL): the results come anyway
    const timers = rolls.filter((r) => !landed.has(r.id)).map((r) => window.setTimeout(() => land(r.id), speed > 5 ? 0 : 7000 / speed))
    return () => timers.forEach((t) => window.clearTimeout(t))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolls.map((r) => r.id).join(','), speed])

  // One click's request after the other's answer: a Roll clicked right after a die never reaches the server first
  const queue = useRef<Promise<unknown> | null>(null) // the request still out, or waiting its turn (null: none)
  const request = (name: string, args: Record<string, unknown> = {}, onSend?: () => void): Promise<boolean> => {
    if (!sagaId) return Promise.resolve(false)
    const send = async () => {
      onSend?.()
      setError('')
      try {
        // (Not through the editor's run: an act's answer holds no Stage; the push brings it)
        await api.act(sagaId, set.id, name, args)
        return true
      } catch (e) {
        setError((e as Error).message)
        window.setTimeout(() => setError(''), 3000)
        return false
      }
    }
    const next: Promise<boolean> = queue.current ? queue.current.then(send) : send() // nothing out: it goes now
    queue.current = next
    void next.then(() => { if (queue.current === next) queue.current = null })
    return next
  }
  // Dice added a moment ago show at once: the server's answer can take a while on a far server, a click mustn't.
  // The server's dice take their place in the very render that brings them (never both on the screen: a die that's
  // there doesn't drop in again): a request's dice have landed once the member's tray holds as many as it should
  // with them, or with the first content after its answer
  const [ahead, setAhead] = useState<Ahead[]>([])
  const latest = useRef(content)
  latest.current = content
  const flying = useRef<Sent[]>([]) // the requests out, their dice not yet in the content
  const mineIn = (c: DiceContent) => c.tray.filter((d) => d.member_id === me).length
  const arrived = (sent: Sent | undefined, c: DiceContent) => Boolean(sent)
    && ((sent!.need !== null && mineIn(c) >= sent!.need) || (sent!.answered && sent!.answeredOn !== c))
  useEffect(() => {
    flying.current = flying.current.filter((sent) => !arrived(sent, content))
    setAhead((list) => (list.some((a) => arrived(a.sent, content)) ? list.filter((a) => !arrived(a.sent, content)) : list))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content])
  // ...and reach the server together: one request for the dice added in a row, once a second passes without another
  // (or at the next click on the tray: Roll, Clear, one less), not one request per die
  const unsent = useRef<Ahead[]>([])
  const timer = useRef<number | null>(null)
  const shownAhead = ahead.filter((a) => !arrived(a.sent, content))
  const flush = () => {
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null }
    const batch = unsent.current
    if (!batch.length) return
    unsent.current = []
    const ids = new Set(batch.map((a) => a.id))
    const sent: Sent = { need: null, dice: batch.reduce((n, a) => n + diceOf(a.type), 0), answered: false, answeredOn: null }
    setAhead((list) => list.map((a) => (ids.has(a.id) ? { ...a, sent } : a)))
    void request('tray.add', { type_ids: batch.map((a) => a.type.id) }, () => {
      // As it goes out: the tray as the server has it, the dice of the requests before it, and its own
      sent.need = mineIn(latest.current) + flying.current.reduce((n, other) => n + other.dice, 0) + sent.dice
      flying.current = [...flying.current, sent]
    }).then((ok) => {
      sent.answered = true
      sent.answeredOn = latest.current
      if (!ok) flying.current = flying.current.filter((other) => other !== sent)
      setAhead((list) => (ok ? [...list] : list.filter((a) => !ids.has(a.id)))) // refused: they go
    })
  }
  const act = (name: string, args: Record<string, unknown> = {}) => { flush(); return request(name, args) }
  const flushLast = useRef(flush)
  flushLast.current = flush
  useEffect(() => () => flushLast.current(), []) // the Set going off the screen: what's waiting is sent
  const add = (type: RollType) => {
    const per = diceOf(type)
    const waitingNow = mineIn(content) + shownAhead.reduce((n, a) => n + diceOf(a.type), 0)
    if (me == null || waitingNow + per > MAX_TRAY) return void act('tray.add', { type_ids: [type.id] }) // the server says why not
    const one: Ahead = { id: --aheadId, type }
    unsent.current = [...unsent.current, one]
    setAhead((list) => [...list, one])
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, ADD_WAIT_MS)
  }
  /** One of a roll type less: one not sent yet just goes; else the server's. */
  const take = (type: RollType) => {
    const last = [...unsent.current].reverse().find((a) => a.type.id === type.id)
    if (!last) return void act('tray.take', { type_id: type.id })
    unsent.current = unsent.current.filter((a) => a !== last)
    setAhead((list) => list.filter((a) => a.id !== last.id))
    if (!unsent.current.length && timer.current !== null) { window.clearTimeout(timer.current); timer.current = null }
  }

  // The DM's own changes (roll requests) are commands: the Stage comes back with them
  const command = async (name: string, args: Record<string, unknown> = {}) => {
    if (!editor) return
    setError('')
    try {
      await editor.run(() => api.setCommand(editor.sagaId, set.id, name, args))
    } catch (e) {
      setError((e as Error).message)
      window.setTimeout(() => setError(''), 3000)
    }
  }
  const requests = content.requests ?? []
  const [asking, setAsking] = useState(false)
  const askDraft = useRef<AskDraft | null>(null)
  const [presetFor, setPresetFor] = useState<number | null>(null)
  const preset = ((): { request: RollRequest; prompt: RollPrompt } | null => {
    for (const request of requests) for (const prompt of request.prompts) if (prompt.id === presetFor) return { request, prompt }
    return null
  })()

  // The spotlight: the mode the DM set for everyone (the server's); it stays, roll after roll
  const spot: SpotMode = SPOT_MODES.some((m) => m.key === content.spotlight) ? content.spotlight! : 'off'
  const lit = spot !== 'off'
  const [spotMenu, setSpotMenu] = useState<Anchor | null>(null)
  const spots = useRef<(() => Spot[]) | null>(null)
  const own = content.tray.find((d) => d.member_id === me)
  const myColor = own?.color ?? saga?.saga.me.color ?? saga?.saga.members?.find((m) => m.id === me)?.color ?? '#9b92a4'
  const myStyle = own?.style ?? saga?.saga.me.die_style ?? 'minimal'
  const waitingDice: DiceContent['tray'] = [...content.tray, ...shownAhead.flatMap((a) => a.type.dice.flatMap((line, l) => Array.from({ length: line.count }, (_, i) => ({
    id: a.id * 1000 - l * 100 - i, group: a.id, type_id: a.type.id, sides: line.sides, member_id: me as number, member: '', color: myColor, style: myStyle, forced: null,
  }))))]
  const tray: SceneDie[] = waitingDice.map((d) => ({ id: d.id, sides: d.sides, color: d.color, style: d.style, forced: d.forced ?? null }))
  const scene: SceneRoll[] = rolls.map((r) => ({
    id: r.id, seed: r.seed,
    dice: r.groups.flatMap((g) => g.dice.map((d) => ({ id: d.id, sides: d.sides, value: d.value, color: g.color, style: g.style }))),
  }))
  // The spotlight's names: who rolled each die
  const rollers = new Map(rolls.flatMap((r) => r.groups.flatMap((g) => g.dice.map((d): [number, { name: string; color: string }] => [d.id, { name: r.by, color: r.color ?? g.color }]))))
  const pickedDie = content.tray.find((d) => d.id === picking)
  const counts = waiting({ ...content, tray: waitingDice }, me)
  const mine = waitingDice.some((d) => d.member_id === me)
  const myRows = rolls.some((r) => r.member_id === me)
  const rows = rolls.filter((r) => landed.has(r.id))
  const types = content.roll_types
  const showTray = canRoll || rows.length > 0 || mode === 'build' || requests.length > 0
  const prompts = (
    <Prompts requests={requests} isDm={isDm} disabled={!canAnswer} onRoll={(p, roll) => void act('request.roll', { prompt_id: p.id, ...(roll ? { roll } : {}) })}
      onPreset={(_, p) => { setAsking(false); setPicking(null); setPresetFor(p.id) }} onDismiss={(args) => void command('request.dismiss', args)} />
  )
  // Where the tray's controls cover the Set (wherever the DM placed them): the waiting dice go above them
  const edge = (content.tray_edge ?? 'bottom') as TrayEdge
  const root = useRef<HTMLDivElement>(null)
  const [trayEl, setTrayEl] = useState<HTMLDivElement | null>(null)
  const [cover, setCover] = useState(0)
  const [measured, setMeasured] = useState(false)
  useLayoutEffect(() => {
    const box = trayEl?.closest('.set-toolbar') ?? trayEl
    if (!root.current || !box) {
      setCover(0)
      // No tray (yet): give it a moment to mount before the rolls already there are placed
      const timer = window.setTimeout(() => setMeasured(true), showTray ? 300 : 0)
      return () => window.clearTimeout(timer)
    }
    const measure = () => {
      const a = root.current!.getBoundingClientRect()
      const px = coverFrom(edge, a, box.getBoundingClientRect(), a.height ? H / a.height : 1)
      setCover(Math.round(px / 8) * 8)
      setMeasured(true)
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(box)
    observer?.observe(root.current)
    return () => observer?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edge, trayEl, H])

  // The rolls already there wait for the cards to stop moving (they slide in when the Stage opens): they rest by them
  const aims = content.over_character !== false && rolls.some((r) => r.resource_id != null)
  const [steady, setSteady] = useState(!aims)
  useEffect(() => {
    if (steady) return
    let last: string | null = null, tries = 0
    const timer = window.setInterval(() => {
      const now = [...document.querySelectorAll('[data-card-resource]')].map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}` }).join(';')
      if (now === last || ++tries > 16) { window.clearInterval(timer); setSteady(true) }
      last = now
    }, 120)
    return () => window.clearInterval(timer)
  }, [steady])
  // Plan 148: the spotlight ties a die to its character's card when that is on the Stage (no name then). A standee
  // is no card to tie to: its roller's name is shown, tied to the dice
  const dieRoll = new Map(rolls.flatMap((r) => r.groups.flatMap((g) => g.dice.map((d): [number, Roll] => [d.id, r]))))
  const cardOf = (dieId: number) => {
    const roll = content.over_character === false ? undefined : dieRoll.get(dieId)
    for (const card of roll ? cardsOf(roll) : []) {
      const r = card.getBoundingClientRect()
      if (r.width && r.height) return card.querySelector('.standee-clip') ? null : r
    }
    return null
  }
  // Plan 147: a character's dice land by its card in an Actors Scene on this Stage (beside it where its scene has
  // room, else on it; a standee: over its head, else on it), in this Set's own px; null when it has none here (they land anywhere, as thrown)
  const landBy = (rollId: number) => {
    const roll = content.over_character === false ? undefined : rolls.find((r) => r.id === rollId)
    const a = root.current?.getBoundingClientRect()
    if (!roll || !a || !a.width) return null
    const k = a.width / W
    const own = (r: { left: number; top: number; width: number; height: number }) => ({ x: (r.left - a.left) / k, y: (r.top - a.top) / k, w: r.width / k, h: r.height / k })
    for (const card of cardsOf(roll)) {
      const r = card.getBoundingClientRect()
      const scene = card.closest<HTMLElement>('.scene-body')
      if (!r.width || !r.height || !scene) continue
      const s = scene.getBoundingClientRect()
      const zoom = scene.offsetWidth ? s.width / scene.offsetWidth : 1
      // Where a card is going (it may be on its way: a roll that changes the order moves them), not where it is now
      const placeOf = (e: HTMLElement) => {
        const at = (e.dataset.cardAt ?? '').split(',').map(Number)
        return at.length === 4 && at.every(Number.isFinite) ? { left: s.left + at[0] * zoom, top: s.top + at[1] * zoom, width: at[2] * zoom, height: at[3] * zoom } : e.getBoundingClientRect()
      }
      const place = placeOf(card)
      // On a standee, when there is no room beside it: about the middle of its picture
      const p = card.querySelector('.standee-clip')?.getBoundingClientRect()
      const side = p ? Math.min(p.width, p.height) : 0
      return {
        card: own(place), bounds: own(s), above: Boolean(p),
        over: p && side ? own({ left: p.left + p.width / 2 - side / 2 + place.left - r.left, top: p.top + p.height / 2 - side / 2 + place.top - r.top, width: side, height: side }) : undefined,
        others: [...scene.querySelectorAll<HTMLElement>('[data-card-id]')].filter((e) => e !== card).map((e) => own(placeOf(e))).filter((b) => b.w && b.h),
      }
    }
    return null
  }

  return (
    <div ref={root} className={`dice-set mode-${mode}`} style={{ height: H }}>
      <Suspense fallback={null}>
        <DiceScene width={W} height={H} tray={tray} rolls={scene} edge={edge} trayInset={cover} ready={measured && steady}
          speed={speed} size={content.dice_size ?? 1} still={saga?.saga.me.dice_still} simple={saga?.saga.me.dice_simple}
          onDieClick={isDm && mode !== 'build' ? (id) => { if (id > 0) { setAsking(false); setPresetFor(null); setPicking(id) } } : undefined}
          onRolledClick={mode !== 'build' ? hideDie : undefined} showRolled={!content.rolled_hidden} hiddenDice={hiddenDice}
          onSettled={land} forcedLabels={isDm && mode !== 'build'} spots={spots} landBy={landBy}
          trayActions={mine && canRoll ? (
            <>
              <button className="dice-tray-icon roll" aria-label="Roll your dice" title="Roll your dice" onClick={() => void act('roll', rollArgs)}><RollIcon /></button>
              <button className="dice-tray-icon" aria-label="Call off the roll" title="Call off the roll: your waiting dice back out (your rolls stay)"
                onClick={() => void act('tray.clear')}><ClearIcon /></button>
            </>
          ) : undefined} />
      </Suspense>
      {mode !== 'build' && <Spotlight on={lit && rolls.length > 0 && !content.rolled_hidden} mode={spot} anchor={root} spots={spots} id={set.id} names={rollers} cardOf={cardOf} />}
      {showTray && (
        <Toolbar id="tray">
          {/* Minimized: only the button that opens it again (the results and the roll types go) */}
          {canRoll && minimized ? (
            <div ref={setTrayEl} className="dice-tray minimized">
              {prompts}
              <button className="dice-tray-icon" aria-label="Show the dice tray" title="Show the dice tray (roll types, results)" onClick={() => minimize(false)}><ExpandIcon /></button>
            </div>
          ) : (
          <div ref={setTrayEl} className="dice-tray" style={{ gridTemplateColumns: `auto repeat(${types.length}, minmax(52px, auto))` }}>
            {prompts}
            {rows.length > ROWS && (
              <button className="small ghost dice-tray-more" onClick={() => setAllRows(!allRows)}>
                {allRows ? '－ Only the latest' : `＋${rows.length - ROWS} earlier`}
              </button>
            )}
            {(allRows ? rows : rows.slice(-ROWS)).map((roll) => <ResultRow key={roll.id} roll={roll} types={types} />)}
            {canRoll && (
              <>
                <div className="dice-tray-controls">
                  <button className="dice-tray-icon" aria-label="Minimize the tray" title="Minimize (only the results stay)" onClick={() => minimize(true)}><MinimizeIcon /></button>
                  <button className="dice-tray-icon roll" aria-label="Roll" title="Roll your dice" disabled={!mine} onClick={() => void act('roll', rollArgs)}><RollIcon /></button>
                  {asOptions.length > 0 && (
                    <label className="dice-roll-as" title="Who rolls: the roll is named after this character">
                      <span className="muted small">as</span>
                      <select aria-label="Roll as" value={as ?? ''} onChange={(e) => pickAs(e.target.value ? Number(e.target.value) : null)}>
                        {isDm && <option value="">Myself</option>}
                        {asOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                  )}
                  {isDm && content.ask && (
                    <button className={`dice-tray-icon ${asking ? 'on' : ''}`} aria-label="Ask for a roll" aria-expanded={asking}
                      title="Ask characters for a roll: their players click to roll it, their bonus added"
                      onClick={() => { setPicking(null); setPresetFor(null); setAsking(!asking) }}><AskRollIcon /></button>
                  )}
                  <button className="dice-tray-icon" aria-label="Clear my row" title="Clear your row: your dice waiting and your rolls" disabled={!mine && !myRows} onClick={() => void act('clear')}><ClearIcon /></button>
                  {isDm && (
                    <>
                      <button className="dice-tray-icon" aria-label="Clear every row" title="Clear every row (everyone's dice and rolls)"
                        disabled={!content.tray.length && !rolls.length} onClick={() => void act('clear.all')}><ClearAllIcon /></button>
                      <button className={`dice-tray-icon ${content.rolled_hidden ? 'off' : ''}`} disabled={!rolls.length}
                        aria-label={content.rolled_hidden ? 'Show the rolled dice' : 'Hide the rolled dice'} aria-pressed={!content.rolled_hidden}
                        title={content.rolled_hidden ? 'Show the rolled dice again (for everyone)' : 'Hide the rolled dice for everyone (the results stay; a new roll shows them again)'}
                        onClick={() => void act('rolls.hide', { hidden: !content.rolled_hidden })}><EyeIcon open={!content.rolled_hidden} /></button>
                    </>
                  )}
                  {isDm && (
                  <button className={`dice-tray-icon ${lit ? 'on' : ''}`} aria-haspopup="menu" aria-expanded={Boolean(spotMenu)}
                    aria-label={`Spotlight: ${SPOT_MODES.find((m) => m.key === spot)!.name}`}
                    title="How the rolled dice are marked on every screen. It stays as you set it, roll after roll"
                    onClick={(e) => setSpotMenu(anchorOf(e.currentTarget))}><SpotModeIcon mode={spot} /></button>
                  )}
                  {spotMenu && (
                    <Popover anchor={spotMenu} onClose={() => setSpotMenu(null)} className="spot-modes">
                      <div role="menu" aria-label="Spotlight">
                        {[...SPOT_MODES].reverse().map((m) => (
                          <button key={m.key} type="button" role="menuitemradio" aria-checked={spot === m.key} className={`spot-mode ${spot === m.key ? 'on' : ''}`}
                            title={m.hint} onClick={() => { setSpotMenu(null); if (m.key !== spot) void act('spotlight', { mode: m.key }) }}>
                            <SpotModeIcon mode={m.key} /><span>{m.name}</span>
                          </button>
                        ))}
                      </div>
                    </Popover>
                  )}
                </div>
                {types.map((r) => (
                  <div key={r.id} className="dice-tray-type">
                    <button className="small dice-type" title={r.label} onClick={() => add(r)}>{r.name}</button>
                    {counts[r.id] > 0 && (
                      <button className="dice-badge" aria-label={`One ${r.name} less (${counts[r.id]})`} title="One less" onClick={() => take(r)}>
                        {counts[r.id]}
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
            {!canRoll && (rows.length > 0 || mode === 'build') && (
              <>
                <div className="dice-tray-controls" />
                {types.map((r) => <div key={r.id} className="dice-tray-label" title={r.label}>{r.name}</div>)}
              </>
            )}
          </div>
          )}
          {error && <span className="small error-inline">{error}</span>}
          <TrayWindows>
      {asking && isDm && content.ask && (
        <AskForm types={types} options={content.ask} draft={askDraft.current} onClose={() => setAsking(false)}
          onAsk={(args, draft) => { askDraft.current = draft; setAsking(false); void command('request.create', { ...args }) }} />
      )}
      {preset && isDm && (
        <PresetPicker title={`${preset.request.label}, ${preset.prompt.name} (${preset.request.dice})`} sides={preset.request.sides} forced={preset.prompt.forced}
          onClose={() => setPresetFor(null)} onPick={(values) => { setPresetFor(null); void command('request.force', { prompt_id: preset.prompt.id, values }) }} />
      )}
      {pickedDie && (
        <div className="dice-pick" data-interactive onPointerDown={(e) => e.stopPropagation()}>
          <div className="dice-pick-head">
            <strong>d{pickedDie.sides}{pickedDie.member_id !== me ? ` (${pickedDie.member})` : ''}: land on…</strong>
            <span className="muted small">Only you see this.</span>
            <button className="small ghost" aria-label="Close" onClick={() => setPicking(null)}>✕</button>
          </div>
          {pickedDie.sides <= 20 ? (
            <div className="dice-pick-values">
              {Array.from({ length: pickedDie.sides }, (_, i) => i + 1).map((v) => (
                <button key={v} className={`small ${pickedDie.forced === v ? 'primary' : ''}`} onClick={() => { void act('tray.force', { die_id: pickedDie.id, value: v }); setPicking(null) }}>{v}</button>
              ))}
            </div>
          ) : (
            <form onSubmit={(e) => {
              e.preventDefault()
              const v = Number((e.currentTarget.elements.namedItem('v') as HTMLInputElement).value)
              if (v >= 1 && v <= pickedDie.sides) { void act('tray.force', { die_id: pickedDie.id, value: v }); setPicking(null) }
            }}>
              <input name="v" type="number" min={1} max={pickedDie.sides} defaultValue={pickedDie.forced ?? ''} autoFocus aria-label="Value" />
              <button className="small primary">Pick</button>
            </form>
          )}
          <button className="small ghost" onClick={() => { void act('tray.force', { die_id: pickedDie.id, value: null }); setPicking(null) }}>Let it roll (random)</button>
        </div>
      )}
          </TrayWindows>
        </Toolbar>
      )}
    </div>
  )
}

/** The cards of a roll's character on the page (Actors Scenes): an instance's own card first, else its character's. */
function cardsOf(roll: Roll): HTMLElement[] {
  const own = roll.actor_id != null ? [...document.querySelectorAll<HTMLElement>(`[data-card-id="${roll.actor_id}"][data-card-resource]`)] : []
  return own.length || roll.resource_id == null ? own : [...document.querySelectorAll<HTMLElement>(`[data-card-resource="${roll.resource_id}"]`)]
}

/**
 * The tray's windows, kept on the screen: they open over the tray (under it when there's no room above), and move
 * sideways off the screen's edges.
 */
function TrayWindows({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.dice-pick')
    if (!el) return
    el.classList.remove('below')
    el.style.marginLeft = ''
    let at = el.getBoundingClientRect()
    if (at.top < 4) { el.classList.add('below'); at = el.getBoundingClientRect() }
    const shift = at.left < 4 ? 4 - at.left : at.right > window.innerWidth - 4 ? window.innerWidth - 4 - at.right : 0
    if (shift) el.style.marginLeft = `${shift}px`
  })
  return <div ref={box} style={{ display: 'contents' }}>{children}</div>
}

/** One roll's row: who rolled, then each roll type's result in its column (other roll types, by name, at the end). */
function ResultRow({ roll, types }: { roll: Roll; types: RollType[] }) {
  const color = roll.color ?? roll.groups[0]?.color ?? '#888888'
  const byType = new Map(roll.groups.map((g) => [g.type_id, g]))
  const others = roll.groups.filter((g) => !types.some((t) => t.id === g.type_id))
  const asked = roll.groups.find((g) => g.request) // a roll request's answer: for which character, what was asked
  return (
    <>
      <div className="dice-tray-who" style={{ borderColor: color }} title={roll.player && roll.player !== roll.by ? `Rolled by ${roll.player}` : undefined}>
        <span className="dice-dot" style={{ background: color }} />{roll.by}
        {asked?.request && (
          <span className="dice-asked">· {asked.name}
            {asked.request.rolled_by && <span className="muted small"> (rolled by {asked.request.rolled_by})</span>}
          </span>
        )}
      </div>
      {(others.length === 0 || others.length < roll.groups.length) && types.map((t) => {
        const g = byType.get(t.id)
        return <div key={t.id} className="dice-tray-cell">{g && <Result group={g} />}</div>
      })}
      {/* What isn't one of the tray's roll types (an action's formulas): a line each: the result, then what made it */}
      {others.length > 0 && (
        <div className="dice-tray-lines">
          {others.map((g) => {
            const what = g.name.endsWith(` (${g.label})`) ? g.name.slice(0, -g.label.length - 3) : g.name
            return (
              <div key={g.group} className="dice-tray-line" title={`${g.name}: ${g.dice.map((d) => d.value).join(', ')} → ${g.result}`}>
                <span className="dice-total">{g.result}</span>
                <span className="dice-line-what"><ActionIcon icon={g.icon?.shape} color={g.icon?.color} />{what}</span>
                {what !== g.name && <span className="dice-sum">{g.label}</span>}
                <span className="dice-values">
                  {g.dice.slice(0, 12).map((d) => <span key={d.id} className="dice-value counted" style={{ background: g.color, color: bestInk(g.color) }}>{d.value}</span>)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

function Result({ group }: { group: RolledGroup }) {
  const times = group.name.match(/×(\d+)$/)?.[1]
  const asked = group.request
  return (
    <div className="dice-result-cell" style={{ borderColor: group.color }}
      title={`${group.name} (${group.label}): ${group.dice.map((d) => d.value).join(', ')}${asked?.thing ? ` ${bonusText(asked, asked.bonus)} (${asked.thing})` : ''} → ${group.result}`}>
      <span className="dice-total">{group.result}</span>
      {asked?.thing && <span className="dice-sum">{asked.natural} {bonusText(asked, asked.bonus)}</span>}
      {times && <span className="dice-times">×{times}</span>}
      {group.dice.length > 1 && group.dice.length <= 8 && (
        <span className="dice-values">
          {group.dice.map((d) => (
            <span key={d.id} className={`dice-value ${d.counted ? 'counted' : ''}`} style={d.counted ? { background: group.color, color: bestInk(group.color) } : undefined}>{d.value}</span>
          ))}
        </span>
      )}
    </div>
  )
}
