export type Role = 'admin' | 'player' | 'viewer'

export interface SagaRef {
  id: number
  name: string
  role: Role
  member_id: number
  /** My name in that Saga (plan 42: names are each Saga's). */
  display_name: string
  /** A Stage is live there: entering it lands on the Stage, else on the Saga tab (plan 44). */
  live: boolean
  /** The Saga's cover (Saga → Settings): behind its card on the home page. */
  cover?: SagaCover | null
  /** Who is in it (the home page's card): its DMs' names, how many players and viewers. */
  dms?: string[]
  players?: number
  viewers?: number
}

/** A Saga's cover: one of its uploads, and the colour behind it while it loads. */
export interface SagaCover {
  file_id: number
  url: string
  fill?: string | null
}

export interface Me {
  id: number
  /** Lowercase: logins aren't case sensitive. An account has no name of its own (each Saga's: SagaRef). */
  login: string
  system_admin: { is_root: boolean; permissions: string[] } | null
  sagas: SagaRef[]
}

/** A Saga in System → Sagas (plan 43). */
export interface SystemSagaRow {
  id: number
  name: string
  ruleset_key: string
  /** Turned off: its members can't open it. */
  is_archived: boolean
  admins: string[]
  member_count: number
  /** The last time one of its members opened it. */
  last_login: string | null
  created_at: string | null
}

/** One Saga's page in System administration: its numbers, files and members (never its content). */
export interface SystemSagaDetail extends SystemSagaRow {
  template: string
  counts: {
    player_characters: number; npcs: number; items: number; documents: number; events: number; locations: number
    maps: number; relationships: number; stages: number; dms: number; players: number; viewers: number
  }
  files: { category: string; label: string; count: number; size: number }[]
  files_size: number
  members: { id: number; user_id: number; login: string; display_name: string; role: Role; last_login: string | null; account_active: boolean }[]
}

/** An account, as System → Users shows it (plan 42). */
export interface Account {
  id: number
  login: string
  is_active: boolean
  last_login: string | null
  /** Its system admin permissions (root: all), or null. */
  system_admin: { is_root: boolean; permissions: string[] } | null
  created_at: string | null
  sagas: { id: number; name: string; role: Role; display_name: string; is_archived: boolean }[]
}

export interface Member {
  id: number
  user_id: number
  /** Their name in this Saga. */
  display_name: string
  role: Role
  login?: string
  /** Their colour (token borders, pings, dice): their own, else one from the palette. */
  color: string
}

export interface Group {
  id: number
  key: 'admins' | 'players' | 'viewers' | null
  name: string
  is_default: boolean
  member_ids: number[]
}

/** The Saga's settings (plan 37). action_dice: an action's dice are thrown on the live Stage's dice roller. */
export interface SagaSettings {
  action_dice: boolean
  /** Plan 76: conditions' effects wait for the DM's review (off: applied at once; asks still wait). */
  conditions_review?: boolean
  /** Plan 76: confirmed effects throw their dice on the live dice roller. */
  conditions_dice?: boolean
}

/** Plan 108: how a Saga's members pick their colour. swatches: players pick one of `swatches` (one each unless
 *  `repeat`), DMs one of `dm` (white, black); custom: any colour. */
export interface PlayerColorRules {
  mode: 'swatches' | 'custom'
  swatches: string[]
  repeat: boolean
  dm: string[]
}

export interface SagaOverview {
  id: number
  name: string
  ruleset_key: string
  /** Changes with every edit of the Saga's template. */
  template_version?: number
  live_stage_id: number | null
  cover?: SagaCover | null
  /** Admins only: the live link's secret (null: off). See pages/LiveScreen.tsx. */
  live_token?: string | null
  /** Admins only: the Saga's settings (Saga → Settings). */
  settings?: SagaSettings
  player_colors?: PlayerColorRules
  me: { member_id: number; role: Role; group_ids: number[]; color: string | null; die_style: string
    /** Dice on this member's screen: no animations; plain dice instead of styles (Saga → User). */
    dice_still: boolean; dice_simple: boolean
    /** Plan 65: the tactical map on their screen: anti-aliasing, contact shadows. */
    tactical_aa?: boolean; tactical_shadows?: boolean }
  members: Member[]
  groups: Group[]
  /** The in-world calendar every date is read with, and today in the story. */
  calendar: Calendar
  story_date: number
}

/** An in-world calendar: months with their days (the real one adds leap years). See saga/lore/dates.ts. */
export interface Calendar {
  preset: string | null
  name: string
  real: boolean
  year_label: string
  months: { name: string; days: number }[]
}

export interface CalendarView {
  calendar: Calendar
  story_date: number
  presets: { key: string; name: string; real: boolean }[]
}

export interface Visibility {
  groups: number[]
  members: number[]
  /** Resources and folders: their owners see it (or edit: a character's who can edit). */
  owner?: boolean
}

/** A ruleset's default for players: a style, or hidden. */
export type DisplayMode = 'bar' | 'number' | 'discrete' | 'hidden'
/** Value style: how a value is drawn. Counters: bar, number, discrete; numbers: number; the rest: text. */
/** A value's style; @conditions': icons, names or a list (plan 76); a character's archetypes: text or (sheets) a list of
 * entries; the sheet's special elements: a page break, a title. */
/** Plan 118: how a block draws the values between its start and its end. */
export type BlockKind = 'stat' | 'table' | 'box'
export type DisplayStyle = 'bar' | 'number' | 'discrete' | 'text' | 'icons' | 'names' | 'list' | 'break' | 'title' | 'block' | 'end'

export type CardMode = 'face' | 'full' | 'none'
/** The sheet (drawn for the screen, or for paper). */
export type SheetMode = 'informative'
export type TokenMode = 'token'
/** Plan 116: a character's standee (its cutout standing on an Actors Scene). */
export type StandeeMode = 'standee'
export type DisplayModeKey = CardMode | StandeeMode | SheetMode | TokenMode
export type ViewKey = 'player' | 'dm'

/** Where an element shows. Cards: top (1), bottom, hover trays. The sheet: its header (always shown), its page body. */
export type CardRegion = 'top' | 'bottom' | 'hover_left' | 'hover_right' | 'hover_bottom'
export type InformativeRegion = 'header' | 'body'
/** A token on maps: values on it, and in trays around it while the pointer is on it. */
export type TokenRegion = 'token' | 'hover_over' | 'hover_left' | 'hover_right' | 'hover_top' | 'hover_bottom'
export type Region = CardRegion | InformativeRegion | TokenRegion

/** round: a pill; rounded: rounded corners; flat: square corners (plan 57: the first two were "rounded" and "flat"). */
export type BarShape = 'round' | 'rounded' | 'flat'
export type DiscreteIcon = 'balls' | 'hearts' | 'diamonds' | 'squares' | 'stars' | 'bars'
/** What a bar, or a counter's number, writes: nothing, "23 / 31", "74%". */
export type ValueShown = 'none' | 'current_max' | 'percent'
/** Where discrete icons go (plan 57): even shares, or each point moved a little per character (soft: not the half). */
export type IconLogic = 'precise' | 'full_variant' | 'soft_variant'
/** theme: the app's colors; group: the card's group; template: the template's. */
export type ElementColor = 'theme' | 'group' | 'template' | 'player'
/** Numbers on bars and in number style. contrast: black or white against the color behind. */
export type NumberColor = 'contrast' | 'theme' | 'black' | 'white'

export type MarkStyle = 'flat' | 'gradient'
export type MarkSide = 'left' | 'right'
/** A value's icon as drawn (plan 149): its colour worked out (null: the theme's). */
export interface ValueMark { shape: string; color: string | null; style: MarkStyle; side: MarkSide }

/** One element of a region: a value (attribute key) or a system element (@name, @category, @group). */
export interface TemplateElement {
  key: string
  style: DisplayStyle
  bar: BarShape
  gradient: boolean
  value_shown: ValueShown
  icon: DiscreteIcon
  /** Discrete: how many icons (1-10), the px between them (0-50), where they go, hidden while full. */
  icons: number
  icon_gap: number
  logic: IconLogic
  hide_full: boolean
  color: ElementColor
  number_color: NumberColor
  show_label: boolean
  /** Its icon (plan 149), beside a bar, a number or discrete icons: a shape of the library, its colour (one of the
   *  element colours, or its own "#rrggbb"), style and side. */
  mark?: string
  mark_color?: string
  mark_style?: MarkStyle
  mark_side?: MarkSide
  /** A title's text (the sheet's special element). */
  text?: string
  /** A block start's kind (plan 118). */
  block?: BlockKind
  /** The value's own name on the sheet, in place of the variable's. */
  label?: string
}

export type ViewRegions = Partial<Record<Region, TemplateElement[]>>

/** A template (version 3): its color and, per display mode and view, each region's list. */
export interface TemplateConfig {
  version: 2 | 3
  color: string
  /** The token's border (characters): gradient (default), simple, chip (plan 59: `visual.token.style` instead). */
  token_style?: TokenStyle
  modes: Partial<Record<DisplayModeKey, Partial<Record<ViewKey, ViewRegions>>>>
  /** Plan 59: each mode's border (the same in both views); the sheet's: its look too. */
  visual?: Partial<Record<DisplayModeKey, Partial<VisualSettings & SheetLookSettings>>>
}

/** The sheet's look (the template's): how its header, pages, titles, lists and values are drawn, and its paper. */
export interface SheetLookSettings {
  /** The page body's columns. */
  columns: 1 | 2 | 3
  density: 'compact' | 'normal' | 'roomy'
  /** A value under its name, beside it, or in a box. */
  values: 'stacked' | 'inline' | 'boxes'
  /** How tall a page is on screen. */
  page_size: 's' | 'm' | 'l'
  header_picture: 'face' | 'tall' | 'none'
  header_columns: 1 | 2 | 3 | 4 | 5 | 6
  title_size: 's' | 'm' | 'l'
  title_line: boolean
  title_color: ElementColor
  list_layout: 'cards' | 'rows' | 'table'
  /** What a list's entries show on screen (the rest opens on a click), and on paper. */
  list_detail: 'full' | 'summary' | 'names'
  print_detail: 'full' | 'summary' | 'names'
  paper: 'a4' | 'letter'
  margin: 'narrow' | 'normal' | 'wide'
  /** Printed dark on white. */
  ink_saver: boolean
}
/** A sheet's look as the server sends it: every setting, the titles' colour worked out (null: the theme's). */
export type SheetLook = Omit<SheetLookSettings, 'title_color'> & { title_color: string | null }
/** One entry of a list on a sheet (an archetype, or a feature its level reaches): what it is and what it does. */
export interface SheetEntry {
  id: string; name: string; group: string; note: string; activation: string; text: string
  /** Plan 122: it is used from the sheet (a spell is cast): the archetype, its category and own level. */
  use?: { key: string; category: string; level: number }
  /** Plan 128: what its category shows of it (a spell's casting time, range...). */
  facts?: { name: string; value: string }[]
}

