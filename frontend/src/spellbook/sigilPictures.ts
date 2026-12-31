/**
 * Still pictures of sigils (plan 134): the small sigils of a list. One hidden sigil player draws them all, one after
 * the other, and each is kept for the visit: a list of hundreds of spells costs one frame, not one each (a browser
 * allows few WebGL canvases at once).
 */
import { listen, sigilUrl, tell, type SigilSpell } from './frame'
import { sigilVersion } from './SigilView'

/** The pictures are drawn at this size (twice what a list shows, for sharp screens). */
export const PICTURE_SIZE = 128
/** A picture shown large (a spell read whole, a paper sheet's entry): the largest the player draws. */
export const LARGE_PICTURE_SIZE = 512
const AT_ONCE = 2
const KEPT = 600

const kept = new Map<string, Promise<string | null>>()
const asked = new Map<number, (url: string | null) => void>()
const queue: (() => void)[] = []
let busy = 0
let next = 1
let player: Promise<Window | null> | null = null

/** The hidden player, started at the first picture asked for. */
function thePlayer(): Promise<Window | null> {
  if (!player) {
    player = sigilVersion().then((version) => new Promise<Window | null>((resolve) => {
      const frame = document.createElement('iframe')
      frame.setAttribute('sandbox', 'allow-scripts')
      frame.setAttribute('aria-hidden', 'true')
      frame.tabIndex = -1
      frame.title = 'Sigil pictures'
      Object.assign(frame.style, { position: 'fixed', left: '-10000px', top: '0', width: '64px', height: '64px', border: '0', opacity: '0', pointerEvents: 'none' })
      listen(() => frame.contentWindow, (message) => {
        if (message.type === 'sc.ready') tell(frame.contentWindow, { type: 'sc.boot', mode: 'sigil', state: {} })
        if (message.type === 'sc.player') resolve(frame.contentWindow)
        if (message.type === 'sc.picture') {
          const answer = asked.get(message.id)
          asked.delete(message.id)
          answer?.(message.url)
        }
      })
      frame.src = sigilUrl(version)
      document.body.appendChild(frame)
    })).catch(() => { player = null; return null })
  }
  return player
}

function turn() {
  while (busy < AT_ONCE && queue.length) {
    busy += 1
    queue.shift()!()
  }
}

/** A spell's sigil as a still picture (an image address), or null when it can't be drawn here. */
export function sigilPicture(spell: SigilSpell, level?: number, size: number = PICTURE_SIZE): Promise<string | null> {
  const at = level ?? spell.level
  const key = size === PICTURE_SIZE ? `${spell.id}:${at}` : `${spell.id}:${at}:${size}`
  const known = kept.get(key)
  if (known) return known
  const picture = new Promise<string | null>((resolve) => {
    queue.push(() => {
      thePlayer().then((frame) => {
        if (!frame) return resolve(null)
        const id = next++
        // A player that never answers (a browser without WebGL) doesn't hold the others back
        const late = window.setTimeout(() => { asked.delete(id); resolve(null) }, 15000)
        asked.set(id, (url) => { window.clearTimeout(late); resolve(url) })
        tell(frame, { type: 'sc.picture', id, spell, level: at, size })
      })
    })
    turn()
  })
  picture.then((url) => {
    busy -= 1
    if (!url) kept.delete(key) // asked again next time
    turn()
  })
  kept.set(key, picture)
  if (kept.size > KEPT) kept.delete(kept.keys().next().value as string)
  return picture
}

/** For tests: forget everything. */
export function forgetSigilPictures() {
  kept.clear(); asked.clear(); queue.length = 0; busy = 0; player = null
}
