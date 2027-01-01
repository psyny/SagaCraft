/**
 * Plan 116: a standee, the way the Standee layout draws a character: its main picture standing on the scene's bottom
 * as a cutout (no frame, no fill: the scene shows around it and through its transparent parts), and its values over
 * the scene's status bar. A character standing as one of the app's silhouettes gets that one.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { apiUrl } from '../../../api/client'
import man from '../../../assets/standee-man.webp'
import woman from '../../../assets/standee-woman.webp'
import { pickWidth, sizedUrl } from '../../../components/sizedUrl'
import { ownerStyle } from '../../../components/ownerColor'
import { nameOutlineShadow } from '../../../color/theory'
import { AttributeRow } from './CreatureCard'
import { MarkSlots } from '../../../saga/sheet/SheetValue'
import { cardAttributes } from './layout'
import type { Card, CardAttribute } from './types'

const measured = new Map<string, number>()
const fileOf = (url: string) => url.split('?')[0]

/**
 * The cards with their pictures' proportions: a picture saved without them (the server sends `ratio: null`) is
 * measured here once it loads, and the scene is laid out again.
 */
/** The app's silhouettes, by name. */
export const SILHOUETTES = { man, woman }

export function useStandeeRatios(cards: Card[]): Card[] {
  const [, setLoaded] = useState(0)
  const missing = cards.filter((c) => c.standee && !c.standee.ratio && c.picture?.url && !measured.has(fileOf(c.picture.url))).map((c) => c.picture!.url)
  const wanted = missing.map(fileOf).join('|')
  useEffect(() => {
    let alive = true
    for (const url of missing) {
      const img = new Image()
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) return
        measured.set(fileOf(url), img.naturalWidth / img.naturalHeight)
        if (alive) setLoaded((n) => n + 1)
      }
      img.src = apiUrl(sizedUrl(url, 240))
    }
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])
  return cards.map((c) => {
    const known = c.standee && !c.standee.ratio && c.picture?.url ? measured.get(fileOf(c.picture.url)) : undefined
    return known && c.standee ? { ...c, standee: { ...c.standee, ratio: known } } : c
  })
}

/** The side a standee's picture looks to after its flip; `wanted` null: as it was drawn. */
export const standeeFlip = (card: Card, wanted: 'left' | 'right' | null) => wanted !== null && (card.standee?.facing ?? 'right') !== wanted

/**
 * The cutout, in a box of what shows of it (`width` × `height`): the picture is `cut` px taller than the box, its
 * bottom under the scene. Highlighted: a ray of light falls on it from the top of the scene (`sceneHeight` above its feet).
 */
export function StandeeFigure({ card, width, height, cut = 0, flip = false, highlighted = false, sceneHeight }: {
  card: Card; width: number; height: number; cut?: number; flip?: boolean; highlighted?: boolean; sceneHeight?: number
}) {
  const own = card.picture?.url
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio
  const src = own ? apiUrl(sizedUrl(own, pickWidth(width, ratio))) : SILHOUETTES[card.standee?.silhouette ?? 'man']
  return (
    <>
      {highlighted && <div className="standee-ray" style={{ height: sceneHeight ?? height * 1.4 }} aria-hidden />}
      <div className="standee-clip">
        <img className={`standee-pic ${own ? '' : 'silhouette'} ${highlighted ? 'lit' : ''} ${card.defeated ? 'defeated' : ''}`} src={src} alt="" draggable={false}
          style={{ width, height: height + cut, transform: flip ? 'scaleX(-1)' : undefined }} />
      </div>
    </>
  )
}

/** Its values (the display template's Standee mode: one list), under it: the name, then the rest as on a card. */
export function StandeeInfo({ card, admin, current = false, onAttrClick }: {
  card: Card; admin: boolean; current?: boolean; onAttrClick?: (attr: CardAttribute, element: HTMLElement) => void
}) {
  const groupColor = card.color ? ({ '--group': card.color } as CSSProperties) : undefined
  return (
    <div className={`standee-values ${current ? 'current-turn' : ''} ${card.hidden ? 'ghost' : ''}`} style={{ ...groupColor, ...ownerStyle(card.frame) }}>
      {current && <span className="standee-turn" aria-label="Current turn">Turn</span>}
      <MarkSlots values={cardAttributes(card)}>{cardAttributes(card).map((attr) => attr.key === '@name' ? (
        <div key={attr.key} className="standee-name"
          // A coloured name is outlined, outside its letters, in its colour half the scale darker or brighter
          style={attr.color ? { color: attr.color, textShadow: nameOutlineShadow(attr.color) } : undefined}
          title={admin && card.player_name !== card.name ? `Players see: ${card.player_name ?? '???'}` : card.name ?? undefined}>
          {card.name ?? <span className="muted">???</span>}{card.defeated ? ' ☠' : ''}
        </div>
      ) : (
        <AttributeRow key={attr.key} attr={attr} admin={admin} onClick={onAttrClick} />
      ))}</MarkSlots>
      {card.hidden && <span className="hidden-badge inline">Hidden</span>}
      {card.inactive && <span className="hidden-badge inline plain">Inactive</span>}
    </div>
  )
}