/** Plan 122: how a member may use one of a character's archetypes: freely, and through which actions (the level each
 * uses it at, whether it can run now). */
export interface AbilityWays { name: string; level: number; free: boolean; actions: { key: string; name: string; level: number; can: boolean }[] }

/** Plan 122: one of the account's spellbooks (the Spellbook tool); `data` is the spellbook page's own. */
export interface Spellbook { id: number; name: string; character: string; updated_at: string; data?: Record<string, string> }
export interface Spellbooks { spellbooks: Spellbook[]; page: string; declaration: string }

/** Plan 59: a border's style; framed ones are drawn as a layer (components/borders/Border.tsx). */
export type BorderStyle = 'flat' | 'gradient' | 'chip' | 'neon' | 'electric' | 'hud' | 'lightframe' | 'mayan' | 'noble' | 'roses' | 'vines'
export type BorderWidth = 's' | 'm' | 'l' | 'xl'
/** A mode's border settings: its style, its colour (the owner's, the group's or `custom`) and width. */
export interface VisualSettings { style: BorderStyle; color: 'owner' | 'group' | 'custom'; custom: string; width: BorderWidth }
/** A border as drawn (the server resolves the colour). */
export interface Border { style: BorderStyle; color: string; width: BorderWidth }

export interface DisplayTemplate {
  id: number
  kind: string
  name: string
  config: TemplateConfig
  /** Categories (ids) this template is the default for. */
  default_for: string[]
  created_at: string | null
}

export interface DisplayTemplates {
  templates: DisplayTemplate[]
  /** The default per kind and type: {character: {pc: 3, npc: 4}, item: {weapon: 9}} (plan 40: types took over
   * the character categories). */
  defaults: Record<string, Record<string, number>>
  limits: { max_header: number; region_limits: Record<string, number> }
}

/** One element as rendered for the viewer by the server (cards, sheets), with its view style. */
export interface DisplayValue {
  key: string
  label: string
  /** The attribute's type, or 'system' (name, category, group). */
  type: string
  region: Region
  style: DisplayStyle
  bar?: BarShape
  gradient?: boolean
  value_shown?: ValueShown
  icon?: DiscreteIcon
  icon_gap?: number
  /** The color to use (group's or template's); null: the theme's. */
  color?: string | null
  number_color?: NumberColor
  show_label?: boolean
  /** Its icon (plan 149). */
  mark?: ValueMark
  /** DM only: how players see it ('hidden' region: they don't). */
  player_style?: DisplayStyle | null
  player_region?: Region | 'hidden'
  current?: number
  max?: number
  /** A counter's min (plan 40; absent: 0). */
  min?: number
  /** Bars and counters' numbers: 0-100 from min to max (players get only this when the numbers aren't shown). */
  percent?: number
  level?: number
  levels?: number
  /** Numbers, text, yes/no; references come as a list of names; system elements: their text (a title's too); a list of
   * archetypes: {entries: SheetEntry[]}. */
  /** A block start's kind. */
  block?: BlockKind
  value?: unknown
  /** Client side (plan 58): whether this viewer may click it to change it (absent: counters and numbers, where the
   *  caller lets values be clicked). */
  changeable?: boolean
  /** Client side (plan 112): clicked, it's rolled (one of its variable's named rolls, on the Stage's Dice roller). */
  rollable?: boolean
  /** Plan 76: its conditions change it: up or down, and the breakdown ("30 · Exhausted ×½ → 15"). */
  mod?: { dir: 'up' | 'down' | 'same'; text: string }
}

// -- conditions (plan 76) ---------------------------------------------------------------------------------------

/** A creature conditions go on: a character, or an instance (its card). */
export type CreatureRef = ['character' | 'instance', number]
export type ConditionUnique = 'none' | 'character' | 'source' | 'global'
export type ConditionDefeated = 'paused' | 'fires' | 'keeps_turn'
export type ModifierOp = 'add' | 'multiply' | 'at_least' | 'at_most' | 'set'
export type ConditionCue = 'on' | 'turn_start' | 'turn_end' | 'source_turn_start' | 'source_turn_end' | 'round_start' | 'round_end' | 'off'
/** An amount: a number, "max" (a counter's changes), or a formula. */
export type ConditionAmount = number | 'max' | { formula: string }
export interface ConditionParam { key: string; name: string; type: 'number' | 'text'; default: number | string }
export interface ConditionModifier { variable: string; op: ModifierOp; amount: ConditionAmount; from_level: number }
export interface ConditionEffect {
  cue: ConditionCue
  do: 'reminder' | 'change' | 'action'
  from_level: number
  text?: string
  variable?: string
  how?: 'add' | 'remove' | 'set'
  target?: 'bearer' | 'source'
  amount?: ConditionAmount
  action?: string
}
export interface ConditionEnd { kind: 'rounds' | 'turns' | 'source_turn' | 'ask' | 'fight_end'; n?: number; at?: 'start' | 'end'; cue?: ConditionCue; text?: string }
/** A condition of the Saga template. */
/** A condition's icon (plan 91): its letters, or a shape of the library (`saga/conditions/shapes.ts`). */
export type ConditionIconKind = 'letter' | 'shape'

export interface ConditionDef {
  key: string
  name: string
  /** An emoji or a few letters. */
  icon: string
  icon_kind?: ConditionIconKind
  /** A library shape's key (kept when the letter is picked back). */
  shape?: string | null
  /** Its details: the shape's colour and the border's. */
  color: string
  /** Its background (absent: its colour, dark). */
  background?: string
  description: string
  who: 'players' | 'dm'
  unique: ConditionUnique
  levels: number
  params: ConditionParam[]
  defeated: ConditionDefeated
  modifiers: ConditionModifier[]
  effects: ConditionEffect[]
  ends: ConditionEnd[]
}

/** A condition on a creature, as this viewer sees it. */
export interface ConditionChip {
  id: string
  /** Its template condition (null: an ad-hoc one). */
  key: string | null
  name: string
  icon: string
  icon_kind?: ConditionIconKind
  shape?: string | null
  color: string
  background?: string
  level: number
  levels: number
  rounds: number | null
  turns: number | null
  /** Until its source's next turn start or end. */
  until: 'start' | 'end' | null
  fight: boolean
  source: string | null
  params: { name: string; value: number | string }[]
  description: string
  ad_hoc: boolean
  // the DM's
  note?: string
  hidden?: boolean
  dm_only?: boolean
  source_ref?: CreatureRef | null
}
/** The @conditions element's value. */
export interface ConditionsValue { creature: CreatureRef; chips: ConditionChip[] }

/** A line of a moment for the DM's review. */
export interface MomentLine {
  kind: 'reminder' | 'change' | 'end' | 'ask' | 'action'
  ref: CreatureRef
  id?: string
  condition: string
  /** The bearer's name. */
  name: string
  text?: string
  why?: string
  ticked?: boolean
  // changes
  target_name?: string
  variable?: string
  how?: 'add' | 'remove' | 'set'
  amount?: string | number
  rolls?: { count: number; sides: number; results: number[] }[]
  formula?: string | null
  half?: boolean
  // asks
  choice?: 'stays' | 'ends'
  hidden?: boolean
  dm_only?: boolean
}
/** What a turn control's cues made conditions do: the DM confirms or ignores it. */
export interface Moment { id: string; label: string; lines: MomentLine[] }
/** A creature an action's Conditions line can go on (the live Stage's, those the runner sees). */
export interface PickableCreature { ref: CreatureRef; name: string }
/** An action's Conditions line. */
export interface ActionConditionLine {
  do: 'apply' | 'remove' | 'level_up' | 'level_down'
  condition: string
  target: 'self' | 'party' | 'picked' | 'character' | 'group_characters'
  level?: number
  rounds?: number | null
  params?: Record<string, number | string>
}

export interface Sheet {
  resource_id: number
  /** The name this viewer sees (null: hidden). */
  name: string | null
  type: string
  type_name: string
  category_name?: string
  picture: { url: string; face: { x: number; y: number; size: number } | null; fill?: string | null } | null
  template: { id: number | null; name: string }
  /** Its frame's colour: its player's (several: white; none: black). */
  frame?: string
  /** Plan 59: the sheet's border. */
  borders?: Partial<Record<SheetMode, Border>>
  /** How it's drawn (its template's). */
  look?: SheetLook
  /** The character's group color (null: theme). */
  color?: string | null
  /** An instance's number (its own values). */
  instance?: number | null
  /** Its elements, the header's then the page body's. */
  informative: DisplayValue[]
  // admin only
  real_name?: string
  player_name?: string | null
  /** Plan 120: this viewer rolls its values (the DM, its players in control); `has_player` (the DM only): a
   *  player's character: the DM asks for its rolls. */
  rolls?: boolean
  has_player?: boolean
  /** Numbers and counters this viewer may change from the sheet (plan 58). */
  editable?: string[]
}

export interface SheetPreview {
  cards: Record<ViewKey, Record<CardMode | StandeeMode, unknown>>
  sheet: Record<ViewKey, Sheet>
  /** Characters: their token, as this template draws it. */
  token?: Record<ViewKey, TokenLook & { name: string | null; icon: { url: string; face: { x: number; y: number; size: number } | null; fill?: string | null } | null }>
}

/** How a character's token is drawn: its template's border style, its frame colour, the values on and around it. */
export interface TokenLook { style: TokenStyle; color: string; values: DisplayValue[]; border?: Border }

export interface AttributeDef {
  key: string
  name: string
  type: string
  view: string[]
  edit: string[]
  required: boolean
  default: unknown
  many: boolean
  controllers: boolean
  of: { type: string; kind?: string } | null
  options: string[]
  /** Offered as a sort option in lists (e.g. Level). */
  sortable?: boolean
  /** Images: the upload category (sizes, how many in a gallery). */
  category?: UploadCategory | null
  /** A resource_ref to the same kind: the hierarchy (a Location's "part of"). */
  parent?: boolean
  /** An optional date: when an event ends (a period on the timeline). */
  ends?: boolean
  /** A counter: at 0 its creature is defeated (Hit Points). */
  defeat?: boolean
  /** Calculated variables: how the server works the value out (never typed). */
  calc?: Calc | null
  /** A character variable an archetype gives, from this level of it on. */
  archetype?: string
  level?: number
  /** ... changing at these levels (only those): a counter's max, another variable's value. */
  by_level?: LevelChange[]
  /** Plan 112: a variable category's variable (`skill.perception`): its category, its member of the category's list,
   *  its named rolls. */
  of_category?: string
  member?: string
  rolls?: NamedRoll[]
}

