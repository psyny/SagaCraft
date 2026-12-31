/**
 * What the symbols of a sigil mean (plan 138): the server's definitions, asked once per visit. A sigil is read with
 * them: what it is made of (its essences), what it is for (its intents), how far it reaches and how it spreads.
 */
import { request } from '../api/client'
import type { SigilSpell } from './frame'

export interface SigilSymbol { name: string; description: string }
export type SymbolKind = 'essence' | 'intent' | 'reach' | 'flow'
export type SigilSymbols = Record<SymbolKind, SigilSymbol[]>

const KINDS: SymbolKind[] = ['essence', 'intent', 'reach', 'flow']
let asked: Promise<SigilSymbols | null> | null = null

/** The definitions, or null when the server has none to give (the sigil is then read by its words alone). */
export function sigilSymbols(): Promise<SigilSymbols | null> {
  if (!asked) {
    asked = request<Partial<SigilSymbols>>('/api/spellbooks/symbols')
      .then((found) => (KINDS.every((kind) => Array.isArray(found?.[kind])) ? (found as SigilSymbols) : null))
      .catch(() => { asked = null; return null })
  }
  return asked
}

/** For tests: ask again. */
export function forgetSigilSymbols() { asked = null }

/** A definition without its own name in front ("Fire represents flames, heat" → "flames, heat"). */
export function meaning(symbol: SigilSymbol): string {
  const { name, description } = symbol
  for (const start of [`${name} represents `, `${name} `]) {
    if (description.startsWith(start)) return description.slice(start.length)
  }
  return description
}

export interface LegendRow { label: string; name: string; meaning: string }

/** A sigil's legend: one row per symbol drawn, in the order they are read (made of, for, reach, flow). */
export function legend(spell: SigilSpell, symbols: SigilSymbols): LegendRow[] {
  const p = spell.sigil_params as { essence_top?: unknown; intent_top?: unknown; reach?: unknown; flow?: unknown }
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : value ? [String(value)] : [])
  const rows: LegendRow[] = []
  const add = (kind: SymbolKind, label: string, names: string[]) => {
    for (const name of names) {
      const symbol = symbols[kind].find((s) => s.name.toLowerCase() === name.toLowerCase())
      if (symbol) rows.push({ label, name: symbol.name, meaning: meaning(symbol) })
    }
  }
  add('essence', 'Made of', list(p.essence_top))
  add('intent', 'For', list(p.intent_top))
  add('reach', 'Reach', list(p.reach))
  add('flow', 'Flow', list(p.flow))
  return rows
}
