/**
 * How the Saga template's actions are organized and linked (plan 146). Pure.
 *
 * - What an action is like (its `kind`) sections every list of actions: the Template's cards, a character's window,
 *   the pickers.
 * - What makes what run: an action triggers others (its "Then" lines), and an action may say it runs after others
 *   (`after`). Both are one link here, "this makes that run": the chain's graph and the loop check read it. The
 *   server refuses a change that would loop (domain/actions.py `loop_through`: keep the two the same).
 */
import type { ActionDef } from '../api/types'

export type ActionKind = NonNullable<ActionDef['kind']>

/** The sections' order: what is used most at the table first, bookkeeping last. */
export const KIND_ORDER: ActionKind[] = ['common', 'ability', 'spell', 'system']
export const KIND_TITLES: Record<ActionKind, string> = { common: 'Common', ability: 'Abilities', spell: 'Spells', system: 'System' }
export const KIND_HINTS: Record<ActionKind, string> = {
  common: 'What everyone does: rests, initiative',
  ability: 'What an archetype brings',
  spell: 'Ways to cast',
  system: 'Bookkeeping other actions and the turns run',
}

export const kindOf = (action: { kind?: string | null }): ActionKind =>
  (KIND_ORDER as string[]).includes(action.kind ?? '') ? (action.kind as ActionKind) : 'common'

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })

/** Actions in sections by what they are like, each in alphabetical order; empty sections are left out. */
export function sections<T extends { name: string; kind?: string | null }>(actions: T[]): { kind: ActionKind; title: string; actions: T[] }[] {
  return KIND_ORDER
    .map((kind) => ({ kind, title: KIND_TITLES[kind], actions: actions.filter((a) => kindOf(a) === kind).sort(byName) }))
    .filter((section) => section.actions.length > 0)
}

type Linked = Pick<ActionDef, 'key' | 'triggers'> & { after?: string[] }

export interface ChainLink {
  from: string
  to: string
  /** `trigger`: a "Then" line of `from`; `after`: `to` says it runs after `from`. */
  how: 'trigger' | 'after'
}

/** Every "this makes that run" of the template: triggers first, then what runs after. */
export function links(actions: Linked[]): ChainLink[] {
  const known = new Set(actions.map((a) => a.key))
  const out: ChainLink[] = []
  const add = (link: ChainLink) => {
    if (known.has(link.from) && known.has(link.to) && !out.some((l) => l.from === link.from && l.to === link.to && l.how === link.how)) out.push(link)
  }
  for (const a of actions) for (const t of a.triggers) add({ from: a.key, to: t.action, how: 'trigger' })
  for (const a of actions) for (const followed of a.after ?? []) add({ from: followed, to: a.key, how: 'after' })
  return out
}

function reach(all: ChainLink[], start: string, forward: boolean): Map<string, number> {
  const steps = new Map<string, number>()
  let edge = [start]
  for (let depth = 1; edge.length; depth += 1) {
    const next: string[] = []
    for (const at of edge) {
      for (const link of all) {
        const [here, there] = forward ? [link.from, link.to] : [link.to, link.from]
        if (here === at && there !== start && !steps.has(there)) {
          steps.set(there, depth)
          next.push(there)
        }
      }
    }
    edge = next
  }
  return steps
}

/** Would `from` making `to` run end with an action running itself? (`to` already reaches `from`, or they're one.) */
export function wouldLoop(actions: Linked[], from: string, to: string): boolean {
  return from === to || reach(links(actions), to, true).has(from)
}

/** A loop this action is part of: the keys from it back to it (null: none). */
export function loopThrough(actions: Linked[], key: string): string[] | null {
  const all = links(actions)
  const seen = new Set<string>()
  const stack: [string, string[]][] = [[key, [key]]]
  while (stack.length) {
    const [at, path] = stack.pop()!
    for (const link of all) {
      if (link.from !== at) continue
      if (link.to === key) return [...path, key]
      if (!seen.has(link.to)) {
        seen.add(link.to)
        stack.push([link.to, [...path, link.to]])
      }
    }
  }
  return null
}

export interface ChainNode {
  key: string
  /** Its column: 0 the action itself, negative what leads to it (steps before), positive what it leads to. */
  column: number
  row: number
}

export interface Chain {
  nodes: ChainNode[]
  links: ChainLink[]
  columns: number[]
  /** The tallest column's rows. */
  rows: number
}

/** An action's chain: everything that ends up running it (to its left) and everything it ends up running (to its
 *  right), in columns by how many steps away. An action in a loop with it shows once, on the side it's nearest. */
export function chainOf(actions: (Linked & { name: string })[], key: string): Chain {
  const all = links(actions)
  const before = reach(all, key, false)
  const after = reach(all, key, true)
  const column = new Map<string, number>([[key, 0]])
  for (const [k, steps] of after) column.set(k, steps)
  for (const [k, steps] of before) if (!column.has(k) || steps < (column.get(k) ?? 0)) column.set(k, -steps)
  const names = new Map(actions.map((a) => [a.key, a.name]))
  const columns = [...new Set(column.values())].sort((a, b) => a - b)
  const nodes: ChainNode[] = []
  let rows = 1
  for (const c of columns) {
    const keys = [...column].filter(([, at]) => at === c).map(([k]) => k)
      .sort((a, b) => (names.get(a) ?? a).localeCompare(names.get(b) ?? b, undefined, { sensitivity: 'base', numeric: true }))
    keys.forEach((k, row) => nodes.push({ key: k, column: c, row }))
    rows = Math.max(rows, keys.length)
  }
  return { nodes, links: all.filter((l) => column.has(l.from) && column.has(l.to)), columns, rows }
}
