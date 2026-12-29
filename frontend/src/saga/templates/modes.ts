/** Display modes, their regions and what can show in each: mirrors backend/sagacraft/domain/display.py. */
import type {
  AttributeDef, BarShape, BlockKind, DiscreteIcon, DisplayModeKey, DisplayStyle, ElementColor, IconLogic, NumberColor, Region, Ruleset, SheetLookSettings,
  TemplateConfig, TemplateElement, ValueShown, ViewKey, ViewRegions,
} from '../../api/types'

export const CARD_MODES = ['face', 'full', 'none'] as const
export const SHEET_MODES = ['informative'] as const
export const SHEET_MODE = 'informative' as const
/** Plan 116: a character's standee on an Actors Scene: its values over the scene's status bar. */
export const STANDEE_MODE = 'standee' as const

export const MODE_LABELS: Record<DisplayModeKey, string> = {
  face: 'Face', full: 'Full', none: 'None', standee: 'Standee', informative: 'Sheet', token: 'Token',
}

const CARD_REGIONS: Region[] = ['top', 'bottom', 'hover_left', 'hover_right', 'hover_bottom']
export const REGIONS: Record<DisplayModeKey, Region[]> = {
  face: CARD_REGIONS,
  full: CARD_REGIONS,
  none: CARD_REGIONS,
  standee: ['bottom', 'hover_over'],
  informative: ['header', 'body'],
  token: ['token', 'hover_over', 'hover_top', 'hover_left', 'hover_right', 'hover_bottom'],
}

export const REGION_LABELS: Record<Region, string> = {
  top: 'Top', bottom: 'Bottom', hover_left: 'Hover left', hover_right: 'Hover right', hover_bottom: 'Hover bottom',
  header: 'Header', body: 'Page body', token: 'On the token', hover_top: 'Hover top',
  hover_over: 'Hover over',
}

export const REGION_HINTS: Partial<Record<Region, string>> = {
  top: 'The band on top of the card (one element).',
  bottom: 'The card itself.',
  hover_left: 'A tray on the left, while the pointer is on it.',
  hover_right: 'A tray on the right, while the pointer is on it.',
  hover_bottom: 'A tray under it, while the pointer is on it.',
  header: 'By the picture, bigger: it stays while the pages change (on paper, on the first page).',
  body: 'The pages. A page break starts a new one; a title names what follows, and its page; a block draws the values between its start and its end together; more than fits a page moves to the next.',
  token: 'On the token itself (a bar under it, a number on it).',
  hover_top: 'Above the token, while the pointer is on it.',
  hover_over: 'Over the token itself, while the pointer is on it.',
}

/** A region's hint in a mode that uses it another way. */
export const MODE_REGION_HINTS: Partial<Record<DisplayModeKey, Partial<Record<Region, string>>>> = {
  standee: {
    bottom: 'Over the scene’s status bar, under the standee.',
    hover_over: 'A panel that grows up from the status bar, over the standee, while the pointer is on it.',
  },
}
export const regionHint = (mode: DisplayModeKey, region: Region) => MODE_REGION_HINTS[mode]?.[region] ?? REGION_HINTS[region]

/** How many elements a region holds (others: any number). */
export const REGION_LIMITS: Partial<Record<Region, number>> = { top: 1, header: 12 }

// "@category" shows the character's type (plan 40: the types took over the categories; the key stays)
export const SYSTEM_ELEMENTS: [string, string][] = [['@name', 'Name'], ['@category', 'Type'], ['@group', 'Group']]

/** A character's conditions (plan 76): icons, names or a list, placed like any value. */
export const CONDITIONS = '@conditions'

/** A ruleset's system elements: the fixed ones, a character's conditions, then its archetypes (all; one category's:
 *  "Class" shows "Warrior 4"). */
export function systemElements(ruleset: Ruleset, kind = 'character'): [string, string][] {
  if (kind !== 'character') return SYSTEM_ELEMENTS
  const withConditions: [string, string][] = [...SYSTEM_ELEMENTS, [CONDITIONS, 'Conditions']]
  if (!(ruleset.archetypes || []).length) return withConditions
  return [...withConditions, ['@archetypes', 'Archetypes'],
    ...(ruleset.archetype_categories || []).map((c): [string, string] => [`@archetypes:${c.key}`, c.name])]
}

/** The sheet body's special elements, any number of each (their keys end in ":<n>"). */
export const BREAK = '@break'
export const TITLE = '@title'
/** Plan 118: a block draws the values between its start and its end together. It also ends at a title, a page break,
 * the next block's start or the body's end. */
