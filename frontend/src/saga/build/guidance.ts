/**
 * Guidance while building (plan 109): the theme a character follows (the template's `guidance`), which options fit
 * it and why, and what its plan takes next. Nothing here decides what's allowed: the server checks every build and
 * fills one from a plan (backend domain/guidance.take_plan).
 */
import type { ArchetypeDef, BuildCheck, CharacterBuild, GuidanceTheme, Ruleset } from '../../api/types'

export const themesOf = (ruleset: Ruleset): GuidanceTheme[] => ruleset.guidance?.themes ?? []
export const themeOf = (ruleset: Ruleset, build: CharacterBuild): GuidanceTheme | null =>
  themesOf(ruleset).find((t) => t.key === build.theme) ?? null

/** A tag's name as the template words it (else the tag itself, capitalised). */
export function tagName(ruleset: Ruleset, tag: string): string {
  return ruleset.guidance?.tags.find((t) => t.key === tag)?.name ?? tag.charAt(0).toUpperCase() + tag.slice(1)
}

export interface Fit {
  /** In the theme's plan: its step there (its note says why). */
  planned: GuidanceTheme['plan'][number] | null
  /** The weights of the tags it shares with the theme, added up. */
  score: number
  /** Those tags, heaviest first. */
  tags: string[]
}

/** How an archetype fits a theme: by its place in the plan and the tags they share. */
export function fitOf(theme: GuidanceTheme | null, archetype: ArchetypeDef | undefined): Fit {
  if (!theme || !archetype) return { planned: null, score: 0, tags: [] }
  const tags = (archetype.tags ?? []).filter((t) => theme.tags[t]).sort((a, b) => theme.tags[b] - theme.tags[a])
  return { planned: theme.plan.find((s) => s.key === archetype.key) ?? null, score: tags.reduce((n, t) => n + theme.tags[t], 0), tags }
}

/** Options in the order a theme reads them: its plan's first (in the plan's order), then by how well they fit. */
export function byFit<T extends { key: string }>(options: T[], theme: GuidanceTheme | null, byKey: Map<string, ArchetypeDef>): T[] {
  if (!theme) return options
  const place = (key: string) => { const i = theme.plan.findIndex((s) => s.key === key); return i < 0 ? Infinity : i }
  return options.map((option, i) => ({ option, i, fit: fitOf(theme, byKey.get(option.key)) }))
    .sort((a, b) => place(a.option.key) - place(b.option.key) || b.fit.score - a.fit.score || a.i - b.i).map((x) => x.option)
}

/** The plan's steps a build hasn't reached (the archetype missing, or under the step's level). */
export function planLeft(theme: GuidanceTheme, check: BuildCheck): GuidanceTheme['plan'] {
  const have = new Map(check.archetypes.map((a) => [a.key, a.level]))
  return theme.plan.filter((step) => (have.get(step.key) ?? 0) < step.level)
}

/** A build's scores set to the theme's (the way of generating them stays; one is picked when there's none). */
export function withThemeScores(build: CharacterBuild, theme: GuidanceTheme, ruleset: Ruleset): CharacterBuild {
  const scores = ruleset.creation?.scores
  if (!scores || !Object.keys(theme.scores).length) return build
  const method = build.scores?.method ?? (scores.methods.find((m) => m.kind === 'array' || m.kind === 'points') ?? scores.methods.find((m) => m.kind === 'manual'))?.key
  if (!method) return build
  return { ...build, scores: { ...(build.scores ?? {}), method, values: { ...theme.scores } } }
}
