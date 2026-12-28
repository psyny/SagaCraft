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

/** Plan 113: is a character of this type built with the template's creation (some templates build only players')? */
export const builtType = (ruleset: Ruleset, type: string | null | undefined) =>
  hasCreation(ruleset) && (!ruleset.creation?.types || (type != null && ruleset.creation.types.includes(type)))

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

/** A way of generating scores, said for someone who never built a character. */
export function methodWords(method: ScoreMethod): string {
  if (method.kind === 'array') return `A fixed set of numbers (${[...method.values].sort((a, b) => b - a).join(', ')}): you decide which score gets which. Balanced, nothing to work out.`
  if (method.kind === 'points') return `Every score starts at ${method.min}; you raise them with ${method.budget} points, up to ${method.max}. Full control.`
  if (method.kind === 'roll') return `The app rolls ${rollWords(method)} for each score${method.sets > 1 ? `, ${method.sets} times over: you keep the set you like` : ''}. Luck decides: it can come out great, or not.`
  return `The DM types each score (from ${method.min} to ${method.max}).`
}

/** The first words of an archetype's rules, plain (no Markdown), for its row: what it is before it's opened
 *  (nothing when its rules open on a stat block, a table or a heading). */
export function excerpt(text: string | undefined, most = 170): string {
  if (/^\s*(\*\*|\||#)/.test(text ?? '')) return '' // it opens on a stat block or a table: nothing to preview
  const plain = (text ?? '').replace(/\*\*[^*]+\.\*\*/g, ' ').replace(/[*_#>`|]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim()
  if (plain.length <= most) return plain
  const cut = plain.slice(0, most)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most - 30))}…`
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

/**
 * The categories chosen in one step, last (skills): the ones the template gives picks of on its own and that
 * archetypes (a class, a background) give picks of too. What the character gets from one changes what's worth taking
 * from the other, so they're chosen together, once everything that gives them is. Read from the template, not from
 * the character: the steps keep their order while it's built. The one more kinds of things give picks of comes
 * later (skills, from a class and a background, after ability increases, from a class).
 */
export function sharedCategories(ruleset: Ruleset): string[] {
  const category = new Map((ruleset.archetypes ?? []).map((a) => [a.key, a.category]))
  /** The one category a choice draws from (null: several, or tags). */
  const of = (slot: { from: { categories: string[]; tags: string[]; keys: string[] } }): string | null => {
    const found = new Set([...slot.from.categories, ...slot.from.keys.map((key) => category.get(key) ?? '?')])
    return found.size === 1 && !slot.from.tags.length ? [...found][0] : null
  }
  const own = (ruleset.creation?.slots ?? []).map(of).filter((c): c is string => c !== null)
  const givers = new Map<string, Set<string>>() // category chosen → the categories of what gives picks of it
  for (const a of ruleset.archetypes ?? []) {
    for (const slot of a.slots ?? []) {
      const c = of(slot)
      if (c) givers.set(c, (givers.get(c) ?? new Set()).add(a.category))
    }
  }
  return [...new Set(own)].filter((c) => givers.has(c)).sort((a, b) => givers.get(a)!.size - givers.get(b)!.size)
}

/** The shared category a slot open on a character belongs to (all its options are of it), if any. */
export function sharedCategoryOf(slot: OpenSlot, shared: string[], category: (key: string) => string | undefined): string | null {
  if (!slot.options.length) return null
  const first = category(slot.options[0].key)
  return first && shared.includes(first) && slot.options.every((o) => category(o.key) === first) ? first : null
}
