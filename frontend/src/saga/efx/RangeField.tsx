import { useRef, type PointerEvent } from 'react'
import NumberField from './NumberField'
import type { NumericRange } from '../../efx/variation'

interface Props {
  label: string
  min: number
  max: number
  step?: number
  value: NumericRange
  onChange: (value: NumericRange) => void
}

export default function RangeField({ label, min, max, step = 1, value, onChange }: Props) {
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const active = useRef<{ handle: number; pivot: number } | null>(null)
  const decimals = String(step).split('.')[1]?.length ?? 0
  const update = (handle: number, raw: number, snap = false) => {
    const n = snap ? Number((min + Math.round((raw - min) / step) * step).toFixed(decimals)) : raw
    const next: NumericRange = handle === 0
      ? [Math.min(value[1], Math.max(min, n)), value[1]]
      : [value[0], Math.max(value[0], Math.min(max, n))]
    if (next[0] !== value[0] || next[1] !== value[1]) onChange(next)
  }
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const relative = (event.clientX - box.left - 8) / Math.max(1, box.width - 16)
    return min + Math.max(0, Math.min(1, relative)) * (max - min)
  }
  const pct = (n: number) => `${100 * (n - min) / (max - min)}%`
  return (
    <div className="efx-range" role="group" aria-label={label}>
      <div className="efx-range-label">
        <span>{label}</span>
        <div className="efx-range-readout">
          {value.map((bound, i) => (
            <NumberField key={i} min={min} max={max} step={step} label={`${label} ${i ? 'maximum' : 'minimum'} value`}
              value={bound} onChange={(n) => update(i, n)} />
          ))}
        </div>
      </div>
      <div className="efx-range-touch"
        onPointerDown={(event) => {
          if (event.button !== 0 || active.current) return
          event.preventDefault()
          const raw = fromPointer(event)
          const collapsed = value[0] === value[1]
          const touched = (event.target as HTMLElement).dataset.handle
          const handle = collapsed ? (raw < value[0] ? 0 : 1) : touched !== undefined ? Number(touched) :
            Math.abs(raw - value[0]) <= Math.abs(raw - value[1]) ? 0 : 1
          active.current = { handle: collapsed && raw !== min && raw !== max && Math.abs(raw - value[0]) < (max - min) * 0.035 ? -1 : handle, pivot: value[0] }
          event.currentTarget.setPointerCapture(event.pointerId)
          inputs.current[handle]?.focus({ preventScroll: true })
          if (active.current.handle >= 0 && touched === undefined) update(handle, raw, true)
        }}
        onPointerMove={(event) => {
          const drag = active.current
          if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return
          const raw = fromPointer(event)
          if (drag.handle < 0) {
            if (Math.abs(raw - drag.pivot) < step * 0.5) return
            drag.handle = raw < drag.pivot ? 0 : 1
            inputs.current[drag.handle]?.focus({ preventScroll: true })
          }
          update(drag.handle, raw, true)
        }}
        onLostPointerCapture={() => { active.current = null }}>
        <div className="efx-range-track">
          <span className="efx-range-fill" style={{ left: pct(value[0]), right: pct(min + max - value[1]) }} />
          {value.map((bound, i) => (
            <span key={i} className="efx-range-point" style={{ left: pct(bound) }}>
              <input ref={(node) => { inputs.current[i] = node }} type="range" min={min} max={max} step={step} value={bound}
                aria-label={`${label} ${i ? 'maximum' : 'minimum'}`} onChange={(e) => update(i, e.target.valueAsNumber)} />
              <span className="efx-range-handle" data-handle={i} />
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
