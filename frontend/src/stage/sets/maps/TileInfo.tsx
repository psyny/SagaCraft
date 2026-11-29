/**
 * A tile's info (plan 66): what a double-click on a tile with Select shows on the tactical map. What it costs to move
 * into (its own cost, then active temporary effects on it), its ground's height, its walls. Only what the viewer's map
 * has (players get their known tiles' costs, heights and walls, and the regions they see). More can go here later.
 */
import type { LocationMap } from '../../../api/types'
import { tileKey, type Tile } from '../../../maps/geometry'
import { directions } from '../../../maps/painter/data'

export interface TileFact { label: string; value: string }

const times = (n: number) => `×${Math.round(n * 100) / 100}`

/** Pure: a tile's facts, in order. */
export function tileFacts(map: Pick<LocationMap, 'grid' | 'moves' | 'elevation' | 'walls' | 'regions'>, tile: Tile, dm: boolean): TileFact[] {
  const key = tileKey(tile)
  const cost = (map.moves ?? {})[key] as number | 'x' | undefined
  const facts: TileFact[] = []
  facts.push({
    label: 'Movement',
    value: cost === 'x' ? 'Blocked' : cost === undefined || cost === 1 ? 'Normal' : cost === 2 ? 'Double (×2)' : `${times(cost)} (difficult)`,
  })
  for (const r of map.regions ?? []) {
    if (!r.move_cost || !r.tiles.some((t) => tileKey(t) === key)) continue
    const on = r.move_on !== false
    if (!on && !dm) continue
    facts.push({ label: r.name || 'Effect', value: `${times(r.move_cost)}${on ? '' : ' (off)'}` })
  }
  const unit = map.grid.unit || 'units'
  const height = (map.elevation ?? {})[key] ?? 0
  facts.push({ label: 'Ground', value: height ? `${height > 0 ? '+' : ''}${height} ${unit}` : `Level (0 ${unit})` })
  const sides = (map.walls ?? []).filter((w) => {
    const [c, r, d] = w.split(',').map(Number)
    if (c === tile[0] && r === tile[1]) return true
    const step = directions(map.grid, r)[d]
    return Boolean(step) && c + step[0] === tile[0] && r + step[1] === tile[1]
  }).length
  if (sides) facts.push({ label: 'Walls', value: `${sides} ${sides === 1 ? 'side' : 'sides'}` })
  return facts
}

export default function TileInfo({ map, tile, dm }: { map: LocationMap; tile: Tile; dm: boolean }) {
  return (
    <div className="tile-info">
      <div className="tile-info-head">This tile</div>
      <dl>
        {tileFacts(map, tile, dm).map((f, i) => (
          <div key={i} className="tile-info-row"><dt>{f.label}</dt><dd>{f.value}</dd></div>
        ))}
      </dl>
    </div>
  )
}
