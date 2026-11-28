/**
 * The map Set's minimap (plan 64): a small picture of the whole map, as this viewer sees it (players: their fog, their
 * composed picture and painting; the DM: all of it), drawn offscreen by the map's own renderer (maps/download.ts
 * `mapPicture`, without the grid nor labels) and cached.
 *
 * - The cache is in memory, by what the picture shows: the location and layer, the pictures (their files, not their
 *   signed URLs, which change with every save), the painting, the fog, the no-map colour, the painter's settings and
 *   the hour. Tokens aren't in it (they're dots drawn over it, live), so moving one never redraws the picture.
 * - One picture is made at a time (each takes a WebGL context for a moment); a changed map keeps showing its last
 *   picture until the new one is ready, made a moment after the changes stop (a fog stroke, a painting).
 * - At most a few pictures are kept (object URLs, freed when dropped).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LocationMap } from '../api/types'
import { mapPicture } from './download'

/** The picture's long side (px): sharp at the minimap's size on a 2× screen. */
export const MINIMAP_SIDE = 480
const KEEP = 12
const SETTLE_MS = 900

const cache = new Map<string, string>()
let queue: Promise<unknown> = Promise.resolve()

/** Pure: a short hash of a string (FNV-1a, 32 bits, base 36). */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/** Pure: what the minimap's picture depends on, as a key (not the tokens; the players' picture by its path, not its
 *  signed and versioned address). */
export function minimapKey(map: LocationMap): string {
  const pictures = map.images ? map.images.map((i) => [i.file_id, i.x, i.y, i.scale, i.rotation ?? 0, i.flip_x, i.flip_y, i.hidden])
    : map.image?.url.split('?')[0] ?? null
  const look = JSON.stringify([map.size, pictures, map.paint ?? null, map.fog.enabled ? map.fog.states ?? null : null,
    map.background, map.painter ?? null, map.ambience?.hour ?? 12, map.regions?.map((r) => [r.tiles, r.show, r.fill, r.color, r.opacity]) ?? [],
    map.paths.map((p) => [p.tiles, p.color, p.shown ?? null])])
  return `${map.location.id}:${map.layer}:${hash(look)}`
}

function remember(key: string, url: string) {
  cache.set(key, url)
  while (cache.size > KEEP) {
    const [old, oldUrl] = cache.entries().next().value as [string, string]
    cache.delete(old)
    URL.revokeObjectURL(oldUrl)
  }
}

/** The minimap's picture for a map (made in turn, cached). */
export function minimapPicture(map: LocationMap, key = minimapKey(map)): Promise<string> {
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  const job = queue.then(async () => {
    const again = cache.get(key)
    if (again) return again
    const plain = { ...map, tokens: [], links: [], labels: [], highlight: null }
    const canvas = await mapPicture(plain, MINIMAP_SIDE, false, 60000)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No picture'))), 'image/png'))
    const url = URL.createObjectURL(blob)
    remember(key, url)
    return url
  })
  queue = job.catch(() => undefined)
  return job
}

/** The minimap's picture while it's shown: the cached one at once, else the last one until the new one is made. */
export function useMinimap(map: LocationMap | null, on: boolean): string | null {
  const key = useMemo(() => (map && on ? minimapKey(map) : null), [map, on])
  const [url, setUrl] = useState<string | null>(() => (key ? cache.get(key) ?? null : null))
  const latest = useRef(map)
  latest.current = map
  useEffect(() => {
    if (!key || !latest.current) return
    const cached = cache.get(key)
    if (cached) { setUrl(cached); return }
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (!latest.current) return
      minimapPicture(latest.current, key).then((u) => { if (!cancelled) setUrl(u) }).catch(() => undefined)
    }, url ? SETTLE_MS : 0) // the first one at once; a changed map once it settles
    return () => { cancelled = true; window.clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return key ? url : null
}
