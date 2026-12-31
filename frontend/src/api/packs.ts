import { request } from './client'
import type { ArchetypeDef, Ruleset } from './types'

/** Plan 121: a pack's archetypes come once per version (the answer is kept by the browser), not with every ruleset. */
const loaded = new Map<string, Promise<Map<string, ArchetypeDef>>>()

function pack(key: string, version: string): Promise<Map<string, ArchetypeDef>> {
  const id = `${key}@${version}`
  let found = loaded.get(id)
  if (!found) {
    found = request<{ entries: ArchetypeDef[] }>(`/api/packs/${encodeURIComponent(key)}?v=${encodeURIComponent(version)}`)
      .then((answer) => new Map(answer.entries.map((entry) => [entry.key, entry])))
    found.catch(() => loaded.delete(id))
    loaded.set(id, found)
  }
  return found
}

/** A ruleset with its packs' archetypes filled in (the server sends them as `{key, pack}`). */
export async function withPacks(ruleset: Ruleset): Promise<Ruleset> {
  const used = (ruleset.packs ?? []).filter((p) => p.count > 0)
  if (!used.length || !ruleset.archetypes) return ruleset
  const packs = new Map(await Promise.all(used.map(async (p) => [p.key, await pack(p.key, p.version)] as const)))
  const archetypes = ruleset.archetypes
    .map((a) => (a.pack && a.name === undefined ? packs.get(a.pack)?.get(a.key) : a))
    .filter((a): a is ArchetypeDef => Boolean(a))
  return { ...ruleset, archetypes }
}
