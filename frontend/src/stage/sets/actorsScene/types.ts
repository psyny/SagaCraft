import type { Border, CardMode, CreatureRef, DisplayValue, Moment, Sheet, SheetMode, StandeeMode } from '../../../api/types'

/** One value on a card, as the server rendered it for the viewer. */
export type CardAttribute = DisplayValue

/** A card style: a card mode, a sheet mode (the sheet drawn in the card), or the Standee layout's standee. */
export type CardStyle = CardMode | SheetMode | StandeeMode

/** What changes with a card's style. */
export interface CardLook { style: CardStyle; picture: Card['picture']; attributes: CardAttribute[]; sheet?: Sheet; standee?: Card['standee'] }

export interface Card {
  /** The actor id: one card in the scene (the same in every tab). */
  id: number
  resource_id: number
  /** An instance's number ("Goblin 2"); null for the character itself. */
  instance?: number | null
  /** The active tab's free position (players); the DM reads `tabs`. */
  position: { x?: number; y?: number }
  /** The name in this viewer's view (null: hidden name). */
  name: string | null
  type: string
  /** Boundary layout: player characters on the left. */
  side?: 'player' | 'other'
  /** The scene's default card style. */
  style: CardStyle
  /** A sheet style: the sheet drawn in the card. */
  sheet?: Sheet
  /**
   * The card in the other styles it's drawn in (card styles are the tab's; the card comes in the active tab's): the
   * DM's other tabs' styles, and a turn bar's evidence style for its current creature.
   */
  looks?: Partial<Record<CardStyle, CardLook>>
  picture: { url: string; face: { x: number; y: number; size: number } | null; fill?: string | null } | null
  /** Plan 116, the standee style: its cutout's proportions (width / height; null: not known yet) and the app's silhouette it stands as, if any, the character's
   *  height (cm) and the side the picture looks to. */
  standee?: { ratio: number | null; height: number; facing: 'left' | 'right'; silhouette?: 'man' | 'woman' | null }
  /** Its frame's colour (its player's; several: white; none: black). */
  frame?: string
  /** Plan 59: its border in this card style (style, colour, width). */
  border?: Border
  attributes: CardAttribute[]
  defeated: boolean
  /** Plan 76: the creature its conditions are on (an instance: its card; else its character). */
  creature?: CreatureRef
  /** Its group's color (current-turn highlight, "group" colored values); null: the theme's. */
  color?: string | null
  // admin only
  /** The group its color comes from: the one it was added with, else the character's first. */
  group?: { id: number; name: string } | null
  /** Which cards stand together (every viewer gets it): its group's id, null with none. */
  cluster?: number | null
  /** Hidden from players in the active tab (the DM reads `tabs` for other tabs). */
  hidden?: boolean
  /** Per tab: shown or hidden there, its free position there (every tab has every card). */
  tabs?: Record<string, { shown: boolean; position: { x?: number; y?: number } }>
  real_name?: string
  player_name?: string | null
  /** The display template this card follows. */
  template?: { id: number | null; name: string }
  instanceable?: boolean
  /** Its character is inactive (resting, retired): players don't get it; the DM sees it only in Build. */
  inactive?: boolean
  /** Values the order can follow (e.g. initiative), for the order tray. */
  sort_values?: Record<string, number>
}

export type Shape = 'grid' | 'row' | 'circle' | 'bar' | 'boundary' | 'free' | 'scatter' | 'standee'
export type Flow = 'static' | 'rotate'
export type TurnAction = 'start' | 'next' | 'previous' | 'end'

export interface Turn {
  actor_id: number | null
  round: number
}