/** Plan 112: one way a category's variables are rolled: a roll type of the dice roller, the value added or not. */
export interface NamedRoll { key: string; name: string; roll: string; add: boolean }
/** Plan 112: a list of members (Skills) and its members, each maybe on a base variable (Perception on Wisdom). */
export interface VariableList { key: string; name: string; members: { key: string; name: string; base: string | null }[] }
/** Plan 112: a variable category: one variable per member of its list (`<key>.<member>`). */
export interface VariableCategory {
  key: string
  name: string
  list: string
  type: 'number' | 'calculated'
  /** Its variables' names: "{member} save". */
  label: string
  default?: number
  /** Calculated: written once for every member; `base` is the member's base variable, another category's key that
   *  category's variable of the same member. */
  formula?: string
  view: string[]
  edit: string[]
  rolls: NamedRoll[]
}

/** An archetype variable's change at a level: its value from then on (a counter: its max). */
export interface LevelChange { level: number; value: unknown }

/** Archetypes (plan 33): races, classes, talents... each in a category, adding character variables level by level. */
export interface ArchetypeCategory {
  key: string
  name: string
  /** Plan 100: not listed among a character's archetypes on cards and sheets (skills, ability increases). */
  hidden?: boolean
  /** Plan 141: the colour of what is of this category (an action effect may take it). */
  color?: string
  /** Plan 121: a book (spells): its archetypes are read and picked in the spellbook, not listed as a character's powers. */
  book?: boolean
  /** Plan 124: which of its archetypes' `data` is shown with their rules, and the `data` key of what draws a sigil. */
  facts?: { key: string; name: string }[]
  sigil?: string
  /** Plan 126: the `data` a long list of its archetypes is narrowed by; `names` for values that read better as words. */
  filters?: { key: string; name: string; names?: Record<string, string> }[]
  /** Plan 129: the `data` key lists of its archetypes are ordered by, then by name. */
  order?: string
  module?: string | null
}

/** Plan 121: a part of the template a Saga keeps on or off. */
export interface TemplateModule {
  key: string
  name: string
  description: string
  /** The heading it's listed under. */
  group: string
  on: boolean
  /** Modules that must be on for this one. */
  requires: string[]
  /** What whoever turns it on declares (owning a book), and whether they did. */
  declaration: string | null
  declared: boolean
}
/** A pack the template reads, and how many of its archetypes are in (those of the modules that are on). */
export interface UsedPack { key: string; name: string; version: string; count: number }

// -- plan 100: building a character -------------------------------------------------------------------------------

/** What an archetype is to the game, in words, from one of its levels on (a class's features, a pick's ranks). */
export interface ArchetypeFeature { level: number; name: string; text: string; activation: string }
/** What taking an archetype (or one of its levels, `from_level`) needs: another archetype (at a level), one of
 *  several, or a number of the character at least so high. */
export type ArchetypeRequirement =
  | { kind: 'has'; key: string; level: number; from_level: number }
  | { kind: 'any'; keys: string[]; from_level: number }
  | { kind: 'value'; variable: string; at_least: number; from_level: number }
/** What an archetype adds to one of the character's numbers or counters (a counter: its max), from a level on. A
 *  formula reads the character's numbers and `level` (the archetype's). */
export interface ArchetypeBonus { variable: string; amount: number | ActionFormula; from_level: number }
/** Another archetype that comes with it, from one of its levels on (`at`: at that level at least). */
export interface ArchetypeGrant { level: number; key: string; at: number }
/** A choice an archetype (or the template's creation) opens: so many picks, or points to spend on their costs, from
 *  categories (with one of the tags, when given) or from named archetypes. */
export interface BuildSlot {
  key: string
  name: string
  text: string
  /** The level of its archetype it opens at. */
  level: number
  mode: 'count' | 'points'
  amount: number
  by_level: { level: number; value: number }[]
  from: { categories: string[]; tags: string[]; keys: string[] }
  /** Its picks add to what the character has from elsewhere (ranks bought on top of a free one). */
  stack: boolean
  /** It raises what the character already has (expertise in a skill it's proficient in). */
  upgrade: boolean
  max_each: number | null
  optional: boolean
}
export interface ArchetypeRules {
  text: string
  tags: string[]
  /** What one level of it costs in a choice that spends points. */
  cost: number
  /** How it's used in play ("Action", "Bonus Action"...): a label. */
  activation: string
  features: ArchetypeFeature[]
  requires: ArchetypeRequirement[]
  bonuses: ArchetypeBonus[]
  grants: ArchetypeGrant[]
  slots: BuildSlot[]
  /** Plan 110: its picture (the builder and the features show it). */
  picture?: TemplatePicture | null
}
/** A picture of the Saga's used by its template (`url`: from the server, to show it). */
export interface TemplatePicture { file_id: number; url?: string }
/** Plan 109: a kind of character a player may want to be: the tags it likes, the archetypes it takes in order (a
 *  ready-made build), the scores it suggests, how hard it is to play (1 to 3). */
export interface GuidanceTheme {
  key: string
  name: string
  pitch: string
  text: string
  difficulty: number
  tags: Record<string, number>
  plan: { key: string; level: number; note: string }[]
  scores: Record<string, number>
  picture?: TemplatePicture | null
}
export interface Guidance { tags: { key: string; name: string; text: string }[]; themes: GuidanceTheme[] }
export type ScoreMethod =
  | { key: string; name: string; text?: string; kind: 'array'; values: number[] }
  | { key: string; name: string; text?: string; kind: 'points'; budget: number; min: number; max: number; costs: Record<string, number> }
  | { key: string; name: string; text?: string; kind: 'manual'; min: number; max: number }
  /** Plan 106: rolled in the app: `dice` of `sides`, the highest `keep` summed, plus `add`; `sets` to pick from;
   *  placed freely or as they fell; a set under `min_total` is rolled again. */
  | { key: string; name: string; text?: string; kind: 'roll'; dice: number; sides: number; keep: number; add: number; sets: number; order: 'free' | 'rolled'; min_total: number | null }
/** The template's creation: the choices every character makes, generated scores, and what a character's level is
 *  (the levels it has in these choices, summed: what tokens count; null: this game has no levels). */
export interface Creation {
  slots: BuildSlot[]
  scores: { variables: string[]; base: number; methods: ScoreMethod[] } | null
  level?: { slots: string[] } | null
  /** Plan 113: the character types built this way (null: every type). */
  types?: string[] | null
}
/** One rolled score: every die, the ones kept, its total. */
export interface RolledScore { dice: number[]; kept: number[]; total: number }
/** Plan 105: tokens. The DM: every player's; a player: their own. */
export interface TokensOverview {
  /** Does the template say what a level is? */
  levels: boolean
  types: { key: string; name: string }[]
  slots: { key: string; name: string }[]
  tokens: { id: number; member_id: number; level: number | null; type: string | null }[]
  characters: { id: number; name: string | null; type: string; member_ids: number[]; level: number | null; allowed: number | null; open: BuildSession | null; extra: Record<string, number> }[]
  members?: { id: number; name: string; color: string }[]
}
/** What a token opened on a character: creating it, one more level, all its choices again. */
export type BuildSession = 'create' | 'level' | 'reset'
export interface BuildPick { key: string; level: number }
/** A character's build: its picks by choice ("<archetype>:<choice>"; "*": the creation's), its generated scores and
 *  the archetypes the DM gave it by hand. */
export interface CharacterBuild {
  picks: Record<string, BuildPick[]>
  scores: { method: string; values: Record<string, number>; set?: number } | null
  manual: BuildPick[]
  baked?: Record<string, number>
  /** Plan 109: the kind of character it wants to be (a theme of the template's guidance). */
  theme?: string
  /** Plan 105, the server's: the level it may be built to, what a token opened, its rolled scores, picks given. */
  allowed?: number
  open?: BuildSession
  rolls?: { method: string; sets: RolledScore[][] }
  extra?: Record<string, number>
}
export interface BuildIssue { level: 'error' | 'todo'; path: string | null; key: string | null; text: string }
export interface BuildOption { key: string; level: number; max: number; blocked: string | null; cost: number }
export interface OpenSlot {
  path: string
  owner: string | null
  owner_name: string | null
  key: string
  name: string
  text: string
  mode: 'count' | 'points'
  budget: number
  spent: number
  stack: boolean
  upgrade: boolean
  optional: boolean
  categories: string[]
  picks: BuildPick[]
  options: BuildOption[]
}
/** A build worked out by the server (nothing saved): what it gives, what's wrong or left to choose, its open choices. */
export interface BuildCheck {
  archetypes: PickedArchetype[]
  issues: BuildIssue[]
  slots: OpenSlot[]
  scores: { method: string; left?: number[]; spent?: number; budget?: number; sets?: RolledScore[][]; set?: number | null; placed?: Record<string, number> } | null
  /** Plan 105: its level, the one it may be built to, what's open, and why this member can't save this build. */
  session?: { open: BuildSession | null; allowed: number | null; level: number | null; problem: string | null }
  legal: boolean
  build: CharacterBuild
  /** The numbers and counters that would change. */
  changes: { key: string; name: string; from: unknown; to: unknown }[]
}

export interface ArchetypeDef extends Partial<ArchetypeRules> {
  key: string
  name: string
  category: string
  description: string
  max_level: number
  variables: AttributeDef[]
  /** Plan 121: the module it belongs to, the pack it comes from, and its own data (a spell's level, school...). */
  module?: string | null
  pack?: string | null
  data?: Record<string, unknown>
}
/** A character's archetype, at a level. */
export interface PickedArchetype { key: string; level: number }

/** A calculated variable's calculation: over a list (a character's inventory or groups, an item's owner, a group's
 * characters), or a formula of the thing's own numbers. */
export type Calc =
  | { op: 'sum' | 'count' | 'min' | 'max' | 'avg'; of: 'inventory' | 'groups' | 'owner' | 'characters'; variable?: string; times?: string }
  | { op: 'formula'; formula: string }

/** Where an action's costs come from and its changes go (by what it's on). */
export type ActionPlace = 'self' | 'character' | 'group' | 'group_characters'
/** An amount: fixed (a number), "max" (a change adding to or setting a counter: to its maximum) or a formula of the
 *  thing's numbers, dice rolled when the action runs ("level d20 + int"). */
