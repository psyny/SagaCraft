/**
 * Picking one of the Saga template's actions (plan 146): a button that opens a list to search by name, in sections by
 * what the actions are like, each in alphabetical order. Two actions may share a name (a character's Long Rest and
 * a group's): each row says what it is on. A row that can't be picked says why.
 */
import { useState } from 'react'
import Popover, { anchorOf, type Anchor } from '../components/Popover'
import { sections } from './actionChain'
import { ActionIcon } from './conditions/IconField'
import { ON_LABELS, type ActionOn } from './actions'

export interface ActionChoice {
  key: string
  name: string
  on: ActionOn
  kind?: string | null
  icon?: string | null
  icon_color?: string | null
  /** Said after its name (who has it now). */
  note?: string
  /** Why it can't be picked (it shows, greyed). */
  refused?: string
}

/** What an action is on, as a small tag ("Characters", "Groups", "Items"). */
export function OnTag({ on }: { on: ActionOn }) {
  return <span className={`on-tag on-${on}`}>{ON_LABELS[on]}</span>
}

export default function ActionPicker({ label, choices, onPick, disabled = false }: {
  label: string; choices: ActionChoice[]; onPick: (key: string) => void; disabled?: boolean
}) {
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase()
  const found = sections(choices.filter((c) => !words || c.name.toLowerCase().includes(words)))
  const close = () => { setAnchor(null); setQuery('') }
  return (
    <>
      <button type="button" className="small" disabled={disabled || !choices.length} aria-haspopup="listbox" aria-expanded={Boolean(anchor)}
        onClick={(e) => setAnchor(anchorOf(e.currentTarget))}>{label}</button>
      {anchor && (
        <Popover anchor={anchor} onClose={close} className="action-picker">
          <input type="search" autoFocus placeholder="Search actions" aria-label="Search actions" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              const only = found.flatMap((s) => s.actions).filter((c) => !c.refused)
              if (e.key === 'Enter' && only.length === 1) { onPick(only[0].key); close() }
            }} />
          <div className="action-picker-list" role="listbox" aria-label={label}>
            {found.map((section) => (
              <div key={section.kind} role="group" aria-label={section.title}>
                <div className="action-picker-title">{section.title}</div>
                {section.actions.map((c) => (
                  <button key={c.key} type="button" role="option" aria-selected={false} className="action-picker-row" disabled={Boolean(c.refused)}
                    title={c.refused} onClick={() => { onPick(c.key); close() }}>
                    <span className="action-picker-name"><ActionIcon icon={c.icon} color={c.icon_color} />{c.name}</span>
                    {(c.refused || c.note) && <span className="muted small">{c.refused ?? c.note}</span>}
                    <OnTag on={c.on} />
                  </button>
                ))}
              </div>
            ))}
            {!found.length && <p className="muted small">No action matches.</p>}
          </div>
        </Popover>
      )}
    </>
  )
}
