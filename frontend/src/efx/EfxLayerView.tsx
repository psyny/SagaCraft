/**
 * One EFX layer drawn in its box: its effects stacked in order (gradient and picture as CSS, the rest animated on
 * canvases by efx/effects). Used by the EFX Sets on Stages and by the environment preview. Intensity follows the
 * clock (efx/variation.ts); with reduced motion, effects are drawn once and stay still.
 */
import { useEffect, useRef, type CSSProperties } from 'react'
import { apiUrl } from '../api/client'
import type { EfxEffect, EfxLayer } from '../api/types'
import { EFFECTS } from './effects'
import { onTick } from './ticker'
import { intensityAt, numericRange, paramSampler } from './variation'

function cssEffect(effect: EfxEffect): CSSProperties | null {
  const p = effect.params
  if (effect.kind === 'gradient') {
    const top = String(p.top ?? '#141a33'), bottom = String(p.bottom ?? '#3d2a4f')
    return { background: p.style === 'plain' ? top : p.style === 'radial' ? `radial-gradient(ellipse at center, ${top}, ${bottom})` : `linear-gradient(180deg, ${top}, ${bottom})` }
  }
  if (effect.kind === 'image') {
    const url = p.file_url as string | null | undefined
    if (!url) return {}
    // The server's signed URL is a path on the API (not the page's own address)
    return { backgroundImage: `url("${apiUrl(url)}")`, backgroundSize: p.fit === 'contain' ? 'contain' : 'cover', backgroundRepeat: 'no-repeat',
      backgroundPosition: p.align === 'bottom' ? 'center bottom' : 'center' }
  }
  return null
}

function EffectCanvas({ effect, paused }: { effect: EfxEffect; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const current = useRef(effect)
  const frozen = useRef(paused)
  const refresh = useRef<() => void>()
  frozen.current = paused
  current.current = effect
  const paramsKey = JSON.stringify(Object.entries(effect.params).filter(([key, value]) =>
    key === 'seed' || (!key.endsWith('_vary') && typeof value !== 'number' && !numericRange(value))).sort(([a], [b]) => a.localeCompare(b)))
  useEffect(() => {
    const holder = box.current
    const make = EFFECTS[effect.kind]
    if (!holder || !make) return
    // A fresh canvas each time: a canvas keeps the first kind of drawing it was given (2D or WebGL), so switching
    // bokeh (2D) to aurora (WebGL) on the same one would draw nothing
    const canvas = document.createElement('canvas')
    canvas.className = 'efx-canvas'
    holder.appendChild(canvas)
    const sample = paramSampler()
    let time = Date.now() / 1000
    const preference = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    const instance = make({ canvas, params: sample(current.current, time), seed: effect.id })
    if (!instance) { canvas.remove(); return }
    let size = { w: 0, h: 0 }
    const draw = (dt: number) => {
      if (!size.w) return
      const effect = current.current
      sample(effect, time)
      instance.frame(time, intensityAt(effect, time), dt)
    }
    const fit = () => {
      const w = holder.clientWidth, h = holder.clientHeight
      if (!w || !h || (w === size.w && h === size.h)) return
      size = { w, h }
      canvas.width = Math.max(1, Math.round(w * instance.scale))
      canvas.height = Math.max(1, Math.round(h * instance.scale))
      instance.resize?.(w, h)
      draw(0)
    }
    let stop: (() => void) | undefined
    let pausedAt: number | undefined
    let offset = 0
    const playback = () => {
      if (frozen.current || preference?.matches) {
        pausedAt ??= Date.now() / 1000
        stop?.()
        stop = undefined
        draw(0)
      } else if (!stop) {
        if (pausedAt !== undefined) offset += Date.now() / 1000 - pausedAt
        pausedAt = undefined
        stop = onTick((seconds, dt) => {
          time = seconds - offset
          draw(dt)
        })
      }
    }
    refresh.current = playback
    fit()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null
    observer?.observe(holder)
    preference?.addEventListener?.('change', playback)
    playback()
    return () => {
      stop?.()
      refresh.current = undefined
      preference?.removeEventListener?.('change', playback)
      observer?.disconnect()
      instance.dispose()
      canvas.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effect.kind, effect.id, paramsKey])
  useEffect(() => { refresh.current?.() }, [effect, paused])
  return <div ref={box} className="efx-canvas-box" aria-hidden />
}

/** Render the same effect into a still canvas and release its animation resources immediately. */
function StillCanvas({ effect }: { effect: EfxEffect }) {
  const target = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = target.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const source = document.createElement('canvas')
    const renderer = EFFECTS[effect.kind]?.({ canvas: source, params: paramSampler()(effect, 0, true), seed: effect.id })
    if (!renderer) return
    try {
      source.width = Math.max(1, Math.round(canvas.width * renderer.scale))
      source.height = Math.max(1, Math.round(canvas.height * renderer.scale))
      renderer.resize?.(canvas.width, canvas.height)
      renderer.frame(0, intensityAt(effect, 0, true), 0)
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    } finally {
      renderer.dispose()
    }
  }, [effect])
  return <canvas ref={target} className="efx-still-canvas" width={360} height={203} />
}

export default function EfxLayerView({ layer, className = '', paused = false, snapshot = false }: {
  layer: EfxLayer; className?: string; paused?: boolean; snapshot?: boolean
}) {
  return (
    <div className={`efx-layer ${className}`} aria-hidden>
      {layer.effects.map((effect) => {
        const css = cssEffect(effect)
        if (css) return <div key={effect.id} className={`efx-css ${effect.kind === 'image' && effect.params.drift && !snapshot ? 'drift' : ''}`}
          style={{ ...css, animationPlayState: paused ? 'paused' : undefined }} />
        return snapshot ? <StillCanvas key={effect.id} effect={effect} /> : <EffectCanvas key={effect.id} effect={effect} paused={paused} />
      })}
    </div>
  )
}