export type ActionFormula = { formula: string }
export interface ActionCost { source: ActionPlace; variable: string; amount: number | ActionFormula; consume: boolean; required: boolean }
/** What a change does to its value (plan 37): adds (a counter never passes its maximum), removes (never below 0), sets. */
export type ChangeOp = 'add' | 'remove' | 'set'
export interface ActionChange { target: ActionPlace; variable: string; op: ChangeOp; amount: number | 'max' | ActionFormula }
export interface ActionTrigger { target: ActionPlace; action: string; skip_costs: boolean; skip_changes: boolean; skip_triggers: boolean }

/** A Saga template's action (a short rest, a party's long rest): costs, changes, the actions it triggers. */
export interface ActionDef {
  key: string
  name: string
  description: string
  on: 'character' | 'item' | 'group'
  /** Only these types (characters, items); empty: all. */
  types: string[]
  who: 'owner' | 'group' | 'players' | 'admins'
  /** Who is told it ran (plan 34): who ran it (the DM always is), only the DM (a secret: the player isn't told), everyone. */
  notify?: 'user' | 'dm' | 'all'
  costs: ActionCost[]
  changes: ActionChange[]
  triggers: ActionTrigger[]
  /** Plan 76: conditions it puts on or takes off. */
  conditions?: ActionConditionLine[]
  /** Plan 101, on characters: only those with one of these archetypes (none: all), at this level at least. */
  archetypes?: string[]
  min_level?: number
  /** How it's used in play ("Action", "Bonus Action", "Reaction"): a label. */
  activation?: string
  /** The turn controls propose it then, in the DM's review. */
  cues?: ActionCue[]
  /** Its icon (plan 149): a shape of the library and its colour ("#rrggbb"; none: the theme's). */
  icon?: string
  icon_color?: string
  /** Off: no button (only triggered, or proposed by the turns). */
  listed?: boolean
  /** Plan 139: what it is like (how a Stage shows it being run); none: common. */
  kind?: 'spell' | 'ability' | 'common' | 'system'
  /** Plan 146: the actions it runs after (whenever one of them runs, on the same thing, so does it). */
  after?: string[]
}
export type ActionCue = 'fight_start' | 'round_start' | 'turn_start' | 'turn_end' | 'fight_end'

/** An action as a character, item or group lists it: and whether this member may run it. `picks`: it asks "On
 *  whom?" (a Conditions line on picked creatures). */
export interface ActionOffer extends Omit<ActionDef, 'types'> { can: boolean; picks?: boolean }

export interface ResourceActions {
  actions: ActionOffer[]
  /** A character's party and its actions (those this member may run; the DM: all). */
  party: { id: number; name: string; actions: ActionOffer[] } | null
}

/** What running an action changed (only what this member may see). */
export interface ActionResult {
  action: string
  changes: { kind: string; id: number; name: string; key: string; variable: string; before: number; after: number }[]
  /** Formulas worked out (the ones this member may see): their dice and value. */
  rolls?: { thing: string; formula: string; rolls: { count: number; sides: number; results: number[] }[]; value: number }[]
  /** Only the DM is told (the action's notify): a player who ran it isn't told the result. */
  secret?: boolean
  /** Plan 75: its step in a Stage's undo stack (run from a Stage): the DM's Undo on its notice. */
  step?: UndoRef
  /** Plan 76: what its Conditions lines did ("Hexed on Goblin 2"). */
  conditions?: string[]
}

/** Plan 75: an undo stack's next Undo and Redo (null: nothing). */
export interface UndoStack { undo: { id: number; label: string } | null; redo: { id: number; label: string } | null }
/** Plan 75: a step, where it is (a Stage's Play or Build stack). */
export interface UndoRef { id: number; stage_id: number; stack: 'play' | 'build' }
/** Plan 75: what an undo or redo did. */
export interface UndoResult { undone?: string; redone?: string; step_id: number; kept: string[] }

/** Someone else ran an action (plan 34): what this member may see of it. */
export interface ActionNotice extends Omit<ActionResult, 'secret'> {
  type: 'action_notice'
  /** Who ran it (their name). */
  by: string
  /** What it ran on, as this member sees it (null: something they don't see). */
  on: string | null
  /** Plan 76: conditions' notices ("by Conditions"): what applied, line by line. */
  lines?: string[]
}

/** What a member runs actions on from the Stage's Action control, each with the actions they may run on it. */
export interface ActionActor {
  id: number; name: string; actions: { key: string; name: string; description: string; picks?: boolean }[]
  /** A group, asked from a Stage (plan 145): it has a character there. */
  on_stage?: boolean
}
export type ActionActors = Record<'character' | 'item' | 'group', ActionActor[]>

export interface TypeDef {
  name: string
  /** List section title, e.g. "NPCs". */
  plural?: string
  attributes: AttributeDef[]
  stage_display: Record<string, DisplayMode>
  /** What can happen to a resource of this type in an event ("born", "discovered"). */
  sub_events?: string[]
  /** Character types (plan 40): player characters; new ones instanceable. */
  player?: boolean
  instanceable?: boolean
}

export interface Ruleset {
  key: string
  name: string
  version: string
  kinds: Record<string, { types: Record<string, TypeDef>; lists?: VariableList[]; categories?: VariableCategory[] }>
  /** Variables every group of characters has (the Saga template's). */
  group_attributes?: AttributeDef[]
  /** The Saga template's actions. */
  actions?: ActionDef[]
  /** Archetypes and their categories (plan 33). */
  archetype_categories?: ArchetypeCategory[]
  archetypes?: ArchetypeDef[]
  /** Plan 121: the template's modules and the packs it reads. */
  modules?: TemplateModule[]
  packs?: UsedPack[]
  /** Plan 100: the choices of character creation. */
  creation?: Creation
  /** Plan 109: themes and the words for tags. */
  guidance?: Guidance
  /** The Saga template's name, and the value turns are ordered by (e.g. initiative). */
  saga_template?: { name: string; turn_order: string | null }
  /** Plan 62: movement on world maps and on local maps. */
  movement?: Record<MapKind, MovementRules>
  /** Plan 76: the template's conditions, and how modified values round (whole numbers). */
  conditions?: ConditionDef[]
  rounding?: 'down' | 'nearest' | 'up'
}

/** The tactical map's look (plans 65, 67): a board (shaded blocks) or a radar (black blocks, coloured outlines). */
export type TacticalStyle = 'board' | 'radar'
/** A map's tactical map settings (plans 66, 67, the map's own): its look and how tall heights stand (×0.1 to ×4:
 *  terrain, tokens' elevation, walls). */
export interface TacticalMap { style: TacticalStyle; height_scale?: number }

// -- movement (plan 62): the Saga template's rules, per kind of map ---------------------------------------------------

export type MapKind = 'world' | 'local'
export type MoveMode = 'walk' | 'crawl' | 'climb' | 'swim' | 'fly'
export type Diagonals = 'uniform' | 'alternating' | 'multiplier' | 'forbidden'
export type CostStacking = 'highest' | 'add' | 'multiply'
export type VerticalDistance = 'ignore' | 'additive' | 'uniform' | 'euclidean'
export interface SizeCategory { key: string; name: string; tiles: number; height: number; ignore: number; walk: number }
export interface PassageRule { smaller: boolean; equal: boolean; larger: boolean; min_diff: number; cost: number; stop: boolean }
export interface ModeRule { key: MoveMode; on: boolean; speed: string | null; cost: number; terrain: boolean }
export interface MovementRules {
  diagonals: Diagonals
  diagonal_multiplier: number
  corners: boolean
  stacking: CostStacking
  footprint: 'highest' | 'average'
  sizes: SizeCategory[]
  default_size: string
  size_variable: string | null
  passage: { ally: PassageRule; enemy: PassageRule }
  squeeze: { allowed: boolean; sizes: number; cost: number; stop: boolean }
  vertical: { distance: VerticalDistance; step: number }
  modes: ModeRule[]
}

/** A character type (plan 40: what a category was): the Characters page's sections, in the template's order. */
export interface CharacterType {
  key: string
  name: string
  plural: string
  /** Player characters (never instanceable; the players' side of the boundary layout). */
  player: boolean
  /** New characters of the type are instanceable. */
  instanceable: boolean
}

/** A group of characters: the party, an encounter. DM only. */
export interface CharacterGroup {
  id: number
  name: string
  player_party: boolean
  active: boolean
  favorite: boolean
  /** Its cards' color (current-turn highlight, "group" colored values). */
  color: string
  sort_order: number
  /** Instanceable characters have a count (each becomes an instance on a Set). */
  members: { resource_id: number; count: number }[]
  /** Its values of the template's group variables (by key). */
  attributes?: Record<string, unknown>
  /** Plan 62: its alliances, by the other group's id (none: neutral). */
  alliances?: Record<string, AllianceState>
  created_at: string | null
}

export type AllianceState = 'ally' | 'enemy'


export interface Counter {
  current: number
  max: number
  /** How low it goes (plan 40; absent: 0). The current value stays between min and max. */
  min?: number
}

export interface ImageValue {
  file_id: number
  url?: string
  face: { x: number; y: number; size: number }
  /** Plan 116: the side the picture looks to (a standee is flipped to look to the middle of its scene). */
  facing?: 'left' | 'right'
  /** Plan 116: the colour behind the picture's transparent parts wherever a picture needs a background; null: none. */
  fill?: string | null
  /** Its width / height, set by the server. */
  ratio?: number
}

export interface Resource {
  id: number
  kind: string
  type: string
  name: string
  attributes: Record<string, unknown>
  editable: string[]
  /** Documents, items, locations: the folder it's filed in (one level). */
  folder_id?: number | null
  /** The DM's tags (any kind). */
  tags?: string[]
  /** Admins only: instances on Sets, and the character's groups. */
  instanceable?: boolean
  group_ids?: number[]
  visibility?: Visibility
  /** Characters: inactive ones stay off Actor Sets and their groups. */
  active?: boolean
  /** Characters: their archetypes, each at a level (more variables; the DM's to change). */
  archetypes?: PickedArchetype[]
  /** Plan 100, for who may build it (the DM; its players when the template says so): its picks and scores. */
  build?: CharacterBuild | null
  /** Its players in control (not the DM): who they share it with (all players, some players). */
  sharing?: Visibility
  /** Admins only: its folder's who can see, when the folder overrides the resource's (null: it inherits). */
  folder_visibility?: Visibility | null
  /** Admins only: shown to anyone besides the DM (its folder's choice counted). */
  shared?: boolean
  /** Admins only, kinds without Players in control: its owners (members). */
  owners?: number[]
  /** Admins only, characters: who can edit what the Saga template opens to "its players". */
  editors?: Visibility
  /** Admins and its players in control: how its name and token show. */
  presentation?: Presentation
  /** Plan 116, characters: its height (cm): the Standee layout of an Actors Scene sizes its picture by it. */
  height?: number
  /** Plan 116, characters: its pictures, for who sees its main picture. */
  pictures?: CharacterPictures
  /** Documents (plan 88): their main subject (a character, a location, an item), when this member sees it. */
  subject_id?: number | null
  subject?: ResourceRef | null
  /** Plan 88: a player's own document: they may delete it. */
  deletable?: boolean
  created_at?: string | null
  updated_at: string | null
}

