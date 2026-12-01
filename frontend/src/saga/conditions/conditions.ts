/** Conditions (plan 76): small helpers the chips, the grid and the review share. */
import { useEffect, useRef } from 'react'
import type { ConditionChip, ConditionDef, Ruleset } from '../../api/types'

const CHANGED = 'sagacraft:conditions'

/** Conditions changed (put on, taken off, adjusted): what shows them outside a Stage (a sheet) loads again. */
export function conditionsChanged(): void {
  window.dispatchEvent(new Event(CHANGED))
}

export function useConditionsChanged(listener: () => void): void {
  const latest = useRef(listener)
  latest.current = listener
  useEffect(() => {
    const on = () => latest.current()
    window.addEventListener(CHANGED, on)
    return () => window.removeEventListener(CHANGED, on)
  }, [])
}

/** A condition's background when it has none of its own (plan 91): its colour, dark (as the server's). */
export function backgroundOf(color: string): string {
  const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  if (!/^#[0-9a-f]{6}$/i.test(color)) return '#362b48'
  const [c, d] = [hex(color), hex('#120f16')]
  return `#${c.map((v, i) => Math.round(v * 0.26 + d[i] * 0.74).toString(16).padStart(2, '0')).join('')}`
}

/** A letter's colour on a background: light on dark ones (as conditions always were), dark on light ones. */
export function letterColor(background: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return '#ece6da'
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? '#15121a' : '#ece6da'
}

/** What draws a condition's icon: its look (an old one: its letter, on its colour's dark). */
export interface IconLook { icon: string; color: string; icon_kind?: 'letter' | 'shape'; shape?: string | null; background?: string; hidden?: boolean }

export function lookOf(chip: IconLook): { shape: string | null; color: string; background: string; letter: string } {
  const background = chip.background || backgroundOf(chip.color)
  return { shape: chip.icon_kind === 'shape' ? chip.shape ?? null : null, color: chip.color, background, letter: letterColor(background) }
}

/** A chip's badge: its level (a condition with levels), else the time it has left (rounds or turns). */
export function badgeOf(chip: ConditionChip): string | null {
  if (chip.levels > 1) return String(chip.level)
  if (chip.rounds !== null && chip.rounds !== undefined) return String(chip.rounds)
  if (chip.turns !== null && chip.turns !== undefined) return String(chip.turns)
  return null
}

/** How long it lasts, in words ("2 rounds left", "until Thorin's next turn starts", "until taken off"). */
export function timeOf(chip: ConditionChip): string {
  const parts: string[] = []
  if (chip.rounds !== null && chip.rounds !== undefined) parts.push(`${chip.rounds} round${chip.rounds === 1 ? '' : 's'} left`)
  if (chip.turns !== null && chip.turns !== undefined) parts.push(`${chip.turns} turn${chip.turns === 1 ? '' : 's'} left`)
  if (chip.until) parts.push(`until ${chip.source ? `${chip.source}'s` : 'its source’s'} next turn ${chip.until === 'start' ? 'starts' : 'ends'}`)
  if (chip.fight) parts.push('until the fight ends')
  return parts.join(' · ') || 'until taken off'
}

/** The name of a characters' variable ("hp" → "HP"), from any character type of the template. */
export function variableName(ruleset: Ruleset | null | undefined, key: string | undefined): string {
  if (!key) return ''
  for (const type of Object.values(ruleset?.kinds.character?.types ?? {})) {
    const found = type.attributes.find((a) => a.key === key)
    if (found) return found.name
  }
  return key
}

/** Characters' numbers and counters (what modifiers and changes act on): [key, name, type]. */
export function numberVariables(ruleset: Ruleset | null | undefined): [string, string, string][] {
  const seen = new Map<string, [string, string, string]>()
  for (const type of Object.values(ruleset?.kinds.character?.types ?? {})) {
    for (const a of type.attributes) if ((a.type === 'number' || a.type === 'counter') && !seen.has(a.key)) seen.set(a.key, [a.key, a.name, a.type])
  }
  return [...seen.values()]
}

const RECENT = (sagaId: number) => `sagacraft.conditions.recent.${sagaId}`

/** The DM's recently applied conditions (keys, newest first): the grid shows them first. */
export function recentConditions(sagaId: number): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT(sagaId)) ?? '[]')
    return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

export function rememberCondition(sagaId: number, key: string): void {
  try {
    const list = [key, ...recentConditions(sagaId).filter((k) => k !== key)].slice(0, 12)
    window.localStorage.setItem(RECENT(sagaId), JSON.stringify(list))
  } catch {
    /* private mode: no memory */
  }
}

/** The template's conditions, the recent ones first, then by name; filtered by a search. */
export function sortedConditions(defs: ConditionDef[], recent: string[], search: string): ConditionDef[] {
  const q = search.trim().toLowerCase()
  const rank = (d: ConditionDef) => {
    const i = recent.indexOf(d.key)
    return i < 0 ? recent.length : i
  }
  return defs
    .filter((d) => !q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}