/** A tab as the server rendered it for the viewer (players: only the active one). */
export interface SceneTab {
  id: number
  name: string
  shape: Shape
  flow: Flow
  /** Boundary: each card's random shift, up to this many px on x and on y (0: tidy). */
  scatter: number
  /** Boundary: % of the width, in the middle, with no cards. */
  neutral: number
  /** Plan 114: the Scatter layout's seed; the float (cards drift around their place): px and % (either 0: none). */
  seed?: number
  /** What the order "by group, then random" is drawn from (0-100). */
  order_seed?: number
  float_distance?: number
  float_speed?: number
  /** Space between cards (grid, row, turn bar: horizontal). */
  spacing: number
  /** Vertical space between cards (grid; turn bar: between the bar and the drawn card). */
  spacing_y: number
  /** Top margin: the scene's top to the first cards. */
  margin_top: number
  /** Sides margin: the edges to the cards (layouts that start from an edge). */
  margin_sides: number
  /** The cards' size, % of a card. */
  card_size: number
  /** Turn bar: the current card's size, % of a card (at most what fits). */
  current_size: number
  /** Plan 116, the Standee layout: the room for the tallest standee (% of the scene's height), the height (cm) that
   *  fills it (a taller character takes its place), the status bar's height (px), how many cm of each
   *  picture's bottom stay out, the least distance between neighbours in a crowded scene (% of a standee's width; under 0: an overlap), and whether the standees look to the middle of the scene. */
  standee_height?: number
  standee_max?: number
  standee_bar?: number
  standee_negative?: number
  standee_gap?: number
  /** Standee layout, ordered by group: the room added between two groups, % of a standee's width. */
  standee_group_gap?: number
  standee_center?: boolean
  /** How its cards are drawn (cards and sheets; the Standee layout: standees). */
  card_style: CardStyle
  /** The card in evidence (the turn bar's current creature). */
  evidence_card_style: CardStyle
  /** 'custom', '@group' (by character group's name, then the character's), '@group_random' (by group, then drawn from `order_seed`) or a sortable value's key. */
  order_by: string
  /** What the take shown has its own of for this tab: 'layout' (its type and all its settings), 'order_by'; the rest is the tab's. */
  own?: string[]
  turn: Turn
  highlight_actor_id: number | null
  spotlight: boolean
  /** The scene's cards in this tab's order (already rotated when the flow rotates). Players: only shown ones. */
  card_ids: number[]
  // admin only
  order?: number[]
  /** The tab's cards in order, not rotated: who goes first. */
  sequence?: number[]
  turn_controls?: boolean
  /** Plan 76: conditions' moments waiting for the DM's review (oldest first); a turn held on a defeated creature
   *  (its conditions fire on it: on Confirm it plays on or passes). */
  moments?: Moment[]
  holding?: number | null
}

export interface ActorsSceneContent {
  active_tab: number
  /** The active tab. */
  tab: SceneTab
  /** Players: the live take's active tab's shown cards. DM: every card of the take. */
  cards: Card[]
  /** The cards' drop shadow (the scene's): its size in px and its opacity in %. */
  card_shadow?: { size: number; opacity: number }
  // admin only
  tabs?: SceneTab[]
  /** Values the order can follow: [key, name]. */
  /** Every number, counter and calculated variable characters have (plan 38): [key, name, type]. */
  sort_keys?: [string, string, string?][]
  /** The value turns usually follow (the Saga template's, e.g. initiative). */
  turn_order?: string | null
  config?: SceneConfig
  /** Plan 96: the live take (the top level is its content). */
  take?: number
  /** Plan 96: every take, with its notes; plan 115: the one this screen prepares with its content in `scene`. */
  takes?: SceneTake[]
  /** Set by sceneOf: the take shown isn't here yet (the Stage is being read again): no cards meanwhile. */
  pending?: boolean
}

/** A DM's note in a take (plan 96): players never get them. */
export interface SceneNote {
  id: number
  title: string
  text: string
}

/** A take of the scene (plan 96): its own creatures, reveals, order, turns and notes; the tabs are the scene's. */
export interface SceneTake {
  id: number
  name: string
  notes: SceneNote[]
  /** How many creatures it has. */
  count?: number
  /** The take this screen prepares, when it isn't live: its content (the live one's is the scene's top level). */
  scene?: Pick<ActorsSceneContent, 'active_tab' | 'tab' | 'tabs' | 'cards'>
}

