/**
 * Building a character (plan 100): its picks by choice, its generated scores and the archetypes given by hand. The
 * server works a build out (backend domain/build.py: what it gives, what's left to choose, what isn't allowed);
 * these helpers only change the build the editor holds and put its checked state in words.
 */
import type { ArchetypeDef, ArchetypeRequirement, BuildCheck, BuildPick, CharacterBuild, OpenSlot, Ruleset, ScoreMethod } from '../../api/types'

export const emptyBuild = (): CharacterBuild => ({ picks: {}, scores: null, manual: [] })

/** A build as the editor holds it (a saved one, or none yet). */
export const buildOf = (saved: CharacterBuild | null | undefined): CharacterBuild => ({
  picks: { ...(saved?.picks ?? {}) }, scores: saved?.scores ?? null, manual: [...(saved?.manual ?? [])],
  ...(saved?.theme ? { theme: saved.theme } : {}), ...(saved?.rolls ? { rolls: saved.rolls } : {}),
})

/** Does this template build characters (choices at creation, or generated scores)? */
export const hasCreation = (ruleset: Ruleset) => Boolean(ruleset.creation && (ruleset.creation.slots.length || ruleset.creation.scores))

/** A choice with one pick takes the place of what was picked (a class, a lineage); others add to it. */
export const replaces = (slot: OpenSlot) => slot.mode === 'count' && slot.budget === 1

/** A build with an option of a choice at a level (0: taken off). */
export function withPick(build: CharacterBuild, slot: OpenSlot, key: string, level: number): CharacterBuild {
  const mine = build.picks[slot.path] ?? []
  const others = replaces(slot) ? [] : mine.filter((p) => p.key !== key)
  const next: BuildPick[] = level > 0
    // In its place when it was there (its level changes), else last
    ? (mine.some((p) => p.key === key) && !replaces(slot) ? mine.map((p) => (p.key === key ? { key, level } : p)) : [...others, { key, level }])
    : mine.filter((p) => p.key !== key)
  const picks = { ...build.picks, [slot.path]: next }
  if (!next.length) delete picks[slot.path]
  return { ...build, picks }
}

/** A build with a generated score set (null: not yet), or another way of generating them (its scores start over). */
export function withScore(build: CharacterBuild, method: string, variable?: string, value?: number | null): CharacterBuild {
  const same = build.scores?.method === method
  const values = { ...(same ? build.scores!.values : {}) }
  if (variable !== undefined) {
    if (value === null || value === undefined || Number.isNaN(value)) delete values[variable]
    else values[variable] = value
  }
  return { ...build, scores: { method, values, ...(same && build.scores!.set !== undefined ? { set: build.scores!.set } : {}) } }
}

/** A build with one of its rolled sets picked (what was placed starts over). */
export const withScoreSet = (build: CharacterBuild, method: string, set: number): CharacterBuild => ({ ...build, scores: { method, values: {}, set } })

/** A rolled method in words: "4d6, keep the highest 3". */
export function rollWords(method: Extract<ScoreMethod, { kind: 'roll' }>): string {
  const dice = `${method.dice}d${method.sides}`
  return `${dice}${method.keep < method.dice ? `, keep the highest ${method.keep}` : ''}${method.add ? ` ${method.add > 0 ? '+' : '−'} ${Math.abs(method.add)}` : ''}`
}

/** A rolled score's dice, with which ones were dropped (the lowest, as many as weren't kept). */
export function rolledDice(score: { dice: number[]; kept: number[] }): { value: number; dropped: boolean }[] {
  const left = [...score.kept]
  return score.dice.map((value) => {
    const i = left.indexOf(value)
    if (i >= 0) left.splice(i, 1)
    return { value, dropped: i < 0 }
  })
}

/** A build with an archetype given by hand at a level (0: taken off). */
export function withManual(build: CharacterBuild, key: string, level: number): CharacterBuild {
  const rest = build.manual.filter((p) => p.key !== key)
  return { ...build, manual: level > 0 ? (build.manual.some((p) => p.key === key) ? build.manual.map((p) => (p.key === key ? { key, level } : p)) : [...rest, { key, level }]) : rest }
}

/** "2 of 3 points", "1 of 2", "done". */
export function slotProgress(slot: OpenSlot): string {
  const unit = slot.mode === 'points' ? ' points' : ''
  return `${slot.spent} of ${slot.budget}${unit}`
}

/** How a choice stands: something isn't allowed, something is left to choose, or it's done. */
export function slotState(slot: OpenSlot, check: BuildCheck): 'error' | 'todo' | 'done' {
  const mine = check.issues.filter((i) => i.path === slot.path)
  if (mine.some((i) => i.level === 'error')) return 'error'
  return mine.some((i) => i.level === 'todo') ? 'todo' : 'done'
}

/** What an archetype needs, in words ("Werewolf 5", "one of Rallying Howl, Dreadful Howl"), by the level it's needed from. */
export function requirementWords(requires: ArchetypeRequirement[] | undefined, byKey: Map<string, ArchetypeDef>, variables: Record<string, string>): { from: number; text: string }[] {
  const name = (key: string) => byKey.get(key)?.name ?? key
  return (requires ?? []).map((r) => ({
    from: r.from_level,
    text: r.kind === 'has' ? `${name(r.key)}${r.level > 1 ? ` ${r.level}` : ''}`
      : r.kind === 'any' ? `one of ${r.keys.map(name).join(', ')}`
        : `${variables[r.variable] ?? r.variable} ${r.at_least}`,
  }))
}

/** What buying a score costs (point buy), or undefined when it can't be bought. */
export const scoreCost = (method: ScoreMethod, value: number) => (method.kind === 'points' ? method.costs[String(value)] : undefined)

/** A value in short, for "what changes": 12, 7 / 10. */
export function shortNumber(value: unknown): string {
  if (value && typeof value === 'object' && 'max' in value) {
    const counter = value as { current?: number; max?: number }
    return `${counter.current ?? 0} / ${counter.max ?? 0}`
  }
  return value === null || value === undefined ? '—' : String(value)
}
