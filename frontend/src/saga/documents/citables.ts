/**
 * What a document can cite (plan 88): the characters, locations and documents this member sees, loaded once per Saga
 * and page (again after a change), and how they rank for what was typed after @.
 */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import type { Resource, Ruleset } from '../../api/types'
import { iconOf } from '../../components/ResourceIcon'

export type CitableKind = 'character' | 'location' | 'document'
export const CITABLE_KINDS: CitableKind[] = ['character', 'location', 'document']

export interface Citable { id: number; name: string; kind: CitableKind; /** A player character (shown green; other characters red). */ player: boolean; icon: string | null }

const loaded = new Map<number, Promise<Citable[]>>()
const listeners = new Set<() => void>()

export function citableOf(resource: Resource, ruleset: Ruleset | null): Citable {
  const kind = resource.kind as CitableKind
  const attrs = ruleset?.kinds[resource.kind]?.types[resource.type]?.attributes
  return { id: resource.id, name: resource.name || '???', kind, icon: iconOf(resource, attrs)?.url ?? null,
    player: kind === 'character' && Boolean(ruleset?.kinds.character?.types[resource.type]?.player) }
}

function load(sagaId: number, ruleset: Ruleset | null): Promise<Citable[]> {
  const known = loaded.get(sagaId)
  if (known) return known
  const made = Promise.all(CITABLE_KINDS.map((k) => api.resources(sagaId, k)))
    .then((lists) => lists.flat().map((r) => citableOf(r, ruleset)))
    .catch(() => { loaded.delete(sagaId); return [] as Citable[] })
  loaded.set(sagaId, made)
  return made
}

/** Something citable changed (a document made or renamed): loaded again the next time. */
export function citablesChanged(sagaId: number) {
  loaded.delete(sagaId)
  listeners.forEach((l) => l())
}

export function useCitables(sagaId: number, ruleset: Ruleset | null): Citable[] {
  const [list, setList] = useState<Citable[]>([])
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    listeners.add(bump)
    return () => { listeners.delete(bump) }
  }, [])
  useEffect(() => {
    let alive = true
    void load(sagaId, ruleset).then((l) => { if (alive) setList(l) })
    return () => { alive = false }
  }, [sagaId, ruleset, version])
  return list
}

/** Pure: the best matches for what was typed: names starting with it, then a word starting with it, then containing
 *  it; shorter names first among equals. */
export function rankCitables(list: Citable[], query: string, limit = 3, exclude: number[] = []): Citable[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const score = (c: Citable) => {
    const name = c.name.toLowerCase()
    if (name.startsWith(q)) return 0
    if (name.split(/\s+/).some((w) => w.startsWith(q))) return 1
    return name.includes(q) ? 2 : -1
  }
  return list
    .filter((c) => !exclude.includes(c.id))
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.c.name.length - b.c.name.length || a.c.name.localeCompare(b.c.name))
    .slice(0, limit)
    .map((x) => x.c)
}