/** A resource as another one names it (plan 88: a document's subject): its kind, name and icon as this member sees them. */
export interface ResourceRef { id: number; kind: string; type: string; name: string | null; icon: string | null; face: ImageValue['face'] | null; fill?: string | null }

/** A folder the DM files documents, items or locations in (one level). Members see it when it's shown to them or
 * holds something they see. */
export interface ResourceFolder {
  id: number
  kind: string
  name: string
  /** How many of its resources this member sees. */
  count: number
  /** Admins only: who sees what's in it; null: each resource keeps its own (inherit). */
  visibility?: Visibility | null
}

/** How non-admins see a resource's name: an alias ("Hooded figure"), or no name at all. */
export interface Presentation {
  alias: string | null
  hide_name: boolean
  /** Sent only: the character's height (cm). */
  height?: number
  /** Sent only: the character's pictures (what is left out stays). */
  pictures?: Partial<CharacterPictures>
}

export type TokenSource = 'portrait' | 'standee' | 'icon'
/** The app's silhouettes: the standees every character has. */
export type Silhouette = 'man' | 'woman'

/**
 * Plan 116: a character's pictures. Its portraits (cards, sheets, lists) and its standees (the Standee layout of an
 * Actors Scene), each picture with its own face crop, side and fill; `portrait` and `standee`: the file id of the one
 * in use. `token`: which picture its token and round icon take, the first it has.
 */
export interface CharacterPictures {
  portraits: ImageValue[]
  portrait: number | null
  standees: ImageValue[]
  standee: number | Silhouette
  token: TokenSource[]
}

export type TokenStyle = 'gradient' | 'simple' | 'chip'

export interface StageSummary {
  id: number
  name: string
  is_live: boolean
  set_count: number
}

export interface StageSetView<C = unknown> {
  id: number
  type: string
  name: string
  x: number
  y: number
  width: number
  height: number
  layer: number
  /** Interface layout: where it sits on the screen (% of the screen). */
  screen?: SetScreen
  /** Where its toolbars sit: what the DM changed from the Set type's defaults (stage/toolbars.ts). */
  toolbars?: Record<string, Partial<ToolbarPlace>>
  /** No background, border or title bar for players (Sets over a background image). */
  transparent?: boolean
  /** Put away (the DM's eye): drawn for no one; players aren't sent it. */
  off?: boolean
  hidden?: boolean
  visibility?: Visibility
  content: C
}

export interface StageView {
  id: number
  name: string
  is_live: boolean
  /** Plan 75 (the DM's): what Undo and Redo would do, in Play and in Build. */
  undo?: { play: UndoStack; build: UndoStack }
  /** canvas: a world to pan and zoom; interface: Sets fixed to the screen. */
  layout?: StageLayout
  /** EFX: its environment (the DM's; what its EFX Sets show). */
  environment_id?: number | null
  sets: StageSetView[]
  /** Its own controls (plan 33): EFX (the DM's), Actions (the DM and players) and Stages (the DM's: make any Stage
   *  live); players get `actions` only. */
  controls?: { efx?: boolean; actions: boolean; stages?: boolean }
  /** Paused by the DM (plan 58): while live, players and viewers can't act on it. */
  paused?: boolean
  /** The DM's EFX control (when it's on and the Stage has an EFX layer): the environments to switch to. */
  efx?: { current: number | null; environments: { id: number; name: string }[] }
}

// -- EFX (environment effects): see docs/concepts/efx.md and backend domain/efx.py --------------------------------

export type EfxLayerKey = 'far' | 'near' | 'fore'

export interface EfxParamSpec {
  key: string
  label: string
  type: 'number' | 'color' | 'choice' | 'bool' | 'image'
  min?: number
  max?: number
  step?: number
  mode?: 'animated' | 'layout' | 'slider' | 'number' | 'period'
  inherit?: string
  options?: [string, string][]
  default: unknown
}

/** One effect of a layer: its kind, settings, intensity range (0..100) and how often it varies (s; 0: steady). */
export interface EfxEffect {
  id: string
  kind: string
  /** An uploaded picture's setting has its id; `<key>_url` is its signed URL. */
  params: Record<string, unknown>
  intensity: [number, number]
  vary: number
}

/** A layer's effects; a map weather's near layer (plan 87: at the map's height) also how high it reaches (tiles). */
export interface EfxLayer { effects: EfxEffect[]; height?: number }

/** A Stage's environment, or a map weather (plan 48): world maps' (`weather`) or local maps' (`local_weather`, plan 87). */
export type EnvironmentKind = 'stage' | 'weather' | 'local_weather'
export type WeatherKind = Exclude<EnvironmentKind, 'stage'>

/** Plan 92: a random environment's row of choices (Setting, Place, Colours, ...): eight options, each with its icon
 *  (Colours: its palette's swatch). */
export interface RandomRow {
  key: string
  name: string
  options: { key: string; name: string; icon: string; swatch?: string[] }[]
}

/** Plan 93: a description read into the matrix: all eight choices (the rows it understood, with the words, and the
 *  rest kept), its refinements, the language read. */
export interface RandomDescription {
  choices: Record<string, string>
  inferred: Record<string, { option: string; words: string[] }>
  tags: string[]
  language: 'en' | 'pt'
}

/** What a random environment was made from, and the Stage showing it (when one asked). */
export interface RandomEnvironmentResult {
  environment: Environment
  choices: Record<string, string>
  tags: string[]
  seed: number
  stage: StageView | null
}

export interface Environment {
  id: number
  name: string
  /** A map weather uses its near layer (at the map's height, plan 87) and its foreground (above the map). */
  kind: EnvironmentKind
  far: EfxLayer
  near: EfxLayer
  fore: EfxLayer
}

/** Plan 141: an action effect, as the EFX page edits it (backend domain/action_effects.py). */
export interface ActionEffectPlays { type: 'action' | 'category' | 'kind'; key: string }
export interface ActionEffect {
  id: number
  name: string
  seconds: [number, number]
  level: boolean
  plays: ActionEffectPlays[]
  layers: import('../efx/actions/resolve').KeptLayer[]
}
export interface ActionEffectCatalog {
  layers: Record<string, import('../efx/actions/resolve').LayerSpec>
  order: string[]
  max_layers: number
  sources: string[]
  seconds: { min: number; max: number }
  examples: { key: string; name: string }[]
}
/** What an effect can be attached to: the template's kinds of action, archetype categories and actions. */
export interface ActionEffectTargets {
  kinds: string[]
  categories: { key: string; name: string; color: string | null }[]
  /** `with`: the archetypes an action comes with, by name (two actions may share a name). */
  actions: { key: string; name: string; kind: string; on: 'character' | 'item' | 'group'; with?: string[] }[]
}

export interface EfxCatalog {
  layers: Record<EfxLayerKey, string[]>
  layer_names: Record<EfxLayerKey, string>
  effects: Record<string, { name: string; intensity: string | null; params: EfxParamSpec[] }>
  max_effects: number
  max_vary: number
  examples: { key: string; name: string }[]
  /** Map weathers to start from: world maps' (plan 48), local maps' (plan 87). */
  stage_weather: string[]
  weather_examples: { key: string; name: string }[]
  local_weather_examples: { key: string; name: string }[]
  /** A map weather's layers (plan 87: near at the map's height, fore above it), their names, the near layer's height
   *  (tiles: least, most, default). */
  weather_layers: Partial<Record<EfxLayerKey, string[]>>
  weather_layer_names: Partial<Record<EfxLayerKey, string>>
  weather_height: [number, number, number]
}

export type StageLayout = 'canvas' | 'interface'
export type ScreenAnchor = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right'

/** A Set's place in the interface layout: anchored, sized and offset in % of the screen. */
export interface SetScreen {
  anchor: ScreenAnchor
  width: number
  height: number
  x: number
  y: number
}

export type ToolbarAnchor = Exclude<ScreenAnchor, 'center'>
export type ToolbarSize = 'small' | 'medium' | 'large'

/** Where a Set's toolbar sits: on a canvas Stage from the Set's anchor (inside it or outside), on an interface
 *  Stage from the screen's; x and y are px away from the anchor. */
export interface ToolbarPlace {
  anchor: ToolbarAnchor
  vertical: boolean
  x: number
  y: number
  size: ToolbarSize
  hidden: boolean
  outside: boolean
}

/** A picture's face crop: centre and size as fractions of the picture's width. */
export interface Face { x: number; y: number; size: number }

export interface AttentionMessage {
  type: 'attention'
  stage_id: number
  set_id: number
  actor_id: number | null
  /** A Set type's own target (map tiles: {location_id, tiles}). */
  target?: Record<string, unknown>
}

export type UploadCategory = 'character' | 'icon' | 'item' | 'document' | 'map' | 'efx' | 'token' | 'desk' | 'cover'

export interface UploadLimits {
  ceiling_mb: number
  /** max_count: pictures of the category per resource (a gallery, a location's map). */
  categories: Record<UploadCategory, { label: string; max_mb: number; max_px: number; max_count: number }>
}

/** Days the storage cleanup keeps things (plan 95): the undo history, and pictures nothing uses anymore. */
export interface CleanupSettings {
  data_days: number
  picture_days: number
}

/** What one storage cleanup deleted (`by`: who ran it by hand; null: the daily one). */
export interface CleanupRun {
  at: string
  by: string | null
  undo_steps: number
  undo_bytes: number
  pictures_deleted: number
  pictures_bytes: number
  pictures_marked: number
}

/** System → Storage (plan 95): where the database's space goes and what the next cleanup deletes ("due"). */
export interface StorageOverview {
  settings: CleanupSettings
  defaults: CleanupSettings
  limits: { min: number; max: number }
  can_edit: boolean
  /** Postgres only (null in tests on SQLite). */
  database_bytes: number | null
  pictures: { count: number; bytes: number; unused_count: number; unused_bytes: number; due_count: number; due_bytes: number }
  undo: { count: number; bytes: number; due_count: number; due_bytes: number }
  last_run: CleanupRun | null
}

