/** A tick box and a dropdown that show the user's choice at once while it is saved (plan 115: `useEcho`). They take
 *  what a plain `<input type="checkbox">` or `<select>` takes; `onChange` gets the new value. */
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { useEcho } from './echo'

export function EchoCheck({ checked, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'checked' | 'onChange' | 'type'> & {
  checked: boolean; onChange: (checked: boolean) => void
}) {
  const [shown, setShown] = useEcho(checked)
  return <input {...rest} type="checkbox" checked={shown} onChange={(e) => { setShown(e.target.checked); onChange(e.target.checked) }} />
}

export function EchoSelect({ value, onChange, children, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: string | number; onChange: (value: string) => void; children: ReactNode
}) {
  const [shown, setShown] = useEcho(String(value))
  return <select {...rest} value={shown} onChange={(e) => { setShown(e.target.value); onChange(e.target.value) }}>{children}</select>
}
