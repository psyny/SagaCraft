/**
 * A map's weather over the map view (plan 49): its weather and fog fall onto the map and move with it
 * (maps/weather/weatherSim.ts); its other effects (a vignette...) are screen effects (EfxLayerView). Still when maps
 * aren't animated on this device (or the user asked for less motion): drawn once, again when the view moves.
 * It never catches clicks.
 *
 * Plan 87: a map weather has two layers. `useMapWeather` makes their sims (from the weather's effects, how the map is
 * seen, and what its painting puts on it: maps/weather/surface.ts). The one above the map is drawn here; the one at the
 * map's height is drawn by the painter among the map's things (MapRenderer's `weather`), or here, under the other,
 * when the map has no painting (or in the EFX page's preview).
 */
import { useEffect, useMemo, useRef } from 'react'
import type { EfxEffect, EfxLayer, MapWeatherView } from '../../api/types'
import EfxLayerView from '../../efx/EfxLayerView'
import { onTick, reducedMotion } from '../../efx/ticker'
import { useAnimateMaps } from '../animation'
import { MAP_WEATHER_KINDS, MapWeatherSim, type WeatherPerspective, type WeatherSurface, type WeatherView } from './weatherSim'

/** A map weather's sims: at the map's height (`near`, how high it reaches: `height` tiles) and above it (`fore`); the
 *  screen effects (a vignette, light) of the layer above. */
export interface MapWeatherSims {
  near: MapWeatherSim | null
  fore: MapWeatherSim | null
  height: number
  screen: EfxLayer | null
}

const mapEffects = (layer: EfxLayer | undefined) => (layer?.effects ?? []).filter((e) => MAP_WEATHER_KINDS.has(e.kind))
const keyOf = (effects: EfxEffect[]) => JSON.stringify(effects.map((e) => [e.id, e.params, e.intensity, e.vary]))

/** The sims of a map weather. The first weather a view shows is already falling; a change of weather sets in gently.
 *  A new surface (the painting changed) doesn't restart them. */
export function useMapWeather(weather: Pick<MapWeatherView, 'near' | 'fore'> | null | undefined,
  { perspective = 'oblique', surface = null }: { perspective?: WeatherPerspective; surface?: WeatherSurface | null } = {}): MapWeatherSims {
  const near = mapEffects(weather?.near)
  const fore = mapEffects(weather?.fore)
  const nearKey = keyOf(near), foreKey = keyOf(fore)
  const shown = useRef(false)
  const surfaceRef = useRef(surface)
  surfaceRef.current = surface
  const sims = useMemo(() => {
    const warm = !shown.current
    if (near.length || fore.length) shown.current = true
    const make = (effects: EfxEffect[], among: boolean) =>
      effects.length ? new MapWeatherSim(effects, { warm, perspective, among, surface: surfaceRef.current }) : null
    return { near: make(near, true), fore: make(fore, false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearKey, foreKey, perspective])
  useEffect(() => {
    if (sims.near) sims.near.surface = surface
    if (sims.fore) sims.fore.surface = surface
  }, [sims, surface])
  const screenEffects = (weather?.fore.effects ?? []).filter((e) => !MAP_WEATHER_KINDS.has(e.kind))
  const screenKey = keyOf(screenEffects)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const screen = useMemo(() => (screenEffects.length ? { effects: screenEffects } : null), [screenKey])
  return { ...sims, height: weather?.near?.height ?? 1, screen }
}

export default function MapWeather({ fore, under = null, screen = null, view, zoom = 1 }: {
  /** Above the map. */
  fore: MapWeatherSim | null
  /** At the map's height, drawn here under the other (a map without painting; the EFX preview). */
  under?: MapWeatherSim | null
  screen?: EfxLayer | null
  view: WeatherView
  zoom?: number
}) {
  const animate = useAnimateMaps() && !reducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const sims = [under, fore].filter((s): s is MapWeatherSim => Boolean(s && !s.empty))
  const scale = Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) * Math.max(0.5, zoom))

  const draw = (seconds: number, dt: number, advance: boolean) => {
    const cv = canvas.current
    const v = viewRef.current
    if (!cv || !v.w || !v.h) return
    const w = Math.max(1, Math.round(v.w * scale)), h = Math.max(1, Math.round(v.h * scale))
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    sims.forEach((sim, i) => sim.frame(ctx, v, seconds, dt, advance, i === 0))
  }

  // Animated: every frame
  useEffect(() => {
    if (!animate || !sims.length) return
    return onTick((seconds, dt) => draw(seconds, dt, true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, under, fore, scale])

  // Still: once, and again when the view moves
  useEffect(() => {
    if (animate || !sims.length) return
    draw(Date.now() / 1000, 0, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, under, fore, scale, view.x, view.y, view.s, view.w, view.h])

  return (
    <div className="map-weather" aria-hidden>
      {sims.length > 0 && <canvas ref={canvas} className="map-weather-canvas" />}
      {screen && <EfxLayerView layer={screen} />}
    </div>
  )
}