// -- locations' maps ------------------------------------------------------------

export type GridType = 'none' | 'square' | 'hex'
export type GridMode = 'color' | 'contrast' | 'inverse'
/** Fog of war per tile: 0 unknown, 1 known, 2 visible. */
export type FogState = '0' | '1' | '2'

export interface MapGrid {
  type: GridType
  /** Square: side; hex (pointy-top): width. In map px. */
  size: number
  x: number
  y: number
  cols: number
  rows: number
  /** Columns and rows follow the pictures. */
  auto: boolean
  unit_size: number
  unit: string
  color: string
  opacity: number
  mode: GridMode
  line: number
  /** Plan 59: solid lines, dots where they meet, or crosshairs (each side's ends); a glow around them (px; 0: none). */
  style?: GridStyle
  glow?: number
  glow_color?: string
  glow_opacity?: number
  /** Plan 87: the grid on top of the map (these fields are its look) is shown; the grid over the painted terrain and
   *  routes (plan 61: under scenery, boundaries, effects, features), its own look. With both shown the top one shows
   *  only where something covers the terrain. */
  top?: boolean
  terrain?: GridTerrainLook
}

export type GridStyle = 'solid' | 'dot' | 'crosshair'

/** A grid's look (plan 87: the top grid's are the grid's own fields; the terrain's, `terrain`). */
export type GridLook = Pick<MapGrid, 'color' | 'opacity' | 'mode' | 'line' | 'style' | 'glow' | 'glow_color' | 'glow_opacity'>
export type GridTerrainLook = GridLook & { on: boolean }

export interface MapImage {
  id: string
  file_id: number
  x: number
  y: number
  w: number
  h: number
  scale: number
  /** Turned around its middle, degrees clockwise (-180 to 180), after it's mirrored. */
  rotation?: number
  flip_x?: boolean
  flip_y?: boolean
  /** Only the DM sees it (players' composed picture leaves it out). */
  hidden?: boolean
  name?: string
  url?: string
}

export interface MapLink {
  tile: [number, number]
  resource_id: number
  kind: string
  name: string | null
  icon: { url: string; face: { x: number; y: number; size: number } | null; fill?: string | null } | null
  /** Characters: their token as their display template draws it. */
  token?: TokenLook
  /** DM only: players don't get it (the eye in the Links tool). */
  hidden?: boolean
}

export type PathBody = 'solid' | 'dashed' | 'dotted' | 'arrows' | 'arrowheads'
export type PathEnd = 'none' | 'arrow' | 'circle'

export interface MapPath {
  id: string
  name: string
  tiles: [number, number][]
  color: string
  width: number
  body: PathBody
  head: PathEnd
  tail: PathEnd
  render: 'poly' | 'spline'
  /** How much of it is drawn, from its start, 0-100 (progress on a route; DM only: players get `cut`). */
  shown?: number
  /** Players, when partly shown: how far along it's drawn, in tiles (they only get the tiles up to there). */
  cut?: number
  /** DM only. */
  visibility?: Visibility
}

export type RegionShow = 'fill' | 'border' | 'both'
export type RegionLine = 'solid' | 'dashed' | 'dotted'

/** A named set of tiles (a kingdom, a forest, a district): its tiles filled, outlined, or both. */
export interface MapRegion {
  id: string
  name: string
  tiles: [number, number][]
  show: RegionShow
  /** The border's colour. */
  color: string
  fill: string
  opacity: number
  width: number
  line: RegionLine
  render: 'poly' | 'spline'
  /** Its name shows on the map. */
  label: boolean
  /** Plan 62: a temporary effect on movement: its cost (1.5 to 10; none: no effect), on or off. */
  move_cost?: number | null
  move_on?: boolean
  /** DM only. */
  visibility?: Visibility
}

/** A location's map as the server rendered it for this viewer. */
/** The map painter's settings (plan 47; the whole map's). */
export interface PainterSettings {
  /** The look: a style's key (plan 48: map_painter/styles/<style>; storybook for now) */
  style: string
  kind: 'world' | 'local'
  animated: boolean
  /** The theme its painter tools show (plan 72: fantasy, modern, future; only a filter of what's offered). */
  theme?: string
}

/** A layer's painting as this viewer gets it (domain/map_paint.py, plan 48): per tile RLE channels (terrain, scenery,
 *  boundaries on edges, effects, roads and rivers), a palette (types in their colours), features. */
export interface MapPaint {
  /** Types in their colours; scenery at a density (plan 56: `per_tile`, sprites a tile; none: the type's own), roads
   *  and rivers at a width (times the type's own; 1 left out). */
  palette: { type: string; colors: [string, string, string]; per_tile?: number; width?: number }[]
  tiles: string
  scenery: string
  /** Boundaries (plan 50: on the edges between tiles): per tile the boundary's entry + 1 on each of its own edges
   *  (square grids east, south; hex east, south-east, south-west: painter/data.ts `ownEdges`). */
  bounds_0: string
  bounds_1: string
  bounds_2: string
  /** Per tile, a bit per own edge: the neighbour's side is the high one (cliffs). */
  bound_sides: string
  /** A bit per owned edge for a door in its open state. */
  bound_open?: string
  /** Environmental effects (plan 49): per tile its effect's entry + 1. */
  effects: string
  effects_off?: string
  lights?: PaintLight[]
  roads: string
  road_kinds: string
  rivers: string
  river_kinds: string
  river_out: string
  features: PaintFeature[]
}

export type LightAnimation = 'steady' | 'fireplace' | 'torch' | 'unstable' | 'siren'

export interface PaintLight {
  id: string
  name?: string
  tile: [number, number]
  offset: [number, number]
  /** Spot, Falloff, Ambient. */
  colors: [string, string, string]
  radius: number
  height: number
  intensity: number
  animation: LightAnimation
  phase: 0 | 1
  on: boolean
}

/** A feature on a tile (a tower, a windmill, birds, a table...): its look among the type's, its size (0.25 to 4 times
 *  its type's height); plan 78: turned, mirrored, off its tile's centre. */
export interface PaintFeature {
  id: string
  type: string
  tile: [number, number]
  size: number
  variant: number
  colors: [string, string, string]
  /** Degrees clockwise (none: 0). */
  angle?: number
  /** Mirrored. */
  flip?: boolean
  /** From its tile's centre, in tile sizes (none: at it). */
  offset?: [number, number]
  /** DM only. */
  name?: string
  hidden?: boolean
}

export type PaintKind = 'terrain' | 'road' | 'river' | 'boundary' | 'scenery' | 'effect' | 'feature'
export type PaintLayer = 'terrain' | 'routes' | 'boundaries' | 'scenery' | 'effects' | 'features'

/** An environmental effect's particles (plan 49): scattered over its tiles (`density` a tile), each `size` tiles tall
 *  (`stretch` times as wide), `lift` tiles over the ground, in colour a, b or c; moving (`motion`: wander around, rise
 *  and fade, fall to the ground, drift sideways, pulse) `amount` tiles, `speed` times a second; `night` only at night;
 *  `glow` lights itself; `twinkle` 0..1 blinking; `spin` turns a second (leaves). */
export interface PaintParticle {
  shape: 'glow' | 'puff' | 'spark' | 'leaf' | 'bubble' | 'mote' | 'flame'
  color?: 'a' | 'b' | 'c'
  density: number
  size: [number, number]
  stretch?: number
  lift?: [number, number]
  motion?: 'still' | 'wander' | 'rise' | 'fall' | 'drift' | 'pulse'
  amount?: number
  speed?: number
  night?: boolean
  glow?: boolean
  opacity?: number
  twinkle?: number
  spin?: number
}

/** A sprite's place in a feature's look: where (feature heights from its anchor), how big, how it moves. */
export interface PaintPart {
  sprite: string
  at?: [number, number]
  size?: number
  flip?: boolean
  /** A part can have its own palette when it uses a different material, such as surf around a ship. */
  colors?: [string, string, string]
  spin?: number
  /** Project a spinning part onto the ground with this ratio of vertical to horizontal scale. */
  spinAspect?: number
  sway?: number
  frames?: string[]
  fps?: number
  fly?: number
  drift?: number
  count?: number
  /** A fire on it (plan 53): see PaintFlame. */
  flame?: PaintFlame
}

/** A fire on a sprite (plan 53: a bonfire's, a camp's): an animated flame drawn by the shader, lighting itself, where
 *  `at` says (the sprite's heights from its anchor; up is negative), `size` of its height tall, `sparks` rising. */
export interface PaintFlame {
  at?: [number, number]
  size: number
  sparks?: number
}

/** A scenery type's sprites, scattered on a jittered grid (spacing and heights in tiles). */
export interface PaintSceneryLayer {
  sprites: string[]
  spacing: number | [number, number]
  height: [number, number]
  keep: number
  /** Fixed landmarks can anchor to a tile or to the center of a connected painted area. */
  placement?: 'tile' | 'region'
  jitter?: number
  sway?: number
  clear?: boolean
  /** Organic sprites (mountains, hills, trees): their foot fades into the ground over this part of their height, its
   *  edge noisy (plan 49). */
  fade?: number
  /** A fire on each of its sprites (plan 53: bonfires). */
  flame?: PaintFlame
  /** The densities it shows at (plan 56, sprites a tile): from (and below the second, when given). */
  density?: [number] | [number, number]
}

