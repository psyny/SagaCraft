import { useEcho } from './echo'

/** One of a few options. The one clicked shows as picked at once (plan 115: `useEcho`), while it is saved. */
export default function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const [shown, setShown] = useEcho(value)
  return (
    <div className="segmented">
      {options.map(([key, label]) => (
        <button key={key} type="button" className={shown === key ? 'on' : ''} onClick={() => { setShown(key); onChange(key) }}>
          {label}
        </button>
      ))}
    </div>
  )
}
