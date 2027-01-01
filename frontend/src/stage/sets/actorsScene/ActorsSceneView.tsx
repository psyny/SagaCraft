import { AnimatePresence, motion } from 'framer-motion'
import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { api } from '../../../api'
import Popover, { anchorOf, type Anchor } from '../../../components/Popover'
import CharacterSheetModal from '../../../saga/sheet/CharacterSheet'
import { useStagePaused } from '../../StagePaused'
import { useOptionalSaga } from '../../../saga/SagaContext'
import { useCanvas } from '../../CanvasContext'
import { TITLE_H } from '../../constants'
import { useHeld } from '../../held'
import { useShownPart } from '../../shownPart'
import Toolbar from '../../Toolbar'
import type { SetViewProps } from '../../types'
import { sceneCommands } from './commands'
import CreatureCard, { AttributeRow } from './CreatureCard'
import { MarkSlots } from '../../../saga/sheet/SheetValue'
import { CARD_W, computeLayout, floatOf, moveItem, nearestSlot, PADDING, STANDEE_DEFAULT_RATIO, standeeHoverAttributes, tabLayout } from './layout'
import OrderTray from './OrderTray'
import { StandeeFigure, standeeFlip, StandeeInfo, useStandeeRatios } from './Standee'
import { CardMenu } from './PlayMenus'
import TurnControls from './TurnControls'
import { cardShadowCss, creatureOf, findValue, inStyle, sceneOf, shownTake, tabView, type ActorsSceneContent, type CardAttribute } from './types'
import ValueEditor from './ValueEditor'
import { openAddCreatures, setNotesShown, setViewedTab, useAddCreatures, useNotesShown, usePreparedTake, useViewedTab } from './viewedTab'
import AddCreatures from './AddCreatures'
import Modal from '../../../components/Modal'
import ConditionsGrid from '../../../saga/conditions/ConditionsGrid'
import ActionsPanel, { InstanceActions, useResourceActions } from '../../../saga/ActionsPanel'
import Review from './Review'
import TakePicker from './Takes'
import Notes from './Notes'
import { NotesIcon } from '../../SetIcons'

interface Drag {
  id: number
  pointer: number
  startX: number
  startY: number
  dx: number
  dy: number
  moved: boolean
}

type Pop =
  | { kind: 'card'; cardId: number; anchor: Anchor }
  | { kind: 'value'; cardId: number; attrKey: string; anchor: Anchor }
  | { kind: 'order'; anchor: Anchor }
  // Plan 76: the Conditions grid for a card's creature; the review of conditions' moments
  | { kind: 'conditions'; cardId: number; anchor: Anchor }
  | { kind: 'review'; anchor: Anchor }

/** Plan 76: a card's actions (a character's; an instance's own values), in a window from its menu. */
function CardActions({ sagaId, card }: { sagaId: number; card: { id: number; resource_id: number; instance?: number | null } }) {
  const { data } = useResourceActions(sagaId, card.instance ? null : card.resource_id)
  return card.instance ? <InstanceActions actorId={card.id} /> : <ActionsPanel resourceId={card.resource_id} data={data} />
}

/**
 * Cards on the Stage, one tab at a time.
 * - view:  read-only (players): the active tab,
 * - play:  the DM switches tabs (players follow), drags cards, clicks a card for its sheet (plan 89; a right click
 *          or a two-finger tap: its menu), a value to change it, and runs turns,
 * - build: the DM picks the tab to build and the take to prepare (players don't follow) and clicks a card to select it.
 * Plan 116: in the Standee layout the creatures are standees: cutouts standing on the scene's bottom, behind a status
 * bar that holds their values; clicks, drags, the spotlight and the highlight are the cards'.
 * Plan 96: the scene shows one take (Play: the live one; Build: the one prepared), its creatures and their state.
 * The DM's controls are in toolbars the Stage places (stage/Toolbar.tsx): "main" (＋ Add creatures, the notes button,
 * the take dropdown, then the tabs), "turns" (Play, when the tab has turn controls) and "notes" (the take's notes, the
 * DM's only; shown or hidden by the notes button). They float, so the DM's cards sit exactly where the players' do.
 */
