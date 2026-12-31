import type { PlayEffect } from '../../../efx/actions/resolve'
import type { SigilSpell } from '../../../spellbook/frame'

/** What an action is like (the template's: backend domain/actions.KINDS). */
export type ActionKind = 'spell' | 'ability' | 'common' | 'system'
/** The kinds, in the order their settings are listed: name, and what is of that kind. */
export const KINDS: { key: ActionKind; name: string; hint: string }[] = [
  { key: 'spell', name: 'Spells', hint: 'A spell cast from a sheet, and the actions the template calls spell-like.' },
  { key: 'ability', name: 'Abilities', hint: 'What a class or a power brings: a maneuver, a rage, Arcane Recovery.' },
  { key: 'common', name: 'Common', hint: 'What everyone does: a rest, a Hit Point Die spent, initiative.' },
  { key: 'system', name: 'System', hint: 'Bookkeeping the rests and the turns run by themselves.' },
]

/** How one kind is shown (backend set_types/ability_efx.py). */
export interface KindSettings {
  mode: 'none' | 'caster' | 'full'
  /** They cascade: what has no sigil is 'simple', what has no effect attached is 'info'. */
  style: 'sigil' | 'simple' | 'info'
  animate: boolean
  particles: boolean
  names: boolean
  size: number
  film: number
  seconds: number
  /** Seconds a sigil takes to be drawn. */
  draw: number
}

/** One thing done: who, what, and how long ago the server saw it. */
export interface AbilityUse {
  id: number
  age: number
  kind: ActionKind
  by: string | null
  player: string | null
  resource_id: number | null
  actor_ids: number[]
  color: string | null
  name: string
  note: string | null
  level: number | null
  spell: SigilSpell | null
  /** Plan 141: the action effect attached to what was done (none: null), the colour of what was used, and who it
   *  plays on: each character with its cards on this Stage and the colours an effect may take. */
  effect?: number | null
  tint?: string | null
  targets?: { resource_id: number; actor_ids: number[]; player: string | null; group: string | null }[]
  /** Plan 145: it came from a group's action: where its kind shows on the character, it shows only on those here. */
  grouped?: boolean
}

export interface AbilityEfxContent {
  kinds: Record<ActionKind, KindSettings>
  uses: AbilityUse[]
  /** The action effects these uses play, by id. */
  effects?: Record<string, PlayEffect>
  /** The sigil player's version. */
  player: string
}

/** Uses older than this when first seen are history (a browser that just arrived): not played. */
export const FRESH = 8

/** Pure: the uses to play now, given the ones already seen. The first look takes only the fresh ones. */
export function toPlay(uses: AbilityUse[], seen: Set<number>, first: boolean): AbilityUse[] {
  return uses.filter((u) => !seen.has(u.id) && (!first || u.age < FRESH))
}

/** Pure: the words under a use ("Elara casts Fireball" needs the game's verb: "Elara: Fireball"). */
export function captionOf(use: AbilityUse): { who: string; what: string; level: string } {
  const own = use.spell?.level
  const higher = typeof use.level === 'number' && typeof own === 'number' && use.level > own
  return { who: use.by ?? '', what: use.name, level: higher ? `level ${use.level}` : '' }
}

/** Pure: the line under a name shown in words: a short note of its own (how it's used), else a spell's school. */
export function detailOf(use: AbilityUse): string {
  const note = (use.note ?? '').trim()
  if (note && note.length <= 60) return note
  return use.spell?.school ?? ''
}

/** Pure: how a use is shown, as its kind's style cascades: a sigil when it has one, else the action effect attached
 *  to it, else in words. */
export function styleOf(settings: KindSettings | null | undefined, use: AbilityUse | null, effects?: Record<string, PlayEffect>): 'sigil' | 'simple' | 'info' {
  if (!settings || !use) return 'info'
  if (settings.style === 'sigil' && use.spell) return 'sigil'
  if (settings.style !== 'info' && use.effect != null && effects?.[String(use.effect)]?.layers.length) return 'simple'
  return 'info'
}

/** Pure: true when this use is drawn as a sigil (its kind says so and it has one). */
export const drawsSigil = (settings: KindSettings | null | undefined, use: AbilityUse | null): boolean => styleOf(settings, use) === 'sigil'

export interface Box { left: number; top: number; width: number; height: number }

/** Pure: where a use shows inside the Set (its own pixels): over the caster's card when it's on the Stage and its
 * kind says so, else a square at the centre, `size` % of the smaller side. `card` is the card's box in the Set's pixels. */
export function placeOf(settings: Pick<KindSettings, 'mode' | 'size'>, width: number, height: number, card: Box | null): { box: Box; on: 'caster' | 'center' } {
  if (settings.mode === 'caster' && card && card.width > 8 && card.height > 8) return { box: card, on: 'caster' }
  const side = Math.max(40, (Math.min(width, height) * settings.size) / 100)
  return { box: { left: (width - side) / 2, top: (height - side) / 2, width: side, height: side }, on: 'center' }
}