/** How a type is drawn in a style (its JSON's `art`; see docs/concepts/map-painter-art.md). */
export interface PaintArt {
  // terrain
  patches?: number
  grid_edges?: boolean
  /** Turf has an inked fringe against bare ground on an overhead map. */
  edge?: 'turf'
  surface?: 'meadow' | 'sand' | 'earth' | 'rock' | 'snow'
  /** One-based floor atlas sample and its width in map tiles. */
  floor?: { sample: number; span: number }
  patterns?: { kind: string; color: 'a' | 'b' | 'c'; scale: number; density: number; size: number; strength: number }[]
  fluid?: boolean
  /** A liquid's look: ocean (waves with the wind), lake (calm ripples), lava. */
  liquid?: 'ocean' | 'lake' | 'lava'
  depth?: number
  waves?: number
  // routes
  look?: string
  width?: number
  wobble?: number
  // boundaries (plan 49): look, height and thickness (tiles), gaps (ruined), sprites at the corners and gates; rivers
  // fall over it (plan 50; false: they pass through a gap)
  thickness?: number
  gaps?: number
  falls?: boolean
  barrier?: 'wall' | 'door' | 'window'
  /** Slopes (plan 51): how far their foot reaches out from their edge (tiles). */
  run?: number
  corner?: { sprite: string; height: number }
  gate?: { sprite: string; height: number }
  // scenery
  layers?: PaintSceneryLayer[]
  /** Named densities (plan 56, sprites a tile): each name from its density on (Village, Town, City), the Density tray's
   *  hint. */
  densities?: [number, string][]
  /** How many sprites a tile at its own density (plan 56; default: its layers' own counts). */
  per_tile?: number
  /** Its sprites stay this far (tiles) inside the painted area's outer edges (castles: inside their walls). */
  inset?: number
  night?: { fireflies?: number }
  // effects (and scenery layers)
  particles?: PaintParticle[]
  toggleable?: boolean
  light?: { radius: number; intensity: number; height: number }
  emission?: { radius: number; intensity: number; height: number; color: 0 | 1 | 2 }
  occlusion?: { height: number; radius: number }
  // features
  height?: number
  /** Plan-view width divided by height for art fitted to a measured footprint. */
  aspect?: number
  overhead?: boolean
  variants?: PaintPart[][]
  /** Local-map cutaway. A wall's lower height or a feature's replacement sprite, measured in tiles. */
  short?: { height: number; sprite?: string; canopy_opacity?: number }
}

export interface PaintType {
  key: string
  kind: PaintKind
  layer: PaintLayer
  category: string
  name: string
  roles: [string, string, string]
  colors: [string, string, string]
  size?: number
  /** The themes it belongs to (plan 72: its own, else its category's; resolved by the server). None: every theme. */
  themes?: string[]
  map_kinds?: MapKind[]
  /** Saved brush retained for older paintings and the eyedropper. */
  picker?: boolean
  art: PaintArt
  /** Art fields to replace on local maps while keeping this brush's key and palette. */
  local_art?: PaintArt
}

export type PaintMaterials = Partial<Record<
  'ground' | 'flooring' | 'terrain_edges' | 'routes' | 'boundaries' | 'water' | 'lava' | 'lava_river' | 'river' | 'waterfall' | 'flame' | 'particles' | 'light_road' | 'barrier' | 'lighting',
  { look: string; params?: Record<string, number> }
>>

export interface PaintStyleSummary {
  key: string
  name: string
  description: string
  wip: boolean
  map_kind: MapKind
}

export interface PaintedSprite {
  size: [number, number]
  anchor: [number, number]
  fade?: number
  /** The three brush colors that the original painting was matched to. */
  colors: [string, string, string]
  /** Transparent art and an RGB mask with one channel per brush color. */
  image: string
  roles: string
  normal?: string
  /** Lit windows. Center and radius are fractions of the image dimensions. */
  windows?: [number, number, number][]
}

/** A map painting style (GET /map-painter/{style}): its settings, types and sprites. */
export interface PaintPack {
  style: { key: string; name: string; map_kind?: MapKind; strict_plan?: boolean; ink: string; light: string; paper_grain: number; sprite_px: number; feature_px: number; mirror_sprites?: boolean; materials?: PaintMaterials }
  /** Scenery categories' `per_tile`: the most sprites a tile (plan 56: the Density tray's 100%; default 100). */
  categories: { key: string; name: string; layer: PaintLayer; per_tile?: number; themes?: string[] }[]
  /** The painter's themes, in order (plan 72: map_painter/themes.json; the first is the default). */
  themes?: { key: string; name: string }[]
  types: PaintType[]
  sprites: Record<string, string>
  painted_sprites?: Record<string, PaintedSprite>
  /** Tileable material light in RGB. Red meadow, green earth, blue rock. */
  ground_detail?: string
  floor_finishes?: string
  floor_relief?: string
  version: string
}

export interface LocationMap {
  location: { id: number; name: string | null }
  version: number
  /** Map px. */
  size: [number, number]
  grid: MapGrid
  highlight?: [number, number][] | null
  /** Where no picture covers the map (#rrggbb). */
  background: string
  /** The map's layers, bottom first, and the one this is (its pictures, with those showing through; its things). */
  layers: MapLayer[]
  layer: string
  links: MapLink[]
  paths: MapPath[]
  regions: MapRegion[]
  labels?: MapLabel[]
  /** Mobile tokens the viewer sees (maps/MapTokens.tsx). */
  tokens?: MapToken[]
  /** What tiles cost to move into (plan 59; the shown layer's; players: tiles they know): "c,r" → 1.5 to 10, or "x"
   *  blocked; any other tile costs 1. */
  moves?: Record<string, MoveCost>
  /** Plan 62 (the shown layer's; players: tiles they know): tiles' ground heights ("c,r" → map units), walls (blocked
   *  edges "c,r,d" on the tile that keeps them), and this kind of map's movement rules. */
  elevation?: Record<string, number>
  walls?: string[]
  /** The DM's operable doors on the active layer. */
  doors?: { edge: [number, number, number]; open: boolean }[]
  /** Effects on the active layer, shown as edit controls to the DM. */
  effect_markers?: { tile: [number, number]; name: string; light: boolean; on: boolean; toggleable: boolean }[]
  light_markers?: PaintLight[]
  movement?: MovementRules
  /** Plans 66, 67: the map's tactical map settings (its look, its height scale). */
  tactical?: TacticalMap
  /** Plan 75 (the DM's): the map editor's Undo and Redo. */
  undo?: UndoStack
  // DM: the pictures, every fog layer (per member group), the groups to paint for
  images?: MapImage[]
  fog: { enabled: boolean; layers?: Record<string, string>; states?: string | null }
  groups?: { id: number; key: string | null; name: string }[]
  // players: one composed picture for their fog
  image?: { url: string } | null
  /** The map painter (plan 47): the whole map's settings, and the layer's painting (with those showing through). */
  painter?: PainterSettings
  paint?: MapPaint | null
  /** The hour and the weather over the map (plan 48). */
  ambience?: MapAmbience
}

/** A map weather as maps get it (plan 87: its kind, at the map's height and above it). */
export interface MapWeatherView { id: number; name: string; kind?: WeatherKind; near?: EfxLayer; fore: EfxLayer }

/** A map's daytime and weather (plan 48). */
export interface MapAmbience {
  /** 0..24. */
  hour: number
  /** One of the Saga's map weathers (EFX), with its effects at the map's height (near, plan 87) and above it (fore)
   *  (null: none). */
  weather: MapWeatherView | null
}

/** A map's layer: a floor, the cave under the forest... (its pictures, tokens, links, paths, regions, labels). */
export interface MapLayer {
  id: string
  name: string
  /** Where it has no picture, the layers under it show. */
  see_through: boolean
}

export type MapTokenKind = 'character' | 'item' | 'group' | 'custom'

/** A mobile token on a tile: drawn for this viewer (a character or item they can't see: no name, no icon). */
export interface MapToken {
  id: string
  kind: MapTokenKind
  tile: [number, number]
  /** How many tiles it covers (1 to 10). */
  size: number
  name: string | null
  icon: { url: string; face: { x: number; y: number; size: number } | null; fill?: string | null } | null
  /** Its border: its player's colour (several: white; none: black), a group's colour. */
  color: string
  style: TokenStyle
  /** Plan 59: its border (style, colour, width), as its display template draws it. */
  border?: Border
  /** Characters: the values their template places on and around the token. */
  values?: DisplayValue[]
  /** Players and viewers, on a map Set of the live Stage (plan 58): whether they may drag it now. */
  movable?: boolean
  /** The DM: its resource; others: a character they can see (its sheet). */
  ref?: number | null
  // DM only
  visibility?: Visibility
  file_id?: number | null
  /** Who moves it besides the DM, and when (plan 58). */
  move_by?: TokenMoveBy
  move_when?: TokenMoveWhen
  // Plan 62: movement
  /** Its size category (the rules' index and key), height and the elevation its size ignores. */
  size_index?: number
  size_key?: string
  height?: number
  ignore?: number
  /** How far its walking goes up or down in one step (its size's, plan 63). */
  walk?: number
  /** How far above its ground it is (map units); others move through it freely. */
  elevation?: number
  unblocking?: boolean
  /** Plan 64: its group's colour (its first group's; none: in no group): the minimap's dot. */
  group_color?: string | null
  /** The ones the viewer may plan with (the DM: all): its speeds by mode (null: none), its enemies (token ids). */
  speeds?: Partial<Record<MoveMode, number | null>>
  enemies?: string[]
}

/** Who moves a token besides the DM (plan 58): nobody, every player, its players (a character's, an item's owners),
 * everyone who sees it (viewers too); and when: always, or on its character's turn. */
export type TokenMoveBy = 'dm' | 'players' | 'owners' | 'anyone'
export type TokenMoveWhen = 'always' | 'turn'

/** A ping: a member pointing at a tile of a map Set (live, a few seconds). */
export interface PingMessage {
  type: 'ping'
  stage_id: number
  set_id: number
  location_id: number
  tile: [number, number]
  member_id: number
  name: string
  color: string
}

/** The DM dragging a token on a map Set (plan 39): where it would land (null: the drag ended, or it's hidden from
 * you there), and where it was. Nothing is saved: the drop moves it. */
export interface TokenDragMessage {
  type: 'token_drag'
  stage_id: number
  set_id: number
  location_id: number
  token: string
  tile: [number, number] | null
  origin: [number, number] | null
  member_id: number
  /** The end of a drag that moved it (the map follows): else put back, a cancel, or hidden from you there. */
  dropped: boolean
}

/** A move being planned (plan 59): its route from the token (null: no plan any more, or hidden from you). */
export interface TokenRouteMessage {
  type: 'token_route'
  stage_id: number
  set_id: number
  location_id: number
  token: string
  origin: [number, number] | null
  path: [number, number][] | null
  member_id: number
  /** The move was made (not planned any more): the token goes along the route. */
  moved?: boolean
}

/** What a tile costs to move into besides the usual 1 (plan 59; plan 60: 1.5 to 10 by halves), or "x" (blocked). */
export type MoveCost = number | 'x'

/** What map Sets hear live: pings, token drags and planned moves. */
/** Plan 67: an action ran on a character this screen sees (a map's auto camera goes to its token). */
export interface ActionFocusMessage { type: 'action_focus'; resource_id: number }
export type MapMessage = PingMessage | TokenDragMessage | TokenRouteMessage | ActionFocusMessage

export interface UploadedFile {
  id: number
  url: string
  content_type: string
  size: number
  width: number
  height: number
  category: UploadCategory
}

export interface SetTypeInfo {
  key: string
  name: string
  uses_actors: boolean
  actor_kinds: string[]
  default_config: Record<string, unknown>
}