export const BLOCK = '@block'
export const BLOCK_END = '@end'
export const SPECIALS: [string, string][] = [[TITLE, 'Title'], [BREAK, 'Page break'], [BLOCK, 'Block start'], [BLOCK_END, 'Block end']]
const SPECIAL_STYLES: Record<string, DisplayStyle> = { [TITLE]: 'title', [BREAK]: 'break', [BLOCK]: 'block', [BLOCK_END]: 'end' }
export const BLOCK_KINDS: [BlockKind, string, string][] = [
  ['stat', 'Stat', 'Its first value big, the others small under it. Stat blocks that follow each other stand in a row.'],
  ['table', 'Table', 'Its values as compact rows, in the page’s columns.'],
  ['box', 'Box', 'Its values in a frame.'],
]
/** Which elements of a list are inside a block (between a block start and what ends it). */
export function insideBlocks(list: TemplateElement[]): boolean[] {
  let open = false
  return list.map((e) => {
    const special = specialOf(e.key)
    if (special === BLOCK) { open = true; return false }
    if (special) { open = false; return false }
    return open
  })
}
export const specialOf = (key: string) => SPECIALS.find(([k]) => key === k || key.startsWith(`${k}:`))?.[0]
/** An element's key without the "#<n>" that tells a repeated one apart (an archetypes element may be in a view twice). */
export const plainKey = (key: string) => key.split('#', 1)[0]
export const isArchetypes = (key: string) => plainKey(key) === '@archetypes' || plainKey(key).startsWith('@archetypes:')
/** The key a new element takes in a view: its own, or for one that can repeat, the next free one. */
export function freeKey(key: string, used: Set<string>): string {
  const special = specialOf(key)
  if (!special && !used.has(key)) return key
  for (let n = special ? 1 : 2; ; n += 1) {
    const next = special ? `${special}:${n}` : `${plainKey(key)}#${n}`
    if (!used.has(next)) return next
  }
}

export const STYLE_LABELS: Record<DisplayStyle, string> = {
  bar: 'Bar', number: 'Number', discrete: 'Discrete', text: 'Text', icons: 'Icons', names: 'Names', list: 'List',
  break: 'New page', title: 'Title', block: 'Block start', end: 'Block end',
}

/** The sheet's look: each setting's default (the server's SHEET_LOOK). */
export const SHEET_LOOK: SheetLookSettings = {
  columns: 2, density: 'normal', values: 'stacked', page_size: 'm', header_picture: 'face', header_columns: 2,
  title_size: 'm', title_line: true, title_color: 'theme', list_layout: 'cards', list_detail: 'summary', print_detail: 'full',
  paper: 'a4', margin: 'normal', ink_saver: true,
}
export const BAR_SHAPES: [BarShape, string][] = [['round', 'Round'], ['rounded', 'Rounded'], ['flat', 'Flat']]
export const VALUE_SHOWN: [ValueShown, string][] = [['none', 'None'], ['current_max', 'Current / Max'], ['percent', 'Percentage']]
export const ICONS: [DiscreteIcon, string][] = [
  ['balls', '● Balls'], ['hearts', '♥ Hearts'], ['diamonds', '◆ Diamonds'], ['squares', '■ Squares'], ['stars', '★ Stars'], ['bars', '▮ Bars'],
]
export const LOGICS: [IconLogic, string][] = [['precise', 'Precise'], ['full_variant', 'Full variant'], ['soft_variant', 'Soft variant']]
export const LOGIC_HINTS: Record<IconLogic, string> = {
  precise: 'Even breakpoints around the icons: an icon goes when the value drops to its breakpoint (4 icons: 0, 25, 50, 75, 100 %; 3 icons at 75 %).',
  full_variant: "Like Precise, but each breakpoint between the icons moves a little, differently for each character, so players can't work the value out.",
  soft_variant: "Like Full variant, but the breakpoint at half stays put (4 icons: 50 % never moves), for systems where half matters. With an odd number of icons no breakpoint falls at half: it's Full variant.",
}
export const ICON_COUNT = { min: 1, max: 10 }
export const ICON_GAP = { min: 0, max: 50 }
/** Player: the token colour (its player's; several players: white; none: black). */
export const COLORS: [ElementColor, string][] = [['theme', 'Theme'], ['group', 'Group'], ['template', 'Template'], ['player', 'Player']]
export const NUMBER_COLORS: [NumberColor, string][] = [['contrast', 'Contrast'], ['theme', 'Theme'], ['black', 'Black'], ['white', 'White']]