/**
 * A take's content in the scene's shape (plan 96), so the view, side panel, menus and trays work on "the content".
 * `takeId` null, unknown or the live one (and players): the content as it came.
 */
export function sceneOf(content: ActorsSceneContent, takeId: number | null): ActorsSceneContent {
  const take = takeId !== null && takeId !== content.take ? content.takes?.find((t) => t.id === takeId) : undefined
  if (!take) return content
  if (take.scene) return { ...content, ...take.scene }
  // Not here yet (plan 115): never the live take's cards under another take's name
  const none = (tab: SceneTab): SceneTab => ({ ...tab, card_ids: [], highlight_actor_id: null, turn: { ...tab.turn, actor_id: null } })
  return { ...content, cards: [], tab: none(content.tab), tabs: content.tabs?.map(none), pending: true }
}

/** The take shown: in Build the one being prepared (if it still exists), else the live one. */
export function shownTake(content: ActorsSceneContent, prepared: number | null, build: boolean): number | null {
  if (build && prepared !== null && content.takes?.some((t) => t.id === prepared)) return prepared
  return content.take ?? null
}

export interface SceneConfig {
  /** Template per category id, when not the category's default. */
  templates: Record<string, number>
  card_shadow?: number
  card_shadow_opacity?: number
  active_tab: number
  /** Plan 96: the id the next new take gets. */
  next_take?: number
}

/** A card as it is in one tab. */
export interface TabCard extends Card {
  hidden?: boolean
}

/** The cards' drop shadow as CSS (none at size or opacity 0); 20 px at 50 % when the scene doesn't say. */
export function cardShadowCss(shadow?: { size: number; opacity: number }): string {
  const { size, opacity } = shadow ?? { size: 20, opacity: 50 }
  if (!(size > 0) || !(opacity > 0)) return '0 0 0 transparent'
  return `0 ${Math.round(size * 0.4)}px ${size}px rgba(0, 0, 0, ${Math.min(100, opacity) / 100})`
}

export const FLOW_SHAPES: Shape[] = ['grid', 'row', 'circle']

/**
 * One tab of the scene, ready to draw: the tab and its cards in order, with that tab's shown/hidden state and
 * free positions. `tabId` null: the active tab (players always get the active one).
 */
export function tabView(content: ActorsSceneContent, tabId: number | null): { tab: SceneTab; cards: TabCard[] } {
  const tab = (tabId !== null && content.tabs?.find((t) => t.id === tabId)) || content.tab
  const byId = new Map(content.cards.map((c) => [c.id, c]))
  const cards = tab.card_ids.flatMap((id) => {
    const card = byId.get(id)
    if (!card) return []
    const inTab = card.tabs?.[String(tab.id)]
    const drawn = inStyle(card, tab.card_style)
    return [inTab ? { ...drawn, hidden: !inTab.shown, position: inTab.position || {} } : drawn]
  })
  return { tab, cards }
}

/**
 * A card's value by key, wherever it's drawn: its card values, its sheet (the sheet style),
 * then its other looks (the card in evidence, other tabs). Clicking a value finds it here to change it.
 */
export function findValue(card: Card, key: string): CardAttribute | undefined {
  const looks = [card, ...Object.values(card.looks ?? {})] as Pick<Card, 'attributes' | 'sheet'>[]
  for (const look of looks) {
    const found = look.attributes.find((a) => a.key === key)
      ?? look.sheet?.informative.find((a) => a.key === key)
    if (found) return found
  }
  return undefined
}

/** Plan 76: the creature a card's conditions are on. */
export function creatureOf(card: Card): CreatureRef {
  return card.creature ?? (card.instance ? ['instance', card.id] : ['character', card.resource_id])
}

/** A card in a style: its own when it's drawn that way, else that look, if it came (else as it is). */
export function inStyle<T extends Card>(card: T, style: CardStyle | undefined): T {
  if (!style || card.style === style) return card
  const look = card.looks?.[style]
  return look ? { ...card, ...look } : card
}
