import type { SigilSpell } from '../../../spellbook/frame'

/** One use of an ability (backend set_types/ability_efx.py): who, what, and how long ago the server saw it. */
export interface AbilityUse {
  id: number
  age: number
  by: string | null
  player: string | null
  resource_id: number | null
  actor_ids: number[]
  color: string | null
  name: string
  note: string | null
  level: number | null
  spell: SigilSpell | null
}

export interface AbilityEfxContent {
  sigil: boolean
  animate: boolean
  particles: boolean
  names: boolean
  place: 'caster' | 'center'
  size: number
  film: number
  seconds: number
  uses: AbilityUse[]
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

export interface Box { left: number; top: number; width: number; height: number }

/** Pure: where a use shows inside the Set (its own pixels): over the caster's card when it's on the Stage and the
 * Set says so, else a square at the centre, `size` % of the smaller side. `card` is the card's box in the Set's pixels. */
export function placeOf(content: Pick<AbilityEfxContent, 'place' | 'size'>, width: number, height: number, card: Box | null): { box: Box; on: 'caster' | 'center' } {
  if (content.place === 'caster' && card && card.width > 8 && card.height > 8) return { box: card, on: 'caster' }
  const side = Math.max(40, (Math.min(width, height) * content.size) / 100)
  return { box: { left: (width - side) / 2, top: (height - side) / 2, width: side, height: side }, on: 'center' }
}