export const ELEMENT_DEFAULTS: Omit<TemplateElement, 'key' | 'style'> = {
  bar: 'round', gradient: false, value_shown: 'current_max', icon: 'balls', icons: 4, icon_gap: 5, logic: 'full_variant',
  hide_full: false, color: 'theme', number_color: 'theme', show_label: true,
}

/** Colors offered for groups and templates (any color can be typed too). */
export const PALETTE = ['#6cc9e0', '#e2604f', '#52c06e', '#e2b742', '#b48cf2', '#f08cc0', '#f0a35e', '#8fa3b8']

export const isCardMode = (mode: DisplayModeKey) => (CARD_MODES as readonly string[]).includes(mode)
/** Cards, the standee and the token show counters and numbers only (calculated values are numbers). */
export const isSmallMode = (mode: DisplayModeKey) => isCardMode(mode) || mode === 'token' || mode === STANDEE_MODE

/** Can this value show in this mode? Cards: counters and numbers; sheets: all but the name and the picture. */
export function applies(mode: DisplayModeKey, attr: AttributeDef): boolean {
  if (isSmallMode(mode)) return attr.type === 'counter' || attr.type === 'number' || attr.type === 'calculated'
  return attr.type !== 'image' && attr.key !== 'name'
}

/** The value styles an element can take. */
export function stylesFor(attr: AttributeDef | undefined, key?: string, mode?: DisplayModeKey): DisplayStyle[] {
  if (key === CONDITIONS) return ['icons', 'names', 'list']
  if (key && specialOf(key)) return [SPECIAL_STYLES[specialOf(key)!]]
  if (key && isArchetypes(key)) return mode === SHEET_MODE ? ['text', 'list'] : ['text']
  if (!attr) return ['text']
  if (attr.type === 'counter') return ['bar', 'number', 'discrete']
  if (attr.type === 'number' || attr.type === 'calculated') return ['number']
  return ['text']
}

/** The values a kind can show in a mode, across its types, in ruleset order. */
export function modeAttributes(ruleset: Ruleset, mode: DisplayModeKey, kind = 'character'): AttributeDef[] {
  const seen = new Map<string, AttributeDef>()
  for (const type of Object.values(ruleset.kinds[kind]?.types || {})) {
    for (const attr of type.attributes) if (applies(mode, attr) && !seen.has(attr.key)) seen.set(attr.key, attr)
  }
  if (kind === 'character') { // archetypes' variables (a character has them with the archetype)
    for (const a of ruleset.archetypes || []) for (const attr of a.variables) if (applies(mode, attr) && !seen.has(attr.key)) seen.set(attr.key, attr)
  }
  return [...seen.values()]
}

/** One view's regions in a template (every region of the mode, possibly empty). */
export function viewRegions(config: TemplateConfig, mode: DisplayModeKey, view: ViewKey): Record<Region, TemplateElement[]> {
  // A mode a template doesn't have: the server's default (the token: the name on top; the standee: what the face card
  // shows, its top band's element then the card's)
  const face = config.modes?.face?.[view]
  const stored: ViewRegions = config.modes?.[mode]?.[view]
    ?? (mode === 'token' && !config.modes?.token ? { hover_top: [{ key: '@name', style: 'text', ...ELEMENT_DEFAULTS }] }
      : mode === STANDEE_MODE && !config.modes?.standee ? { bottom: [...(face?.top ?? []), ...(face?.bottom ?? [])] } : {})
  // Every element with all its settings (one saved before a setting existed: that setting's default)
  return Object.fromEntries(REGIONS[mode].map((r) => [r, (stored[r] ?? []).map((e) => ({ ...ELEMENT_DEFAULTS, ...e }))])) as Record<Region, TemplateElement[]>
}

export const newElement = (key: string, attr?: AttributeDef): TemplateElement => ({
  key, style: stylesFor(attr, key)[0], ...ELEMENT_DEFAULTS, ...(specialOf(key) === TITLE ? { text: '' } : specialOf(key) === BLOCK ? { text: '', block: 'stat' as BlockKind } : {}),
})

/** Black or white, whichever reads better on a color. */
export function contrastOn(color: string): string {
  const hex = color.replace('#', '')
  if (hex.length !== 6) return '#fff'
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.55 ? '#111' : '#fff'
}