/** How map Sets draw the fog of war, built by the DM on the Locations page. */
export interface FogPreset {
  id: number
  name: string
  look: import('../maps/shader').FogLook
}

/** A variable (ruleset attribute) as a Saga template document holds it. */
export interface TemplateVariable {
  key: string
  name: string
  type: string
  view?: string[]
  edit?: string[]
  required?: boolean
  default?: unknown
  many?: boolean
  controllers?: boolean
  parent?: boolean
  ends?: boolean
  defeat?: boolean
  options?: string[]
  sortable?: boolean
  calc?: Calc | null
  category?: string
  of?: { type?: string; kind?: string }
  /** An archetype's variable: the level it comes at, and its changes at later levels. */
  level?: number
  by_level?: LevelChange[]
}

/** An archetype as a Saga template document holds it (its variables edited with kind "archetype"). */
export interface TemplateArchetype extends Partial<ArchetypeRules> {
  key: string; name: string; category: string; description: string; max_level: number; variables: TemplateVariable[]
}
/** Plan 99: a template file's parts, and what an import does with each. */
export type TemplatePart = 'rules' | 'game' | 'display' | 'starting' | 'art'
export type PartMode = 'skip' | 'add' | 'replace'
/** A template file (format version 3): its parts apart. Older files are one flat document. Plan 110, `art`: the
 *  pictures of the rules' archetypes and themes, inside the file; added or skipped on import. */
export interface TemplateFile { format?: string; format_version?: number; key?: string; name?: string; version?: string; description?: string; parts?: Partial<Record<TemplatePart, unknown>> }
/** What an import reads (plan 104): a picked file, or a built-in template by its key. */
export type TemplateSource = { file: unknown } | { builtin: string }
export interface ImportPreview {
  name: string
  parts: TemplatePart[]
  summary: Partial<Record<TemplatePart, Record<string, number>>>
  modes: Record<TemplatePart, PartMode>
  /** Why these choices wouldn't work (null: they would). */
  problem: string | null
  /** Plan 121: the file's modules that go on with the import, because this Saga's characters have what they hold. */
  modules_on?: string[]
}

export interface TemplateType {
  name: string
  plural?: string
  attributes?: TemplateVariable[]
  overrides?: Record<string, { view?: string[]; edit?: string[] }>
  stage_display?: Record<string, string>
  sub_events?: string[]
  /** Character types (plan 40): player characters; new ones instanceable. */
  player?: boolean
  instanceable?: boolean
}

export interface StartingGroup { name: string; color: string; player_party: boolean; active: boolean; favorite: boolean }
export interface StartingTab { name: string; layout: string; turns: boolean }

/** A Saga template: what a Saga is built on (exported and imported as a JSON file). */
export interface SagaTemplateDoc {
  format?: string
  format_version?: number
  key?: string
  name: string
  version?: string
  description?: string
  /** Plan 121: its modules (Template › Modules) and the packs it reads. */
  modules?: TemplateModule[]
  packs?: string[]
  kinds: Record<string, { attributes?: TemplateVariable[]; types: Record<string, TemplateType>; lists?: VariableList[]; categories?: VariableCategory[] }>
  /** Variables every group of characters has (edited with kind "group"). */
  group_attributes?: TemplateVariable[]
  /** Rules: actions on characters, items and groups (Template › Actions). */
  actions?: ActionDef[]
  /** Plan 76: conditions (Template › Conditions), and how modified values round. */
  conditions?: ConditionDef[]
  rounding?: 'down' | 'nearest' | 'up'
  /** Archetypes (Template › Archetypes): their categories, and the archetypes with their variables by level. */
  archetype_categories?: ArchetypeCategory[]
  archetypes?: TemplateArchetype[]
  /** Plan 100: the choices of character creation (Template › Creation). */
  creation?: Creation
  /** Plan 109: themes players pick from (Template › Guidance). */
  guidance?: Guidance
  starting?: {
    groups?: StartingGroup[]
    turn_order?: string | null
    actors_tabs?: StartingTab[]
    /** The Dice roller Sets' roll types (stage/sets/dice/types.ts: RollType); none: d4 to d100. */
    dice_rolls?: import('../stage/sets/dice/types').RollType[]
  }
  display_templates?: unknown[]
  fog_presets?: unknown[]
  /** In files only (plan 41): the Saga's EFX environments and Stages (their Sets' settings). */
  environments?: unknown[]
  stages?: unknown[]
}

/** Plan 94: what a new location's map starts with (its Saga template's `maps`; the app's where it's silent). */
export interface NewMapLooks {
  grid: GridLook & { top: boolean; terrain: GridTerrainLook }
  tactical: TacticalMap
}

export interface SagaTemplateView {
  template: SagaTemplateDoc
  /** Plan 62: the movement rules as they apply (the defaults filled in). */
  movement?: Record<MapKind, MovementRules>
  /** Plan 94: new maps' grid looks and tactical look. */
  maps?: NewMapLooks
  /** The Saga has its own copy (every Saga since plan 41; before, a Saga read the built-in one until changed). */
  own_copy: boolean
  /** Resources per kind and type. */
  usage: Record<string, Record<string, number>>
  /** Characters per archetype. */
  archetype_usage?: Record<string, number>
  kinds: string[]
  new_types: string[]
  display_templates: number
  fog_presets: number
  /** What else goes with an export (plan 41). */
  environments?: number
  stages?: number
  groups?: number
  /** Plan 110: its archetypes' and themes' pictures (an export's art part): how many, their size. */
  pictures?: { count: number; bytes: number }
}
/** An import's result: what it added (in numbers), and the file's pictures left out (plan 110), each with why. */
export type TemplateImportResult = SagaTemplateView & { added: Record<string, number>; skipped_pictures?: { key: string; reason: string }[]; modules_on?: string[] }

/** A document's page: a text (title and text) or a picture (and its title). */
export interface DocumentPage {
  id: string
  kind: 'text' | 'image'
  /** Pages before plan 88: their title (now a text page's titles are its Markdown headings). */
  title: string
  /** Markdown (plan 88): headings, emphasis, lists, quotes; citations `@[Name](id)`. */
  text?: string
  image?: ImageValue
}

/** A member's bookmark in a document (plan 88): a passage of a text page, or a region of a picture page (0..1). */
export interface Bookmark {
  id: number
  page_id: string
  kind: 'text' | 'region'
  anchor: { quote: string; prefix: string; suffix: string } | { x: number; y: number; w: number; h: number }
  note: string
  member_id: number
  member_name: string | null
  color: string | null
  mine: boolean
  created_at: string | null
}

// -- Lore: relationships, events, eras ------------------------------------------------------

/** A relationship type: predefined (ref is its key) or a member group's own (ref "c12"). */
export interface RelationshipType {
  ref: string
  id: number | null
  group_id: number | null
  label: string
  inverse: string
  directed: boolean
  from_kinds: string[]
  to_kinds: string[]
  predefined: boolean
}

/** One end of a relationship, as this member sees it (hidden: a resource they can't see). */
export interface Endpoint {
  id: number | null
  hidden: boolean
  kind: string | null
  type: string | null
  name: string | null
  icon: string | null
  /** The icon is the picture's face crop (no icon of its own). */
  face?: Face | null
  /** The colour behind the picture's transparent parts. */
  fill?: string | null
}

export interface Relationship {
  id: number
  group_id: number
  group_name: string | null
  from: Endpoint
  to: Endpoint
  type: RelationshipType
  note: string
  /** Dates (null: always). */
  start: number | null
  end: number | null
  /** The event it started at (its relationship sub-event), if this member sees it. */
  event_id: number | null
  created_by: { member_id: number | null; role: 'admin' | 'player' }
  created_at: string | null
  editable: boolean
  /** Plan 88: made by a document (its main subject: "subject"; a citation in it: "cited"); never edited by hand. */
  system?: 'subject' | 'cited' | null
  /** Admins: the relationship it was revealed from; whether its event was made for it. */
  source_id?: number | null
  owns_event?: boolean
}

export interface RelationshipBody {
  group_id?: number
  from_id?: number
  to_id?: number
  /** A type's ref, or a new type. */
  type?: string | { label: string; inverse?: string; directed?: boolean }
  note?: string
  start?: number | null
  end?: number | null
  event_id?: number | null
}

export interface GraphNode {
  id: string
  resource_id: number | null
  kind: string | null
  type: string | null
  name: string | null
  icon: string | null
  face?: Face | null
  /** The colour behind the picture's transparent parts. */
  fill?: string | null
  hidden: boolean
  /** One of the resources the query started from. */
  start: boolean
  /** The location map: the node's cluster (its parent place's node id). */
  group?: string | null
  /** Its own colour (plan 62: a character group's). */
  color?: string
}

export interface GraphEdge {
  id: string
  relationship_id: number | null
  from: string
  to: string
  label: string
  inverse: string
  directed: boolean
  /** A ruleset reference (a location's parent, an inventory), not a relationship. */
  reference: boolean
  /** Its own colour (plan 62: allies green, enemies red). */
  color?: string
  group_id: number | null
  created_role: 'admin' | 'player' | null
  note: string
  start: number | null
  end: number | null
  type_ref: string | null
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
  groups?: number[]
}

export interface GraphQuery {
  mode: 'all' | 'characters' | 'around' | 'set'
  ids?: number[]
  hops?: number
  groups?: number[]
  kinds?: string[]
  types?: string[]
  creator?: 'admins' | 'players' | number | null
  at?: number | null
  references?: boolean
}

/** A resource sub-event: what happened to one resource in an event. */
export interface SubEvent {
  id: number
  resource: Endpoint
  what: string
  note: string
  position: number
}

/** An event as the timeline and its page show it. */
export interface EventView extends Resource {
  date: number | null
  /** When it ends, if it's a period (never before its date). */
  end: number | null
  created_by: number | null
  sub_events: SubEvent[]
  relationships: Relationship[]
}

export interface Era {
  id: number
  name: string
  start: number
  end: number | null
  color: string
  note: string
  visibility?: Visibility
}

export interface Timeline {
  events: EventView[]
  eras: Era[]
}

export type LabelPin = 'pin' | 'dot' | 'star' | 'flag' | 'diamond' | 'none'

/** A marker on a location's map: a pin and a text (beside or above it), maybe shown only on click. */
export interface MapLabel {
  id: string
  text: string
  /** Map px. */
  point: [number, number]
  pin: LabelPin
  side: 'above' | 'left' | 'right'
  size: 'small' | 'medium' | 'large'
  color: string
  on_click: boolean
  visibility?: Visibility
}
