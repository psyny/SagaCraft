/** Plan 143: "Import…": picks an effect file of one type and hands over what it holds (effectFile.ts). */
import { useRef } from 'react'
import { parseEffectFile, readText, type EffectFile, type EffectFileType } from './effectFile'

export default function EffectImport({ type, kind, disabled, onImport, onError }: {
  type: EffectFileType; kind?: string; disabled?: boolean; onImport: (file: EffectFile) => void; onError: (message: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="small" disabled={disabled} title="Add one from a file exported from a Saga" onClick={() => input.current?.click()}>Import…</button>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Effect file to import" onChange={(e) => {
        const picked = e.target.files?.[0]
        e.target.value = ''
        if (!picked) return
        readText(picked).then((text) => onImport(parseEffectFile(text, type, kind))).catch((error: Error) => onError(error.message))
      }} />
    </>
  )
}
