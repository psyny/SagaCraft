/**
 * The EFX page's map weather preview (plan 87): a small sample map of each kind (a world map seen from the front, a
 * local map seen from above) with a pond and a few trees, and what the weather falls onto there (maps/weather/
 * weatherSim.ts `WeatherSurface`): rain sprinkles on the crowns and ripples on the pond. The layer at the map's height
 * is drawn under the trees, the one above the map over them, as on a painted map.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EfxLayer } from '../../api/types'
import MapWeather, { useMapWeather } from '../../maps/weather/MapWeather'
import type { WeatherSurface } from '../../maps/weather/weatherSim'

/** A sample scene, in fractions of the preview's width (x, sizes) and height (y): a pond, trees (world: their foot,
 *  crown radius and top; local: their crown's middle and radius). */
interface Scene { ponds: { x: number; y: number; rx: number; ry: number }[]; trees: { x: number; y: number; r: number; top: number }[] }

const SCENES: Record<'world' | 'local', Scene> = {
  world: {
    ponds: [{ x: 0.24, y: 0.62, rx: 0.15, ry: 0.13 }],
    trees: [{ x: 0.55, y: 0.48, r: 0.05, top: 0.3 }, { x: 0.66, y: 0.58, r: 0.06, top: 0.34 }, { x: 0.78, y: 0.5, r: 0.045, top: 0.26 },
      { x: 0.6, y: 0.82, r: 0.065, top: 0.36 }, { x: 0.84, y: 0.8, r: 0.05, top: 0.3 }],
  },
  local: {
    ponds: [{ x: 0.25, y: 0.6, rx: 0.14, ry: 0.22 }],
    trees: [{ x: 0.58, y: 0.32, r: 0.08, top: 0.9 }, { x: 0.74, y: 0.58, r: 0.1, top: 1 }, { x: 0.56, y: 0.78, r: 0.07, top: 0.8 },
      { x: 0.88, y: 0.26, r: 0.06, top: 0.7 }],
  },
}

/** Pure: what the weather falls onto in a sample scene of w × h px (heights the sim's: a top `rise` px up the screen is
 *  at rise / 0.75). */
export function sampleSurface(kind: 'world' | 'local', w: number, h: number): WeatherSurface {
  const scene = SCENES[kind]
  return {
    at(x, y, things = true) {
      if (things) {
        for (const t of scene.trees) {
          const R = t.r * w, d = Math.hypot(x - t.x * w, y - t.y * h)
          if (d > R) continue
          if (kind === 'local') return { on: 'thing', z: t.top * 60 }
          const top = t.top * h
          return { on: 'thing', z: (Math.max(0, top - R) + Math.sqrt(R * R - d * d)) / 0.75 }
        }
      }
      const water = scene.ponds.some((p) => ((x - p.x * w) / (p.rx * w)) ** 2 + ((y - p.y * h) / (p.ry * h)) ** 2 <= 1)
      return { on: water ? 'water' : 'ground', z: 0 }
    },
    hidden(x, y) {
      if (kind === 'local') return false
      return scene.trees.some((t) => {
        const fy = t.y * h, top = t.top * h, R = t.r * w
        if (y >= fy) return false
        return ((x - t.x * w) / R) ** 2 + ((y - (fy - top / 2)) / (top / 2)) ** 2 <= 1
      })
    },
  }
}

/** A map weather over a sample map of its kind, as maps show it. */
export function MapWeatherPreview({ near, fore, local }: { near: EfxLayer; fore: EfxLayer; local: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(el)
    return () => observer?.disconnect()
  }, [])
  const kind = local ? 'local' : 'world'
  const surface = useMemo(() => (size.w ? sampleSurface(kind, size.w, size.h) : null), [kind, size.w, size.h])
  const sims = useMapWeather({ near, fore }, { perspective: local ? 'top' : 'oblique', surface })
  const view = { x: 0, y: 0, s: 1, w: size.w, h: size.h }
  const scene = SCENES[kind]
  return (
    <div ref={box} className={`efx-preview efx-weather-preview ${kind}`}>
      <div className={`efx-sample-ground ${kind}`}>
        {scene.ponds.map((p, i) => (
          <span key={i} className="efx-sample-pond" style={{ left: `${(p.x - p.rx) * 100}%`, top: `${(p.y - p.ry) * 100}%`, width: `${p.rx * 200}%`, height: `${p.ry * 200}%` }} />
        ))}
      </div>
      {size.w > 0 && <MapWeather fore={sims.near} view={view} />}
      <div className="efx-sample-things" aria-hidden>
        {scene.trees.map((t, i) => {
          const R = t.r * size.w
          return local
            ? <span key={i} className="efx-sample-crown" style={{ left: t.x * size.w - R, top: t.y * size.h - R, width: R * 2, height: R * 2 }} />
            : (
              <span key={i} className="efx-sample-tree" style={{ left: t.x * size.w - R, top: (t.y - t.top) * size.h, width: R * 2, height: t.top * size.h }}>
                <span className="efx-sample-crown" style={{ height: t.top * size.h * 0.74 }} />
              </span>
            )
        })}
      </div>
      {size.w > 0 && <MapWeather fore={sims.fore} screen={sims.screen} view={view} />}
    </div>
  )
}
