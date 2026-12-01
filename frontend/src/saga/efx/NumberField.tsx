import { useState } from 'react'

export default function NumberField({ label, value, min, max, step = 1, onChange }: {
  label: string; value: number; min?: number; max?: number; step?: number; onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string>()
  return <input type="number" min={min} max={max} step={step} aria-label={label} value={draft ?? value}
    onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={(e) => {
      const next = e.currentTarget.valueAsNumber
      if (Number.isFinite(next)) {
        const clamped = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, next))
        if (clamped !== value) onChange(clamped)
      }
      setDraft(undefined)
    }} />
}