export default function ActorsSceneView({ set, mode, editor, selectedActorId, onSelectActor, attention }: SetViewProps) {
  const full = set.content as ActorsSceneContent
  // Plan 96: the take shown (players: the live one, all they get)
  const prepared = usePreparedTake(set.id)
  const takeId = shownTake(full, prepared, mode === 'build')
  const content = sceneOf(full, takeId)
  const take = full.takes?.find((t) => t.id === takeId)
  useShownPart(editor, Boolean(content.pending), `take:${takeId}`)
  const notesShown = useNotesShown(set.id)
  const { scale } = useCanvas()
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  // Plan 114: a card just dropped stays where it was let go, and a new order stays as dragged, until the server has
  // the last change: dragging again before its answer starts from what is on screen
  const [held, hold] = useHeld<{ x: number; y: number; at: string }>()
  const [heldOrder, holdOrder] = useHeld<{ ids: number[]; at: string }>()
  const [pop, setPop] = useState<Pop | null>(null)
  // Plan 116: the standee the pointer is on (its hover values show)
  const [hoverId, setHoverId] = useState<number | null>(null)
  const hoverEvents = (id: number) => ({ onPointerEnter: () => setHoverId(id), onPointerLeave: () => setHoverId((old) => (old === id ? null : old)) })
  // The character sheet opened from a card (a click; plan 89: the DM's too, the menu on a right click)
  const [sheetCardId, setSheetCardId] = useState<number | null>(null)
  const [actionsCardId, setActionsCardId] = useState<number | null>(null)
  const saga = useOptionalSaga()
  const paused = useStagePaused() // players: the DM paused the game (plan 58)
  const admin = content.tabs !== undefined
  const built = useViewedTab(set.id)
  const adding = useAddCreatures(set.id)
  const viewedId = mode === 'build' && built !== null && content.tabs?.some((t) => t.id === built) ? built : content.active_tab
  const viewed = tabView(content, viewedId)
  const { tab } = viewed
  // Inactive characters: off the Set (the DM still finds them, faded, in Build)
  const at = `${takeId}:${tab.id}` // what a held place or order belongs to
  const dragged = heldOrder.get(0)
  const inOrder = dragged && dragged.at === at
    ? [...viewed.cards].sort((a, b) => (dragged.ids.indexOf(a.id) + 1 || 1e9) - (dragged.ids.indexOf(b.id) + 1 || 1e9)) : viewed.cards
  const cards = useStandeeRatios(mode === 'build' ? inOrder : inOrder.filter((c) => !c.inactive))
  // The spotlit card: in the middle of the scene, as tall as its margins allow (never while it's being built)
  const spotId = tab.spotlight && mode !== 'build' ? tab.highlight_actor_id : null
  const commands = editor ? sceneCommands(editor, set.id, takeId) : null
  const strip = admin && mode !== 'view'
  const turns = Boolean(editor) && strip && mode === 'play' && Boolean(tab.turn_controls)
  const height = set.height - TITLE_H
  const current = tab.turn.actor_id
  const layout = tabLayout(tab)
  const rects = computeLayout(cards, tab.shape, set.width, height, layout.gap, layout.options)
  if (tab.shape === 'free') {
    for (const [id, place] of held) {
      const rect = rects.get(id)
      if (rect && place.at === at) rects.set(id, { ...rect, x: place.x, y: place.y })
    }
  }
  const standees = tab.shape === 'standee'
  const spotRect = spotId !== null ? rects.get(spotId) : undefined
  if (spotId !== null && spotRect && standees) {
    // A spotlit standee steps to the middle of the row, its size and its feet where they were
    rects.set(spotId, { ...spotRect, x: Math.round((set.width - spotRect.w) / 2) })
  } else if (spotId !== null && spotRect) {
    // 350 % of a card at most, 100 px from the scene's top and bottom
    const SPOT_SCALE = 3.5, SPOT_MARGIN = 100
    const cardH = spotRect.h / (spotRect.scale ?? 1)
    const roomH = Math.max(40, height - SPOT_MARGIN * 2), roomW = Math.max(40, set.width - PADDING * 2)
    const scale = Math.min(SPOT_SCALE, roomH / cardH, roomW / CARD_W)  // its proportions kept; smaller when the scene has no room
    rects.set(spotId, { ...spotRect, scale, h: cardH * scale, x: (set.width - CARD_W * scale) / 2, y: (height - cardH * scale) / 2 })
  }
  const rotating = tab.flow === 'rotate' && current !== null
  const canReorder = tab.order_by === 'custom' && tab.shape !== 'bar' && tab.shape !== 'free' && tab.shape !== 'scatter' && !rotating
  const canDrag = mode === 'play' && Boolean(editor) && (tab.shape === 'free' || canReorder)

  /** The card's menu (plan 89: a right click, a two-finger tap). */
  const openMenu = (id: number, element: Element) => {
    if (mode !== 'play' || !editor) return
    dragRef.current = null
    setDrag(null)
    setPop({ kind: 'card', cardId: id, anchor: anchorOf(element) })
  }

  const onPointerDown = (e: PointerEvent, id: number) => {
    if (mode === 'view' || e.button > 0) return
    e.stopPropagation()
    // a second finger on the card while the first is down: its menu
    const held = dragRef.current
    if (held && held.id === id && held.pointer !== e.pointerId && e.pointerType === 'touch') return openMenu(id, e.currentTarget as Element)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragRef.current = { id, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false }
    setDrag(dragRef.current)
  }

  const onPointerMove = (e: PointerEvent) => {
    const d = dragRef.current
    if (!d || d.pointer !== e.pointerId) return
    const dx = (e.clientX - d.startX) / scale
    const dy = (e.clientY - d.startY) / scale
    const moved = d.moved || Math.hypot(dx, dy) * scale > 5
    dragRef.current = { ...d, dx: canDrag ? dx : 0, dy: canDrag ? dy : 0, moved }
    setDrag(dragRef.current)
  }

  const onPointerUp = (e: PointerEvent) => {
    const d = dragRef.current
    if (d && d.pointer !== e.pointerId) return
    dragRef.current = null
    setDrag(null)
    if (!d || !editor || !commands) return
    if (!d.moved) {
      if (mode === 'build') onSelectActor(selectedActorId === d.id ? null : d.id)
      else if (saga) setSheetCardId(d.id) // plan 89: its sheet (the menu: a right click)
      else setPop({ kind: 'card', cardId: d.id, anchor: anchorOf(e.currentTarget as Element) })
      return
    }
    if (!canDrag) return
    const rect = rects.get(d.id)!
    if (tab.shape === 'free') {
      const x = Math.round(Math.max(0, rect.x + d.dx)), y = Math.round(Math.max(0, rect.y + d.dy))
      hold([[d.id, { x, y, at }]], () => commands.placeCard(tab.id, d.id, x, y))
    } else {
      const ids = cards.map((c) => c.id)
      const slots = ids.map((id) => rects.get(id)!)
      const from = ids.indexOf(d.id)
      const to = nearestSlot(slots, rect.x + d.dx + rect.w / 2, rect.y + d.dy + rect.h / 2)
      if (from !== to) {
        const next = moveItem(ids, from, to)
        holdOrder([[0, { ids: next, at }]], () => commands.setOrder(tab.id, next))
      }
    }
  }

  /** What a creature's slot answers to (a card, a standee, a standee's values): clicks, drags, its menu. */
  const slotEvents = (id: number) => ({
    onPointerDown: (e: PointerEvent) => onPointerDown(e, id),
    onPointerMove,
    onPointerUp,
    onPointerCancel: () => { dragRef.current = null; setDrag(null) },
    'data-interactive': mode !== 'view' ? true : undefined,
    onClick: mode === 'view' && saga ? () => setSheetCardId(id) : undefined,
    onContextMenu: mode === 'play' && editor ? (e: MouseEvent) => { e.preventDefault(); openMenu(id, e.currentTarget as Element) } : undefined,
  })

  const commitValue = (cardId: number, attr: CardAttribute, value: number) => {
    setPop(null)
    if (!editor) return
    // A counter's current value stays between its min and max (plan 40; the server keeps it there too)
    if (attr.type === 'counter' && attr.max !== undefined) value = Math.max(attr.min ?? 0, Math.min(attr.max, value))
    const old = attr.type === 'counter' ? attr.current : attr.value
    if (value === old) return
    // An instance keeps its own values; any other card changes the character everywhere
    void editor.run(() =>
      attr.type === 'counter'
        ? api.actorCounter(editor.sagaId, cardId, attr.key, { current: value })
        : api.actorValues(editor.sagaId, cardId, { [attr.key]: value }),
    )
  }

  const pickTab = (tabId: number) => {
    setViewedTab(set.id, tabId)
    if (mode === 'play' && commands && tabId !== content.active_tab) void commands.switchTab(tabId)
  }

  const sheetCard = sheetCardId !== null ? content.cards.find((c) => c.id === sheetCardId) : undefined
  const popCard = pop && 'cardId' in pop ? cards.find((c) => c.id === pop.cardId) : undefined
  const actionsCard = actionsCardId !== null ? content.cards.find((c) => c.id === actionsCardId) : undefined
  // Plan 76: a condition put on by hand comes from the creature whose turn it is (⋯ changes it)
  const turnCard = current !== null ? content.cards.find((c) => c.id === current) : undefined
  const popAttr = pop?.kind === 'value' && popCard ? findValue(popCard, pop.attrKey) : undefined

  return (
    <div className={`actors-scene mode-${mode}`}>
      {strip && (
        <Toolbar id="main">
          {/* Plan 96: ＋ Add creatures (into the take shown), the notes, the take; then the tabs */}
          {editor && (
            <button className="small scene-add" aria-label="Add creatures" title={`Add creatures${take ? ` to “${take.name}”` : ''}`}
              onClick={() => openAddCreatures(set.id)}>＋</button>
          )}
          {take && (
            <button className={`small scene-notes-toggle ${notesShown ? 'on' : ''}`} aria-pressed={notesShown}
              aria-label={notesShown ? 'Hide the notes' : 'Show the notes'} title={`${notesShown ? 'Hide' : 'Show'} the notes (only you see them)`}
              onClick={() => setNotesShown(set.id, !notesShown)}>
              <NotesIcon size={16} />
              {take.notes.length > 0 && <span className="scene-tab-count">{take.notes.length}</span>}
            </button>
          )}
          {editor && full.takes && <TakePicker setId={set.id} content={full} shown={takeId} play={mode === 'play'} editor={editor} />}
          <span className="set-bar-sep" />
          {content.tabs!.map((t) => (
            <button
              key={t.id}
              className={`scene-tab ${t.id === tab.id ? 'on' : ''} ${t.id === content.active_tab ? 'active' : ''}`}
              title={t.id === content.active_tab ? 'Players see this tab' : mode === 'play' ? 'Show this tab to the players' : 'Build this tab'}
              onClick={() => pickTab(t.id)}
            >
              {t.id === content.active_tab && <span className="scene-tab-dot" />}
              {t.name}
              <span className="scene-tab-count" title="Shown to players in this tab">{content.cards.filter((c) => c.tabs?.[String(t.id)]?.shown).length}</span>
            </button>
          ))}
          {mode === 'build' && tab.id !== content.active_tab && (
            <span className="muted small scene-tab-note">Building “{tab.name}”: players still see “{content.tabs!.find((t) => t.id === content.active_tab)?.name}”</span>
          )}
          {mode === 'build' && take && takeId !== full.take && (
            <span className="muted small scene-tab-note">Preparing “{take.name}”: players see “{full.takes?.find((t) => t.id === full.take)?.name}”</span>
          )}
        </Toolbar>
      )}

      {strip && take && notesShown && commands && (
        <Toolbar id="notes">
          <Notes key={take.id} take={take} commands={commands} />
        </Toolbar>
      )}

      {turns && commands && (
        <Toolbar id="turns">
          <TurnControls tab={tab} commands={commands} onOrder={(anchor) => setPop({ kind: 'order', anchor })}
            onReview={(anchor) => setPop({ kind: 'review', anchor })} />
        </Toolbar>
      )}

      <div className="scene-body" style={{ height, '--card-drop': cardShadowCss(full.card_shadow) } as CSSProperties}>
        {cards.length === 0 && (
          <div className="panel-empty">{content.pending ? "Loading…" : mode === 'build' ? `No creatures in ${(full.takes?.length ?? 0) > 1 && take ? `“${take.name}”` : 'this scene'} yet: “＋” adds them.` : ''}</div>
        )}
        <AnimatePresence>
          {cards.map((card) => {
            const rect = rects.get(card.id)!
            const cardScale = rect.scale ?? 1
            const dragging = drag?.id === card.id && drag.moved
            if (standees) {
              // Looking to the middle of the scene (one in the middle: as it was drawn)
              const centre = rect.x + rect.w / 2
              const wanted = !tab.standee_center || Math.abs(centre - set.width / 2) < 2 ? null : centre < set.width / 2 ? 'right' : 'left'
              const full = Math.round(rect.w / (card.standee?.ratio || STANDEE_DEFAULT_RATIO))
              return (
                // Its own element, never a card's turned into a standee: what a card's layout left on it (its scale
                // in a turn bar) would stay
                <motion.div
                  key={`standee-${card.id}`}
                  className={`standee-slot ${dragging ? 'dragging' : ''} ${mode !== 'view' ? 'interactive' : ''} ${card.hidden ? 'ghost' : ''} ${mode === 'build' && selectedActorId === card.id ? 'selected' : ''}`}
                  style={{ width: rect.w, height: rect.h, zIndex: dragging ? 50 : card.id === spotId ? 4 : tab.highlight_actor_id === card.id ? 3 : 2 }}
                  initial={{ opacity: 0, x: rect.x, y: rect.y + 24 }}
                  animate={{ opacity: tab.spotlight && tab.highlight_actor_id !== card.id ? 0.4 : 1, x: rect.x + (dragging ? drag!.dx : 0), y: rect.y + (dragging ? drag!.dy : 0) }}
                  exit={{ opacity: 0 }}
                  transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 28 }}
                  {...slotEvents(card.id)}
                  {...hoverEvents(card.id)}
                  data-card-id={card.id}
                  data-card-resource={card.resource_id}
                  data-card-at={`${rect.x},${rect.y},${rect.w},${rect.h}`}
                >
                  <StandeeFigure card={card} width={rect.w} height={rect.h} cut={Math.max(0, full - rect.h)} flip={standeeFlip(card, wanted)}
                    highlighted={tab.highlight_actor_id === card.id && card.id !== spotId} sceneHeight={height} />
                  {attention && attention.actorId === card.id && (
                    <motion.div key={attention.nonce} className="attention-ring" initial={{ opacity: 0.9, scale: 0.9 }} animate={{ opacity: 0, scale: 1.25 }} transition={{ duration: 1.4, repeat: 2 }} />
                  )}
                </motion.div>
              )
            }
            const waits = !dragging && tab.shape === 'free' && held.get(card.id)?.at === at
            // Plan 114: the card drifts around its place (never the turn bar's, nor while it's being built)
            const float = tab.shape !== 'bar' && mode !== 'build' && card.id !== spotId ? floatOf(card.id, tab.float_distance ?? 0, tab.float_speed ?? 0) : null
            const isCurrent = current === card.id
            const drawn = isCurrent && tab.shape === 'bar'
            // The card in evidence (the turn bar's current creature) in its tab's evidence style
            const shown = drawn ? inStyle(card, tab.evidence_card_style) : card
            return (
              <motion.div
                key={card.id}
                className={`card-slot ${dragging ? 'dragging' : ''} ${mode !== 'view' ? 'interactive' : ''} ${pop && 'cardId' in pop && pop.cardId === card.id ? 'open' : ''}`}
                style={{ width: CARD_W, height: rect.h / cardScale, transformOrigin: '0 0', zIndex: dragging ? 50 : card.id === spotId ? 40 : drawn ? 20 : tab.highlight_actor_id === card.id || isCurrent ? 5 : 1 }}
                initial={{ opacity: 0, scale: cardScale * 0.85, x: rect.x, y: rect.y }}
                animate={{ opacity: 1, scale: cardScale, x: rect.x + (dragging ? drag!.dx : 0), y: rect.y + (dragging ? drag!.dy : 0) }}
                exit={{ opacity: 0, scale: cardScale * 0.8 }}
                transition={dragging || waits ? { duration: 0 } : { type: 'spring', stiffness: drawn ? 170 : 260, damping: drawn ? 22 : 28 }}
                {...slotEvents(card.id)}
                data-card-id={card.id}
                data-card-resource={card.resource_id}
                data-card-at={`${rect.x},${rect.y},${rect.w},${rect.h}`}
              >
                {/* The turn bar "draws" the current card: a flip and a lift every time the turn lands on it */}
                <motion.div
                  key={drawn ? `drawn-${tab.turn.round}` : 'still'}
                  className="draw-wrap"
                  initial={drawn ? { rotateY: 75, rotate: -6, y: -24, opacity: 0.4 } : false}
                  animate={{ rotateY: 0, rotate: 0, y: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 18 }}
                >
                  <div className={`card-float x ${float ? 'on' : ''}`} style={float ? { '--float-d': `${float.dx}px`, '--float-t': `${float.tx}s`, '--float-start': `${float.startX}s` } as CSSProperties : undefined}>
                  <div className={`card-float y ${float ? 'on' : ''}`} style={float ? { '--float-d': `${float.dy}px`, '--float-t': `${float.ty}s`, '--float-start': `${float.startY}s` } as CSSProperties : undefined}>
                  <CreatureCard
                    card={shown}
                    highlighted={tab.highlight_actor_id === card.id && card.id !== spotId}
                    current={isCurrent}
                    dimmed={tab.spotlight && tab.highlight_actor_id !== card.id}
                    selected={mode === 'build' && selectedActorId === card.id}
                    pulse={attention && attention.actorId === card.id ? attention.nonce : null}
                    admin={admin}
                    onAttrClick={
                      mode === 'play' && editor
                        ? (attr, element) => setPop({ kind: 'value', cardId: card.id, attrKey: attr.key, anchor: anchorOf(element) })
                        : undefined
                    }
                  />
                  </div>
                  </div>
                </motion.div>
              </motion.div>
            )
          })}
        </AnimatePresence>

        {/* Plan 116: the status bar over the standees' feet, and each one's values on it, under it */}
        {standees && (tab.standee_bar ?? 150) > 0 && <div className="standee-bar" style={{ height: tab.standee_bar ?? 150 }} aria-hidden />}
        {standees && (tab.standee_bar ?? 150) > 0 && cards.map((card) => {
          const rect = rects.get(card.id)!
          const dragging = drag?.id === card.id && drag.moved
          const slot = rect.slot ?? rect.w
          return (
            <motion.div
              key={card.id}
              className={`standee-info ${mode !== 'view' ? 'interactive' : ''} ${pop && 'cardId' in pop && pop.cardId === card.id ? 'open' : ''}`}
              style={{ width: slot, height: tab.standee_bar ?? 150, zIndex: dragging ? 51 : card.id === spotId ? 32 : 31 }}
              initial={false}
              animate={{ opacity: tab.spotlight && tab.highlight_actor_id !== card.id ? 0.4 : 1, x: rect.x + rect.w / 2 - slot / 2 + (dragging ? drag!.dx : 0) }}
              transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 28 }}
              {...slotEvents(card.id)}
              {...hoverEvents(card.id)}
            >
              <StandeeInfo card={card} admin={admin} current={current === card.id}
                onAttrClick={mode === 'play' && editor ? (attr, element) => setPop({ kind: 'value', cardId: card.id, attrKey: attr.key, anchor: anchorOf(element) }) : undefined} />
            </motion.div>
          )
        })}
        {/* Its hover values: a panel from the top of the status bar up, over the standee the pointer is on */}
        {standees && !drag?.moved && cards.filter((card) => card.id === hoverId && standeeHoverAttributes(card).length > 0).map((card) => {
          const rect = rects.get(card.id)!
          return (
            <div key={card.id} className="standee-hover" style={{ left: rect.x + rect.w / 2, bottom: tab.standee_bar ?? 150 }}>
              <MarkSlots values={standeeHoverAttributes(card)}>{standeeHoverAttributes(card).map((attr) => <AttributeRow key={attr.key} attr={attr} admin={admin} />)}</MarkSlots>
            </div>
          )
        })}
      </div>

      {pop && editor && commands && (
        <Popover anchor={pop.anchor} onClose={() => setPop(null)}
          className={pop.kind === 'value' ? 'value-pop' : pop.kind === 'order' ? 'order-pop' : pop.kind === 'conditions' ? 'cond-pop' : pop.kind === 'review' ? 'review-pop' : ''}>
          {pop.kind === 'order' ? (
            <OrderTray content={content} tab={tab} cards={cards} editor={editor} commands={commands} />
          ) : pop.kind === 'review' ? (
            <Review tab={tab} editor={editor} setId={set.id} takeId={takeId} onDone={() => setPop(null)} />
          ) : pop.kind === 'conditions' && popCard ? (
            <ConditionsGrid targets={[creatureOf(popCard)]} name={popCard.real_name ?? popCard.name ?? '?'} onDone={() => setPop(null)}
              source={turnCard ? creatureOf(turnCard) : null} />
          ) : pop.kind === 'card' && popCard ? (
            <CardMenu card={popCard} set={set} tab={tab} content={content} editor={editor} commands={commands} close={() => setPop(null)}
              onOpenSheet={saga ? () => setSheetCardId(popCard.id) : undefined}
              onConditions={saga ? () => setPop({ kind: 'conditions', cardId: popCard.id, anchor: pop.anchor }) : undefined}
              onActions={saga ? () => { setActionsCardId(popCard.id); setPop(null) } : undefined} />
          ) : popCard && popAttr ? (
            <ValueEditor attr={popAttr} onCommit={(value) => commitValue(popCard.id, popAttr, value)} />
          ) : null}
        </Popover>
      )}

      {/* Modals render in a portal, but React still bubbles their pointer events up to the Stage canvas (which would
          pan): stop them here */}
      <div className="portal-guard" onPointerDown={(e) => e.stopPropagation()}>
      {editor && (
        <Modal open={adding} wide title={`Add creatures to ${set.name}`} onClose={() => openAddCreatures(set.id, false)}>
          {adding && <AddCreatures setId={set.id} content={content} tab={tab} takeId={takeId} editor={editor} onClose={() => openAddCreatures(set.id, false)} />}
        </Modal>
      )}

      {saga && (
        <Modal open={Boolean(actionsCard)} title={`${actionsCard?.real_name ?? actionsCard?.name ?? ''}: actions`} onClose={() => setActionsCardId(null)}>
          {actionsCard && <CardActions sagaId={saga.sagaId} card={actionsCard} />}
        </Modal>
      )}

      {saga && (
        <CharacterSheetModal
          sagaId={saga.sagaId}
          resourceId={sheetCard?.resource_id ?? null}
          setId={set.id}
          actorId={sheetCard?.id ?? null}
          refreshKey={sheetCard ? JSON.stringify(sheetCard.attributes) : ''}
          editable={!paused}
          onClose={() => setSheetCardId(null)}
        />
      )}
      </div>
    </div>
  )
}
