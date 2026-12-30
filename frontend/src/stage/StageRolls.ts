import { createContext, useContext } from 'react'

/**
 * Plan 112: the Stage's Dice roller, for what's shown on the Stage and isn't the roller (a character sheet): the
 * roll types it has, and its Set. null: no dice to roll here (no Dice roller, or you don't roll on it).
 */
export interface StageRolls {
  setId: number
  types: string[]
  /** The DM's Stage: runs a command and shows the Stage it answers with (plan 120: a roll asked from a sheet). */
  run?: (action: () => Promise<unknown>) => Promise<void>
}
export const StageRollsContext = createContext<StageRolls | null>(null)
export const useStageRolls = () => useContext(StageRollsContext)

/** Pure: a Stage's Dice roller as the context gives it (the first one this viewer may roll on). */
export function stageRollsOf(sets: { id: number; type: string; off?: boolean; content?: unknown }[], building: boolean): StageRolls | null {
  if (building) return null
  for (const set of sets) {
    const content = set.content as { can_roll?: boolean; roll_types?: { id: string }[] } | undefined
    if (set.type === 'dice' && !set.off && content?.can_roll !== false && content?.roll_types) {
      return { setId: set.id, types: content.roll_types.map((t) => t.id) }
    }
  }
  return null
}
