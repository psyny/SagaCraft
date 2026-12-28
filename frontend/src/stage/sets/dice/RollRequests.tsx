/**
 * Roll requests (plan 107), the Dice roller's: the DM asks characters for a roll (AskForm), each character gets a
 * prompt in the tray (Prompts): its players click it to roll, the DM clicks any to roll it for them, picks unseen what
 * its dice land on (PresetPicker) or calls it off. See set_types/dice.py.
 */
import { useState } from 'react'
import { RollIcon } from '../../SetIcons'
import type { AskOptions, RollPrompt, RollRequest, RollType } from './types'

/** "+3", "-1"; nothing when the request adds nothing. */
export const bonusText = (request: { thing: string | null }, bonus: number) => (request.thing === null ? '' : bonus < 0 ? `${bonus}` : `+${bonus}`)

/** Pure: the numbers typed for the dice ("17", "3, 5"), in order; null: none (they roll). */
export function parseValues(text: string): number[] | null {
  const found = text.match(/\d+/g)
  return found ? found.map(Number) : null
}

const forcedText = (forced: RollPrompt['forced']) => (forced ?? []).map((v) => v ?? '?').join(', ')

interface PromptsProps {
  requests: RollRequest[]
  isDm: boolean
  /** Rolling is off now (the game is paused, the Stage is being built). */
  disabled: boolean
  /** `roll`: the named roll picked, when the request has choices (plan 112). */
  onRoll: (prompt: RollPrompt, roll?: string) => void
  /** The DM: pick what its dice land on; call a prompt (or a whole request) off. */
  onPreset: (request: RollRequest, prompt: RollPrompt) => void
  onDismiss: (args: { prompt_id: number } | { request_id: number }) => void
}

/** The prompts waiting: a player's own as big buttons; the DM's by request, each with its pick and its ✕. */
export function Prompts({ requests, isDm, disabled, onRoll, onPreset, onDismiss }: PromptsProps) {
  if (!requests.length) return null
  if (!isDm) {
    return (
      <div className="dice-prompts">
        {requests.flatMap((request) => request.prompts.map((p) => request.choices ? (
          <span key={p.id} className="dice-prompt-choices" role="group" aria-label={`${request.label} for ${p.name}`}
            title={`The DM asks ${p.name} for a roll: pick how you roll it`}>
            <span className="dice-prompt-what"><RollIcon /> <strong>{request.label}</strong> <span>{p.name}</span></span>
            {request.choices.map((c) => (
              <button key={c.key} className="primary dice-prompt" disabled={disabled} onClick={() => onRoll(p, c.key)}
                aria-label={`Roll ${request.label} for ${p.name}: ${c.name}`} title={`${c.dice}${c.add && request.thing ? ` ${bonusText(request, p.bonus)}` : ''}`}>
                {c.name} <span className="dice-prompt-dice">{c.dice} {c.add ? bonusText(request, p.bonus) : ''}</span>
              </button>
            ))}
          </span>
        ) : (
          <button key={p.id} className="primary dice-prompt" disabled={disabled} onClick={() => onRoll(p)}
            aria-label={`Roll ${request.label} for ${p.name}`} title={`The DM asks ${p.name} for a roll: ${request.dice}${request.thing ? ` + ${request.thing} (${bonusText(request, p.bonus)})` : ''}`}>
            <RollIcon /> <strong>{request.label}</strong> <span>{p.name}</span>
            <span className="dice-prompt-dice">{request.dice} {bonusText(request, p.bonus)}</span>
          </button>
        )))}
      </div>
    )
  }
  return (
    <div className="dice-prompts">
      {requests.map((request) => (
        <div key={request.id} className="dice-request">
          <span className="dice-request-name" title={request.thing ? `${request.dice} + ${request.thing}` : request.dice}>
            <strong>{request.label}</strong> <span className="muted small">{request.dice}</span>
          </span>
          {request.prompts.map((p) => (
            <span key={p.id} className="dice-prompt-chip">
              {request.choices ? (
                <>
                  <span className="dice-prompt-who">{p.name} {bonusText(request, p.bonus)}</span>
                  {request.choices.map((c) => (
                    <button key={c.key} className="small dice-prompt" disabled={disabled} onClick={() => onRoll(p, c.key)}
                      aria-label={`Roll ${request.label} for ${p.name}: ${c.name}`} title={`Roll it for ${p.name}: ${c.dice}`}>{c.name}</button>
                  ))}
                </>
              ) : (
                <button className="small dice-prompt" disabled={disabled} onClick={() => onRoll(p)}
                  aria-label={`Roll ${request.label} for ${p.name}`} title={`Roll it for ${p.name}`}>
                  {p.name} {bonusText(request, p.bonus)}
                </button>
              )}
              <button className={`small ghost dice-prompt-preset ${p.forced ? 'set' : ''}`} onClick={() => onPreset(request, p)}
                aria-label={`What ${p.name}'s dice land on`} title="Pick what its dice land on (only you see this)">
                {p.forced ? `→ ${forcedText(p.forced)}` : '→ ?'}
              </button>
              <button className="small ghost" onClick={() => onDismiss({ prompt_id: p.id })} aria-label={`Call off ${p.name}'s roll`} title="Call this roll off">✕</button>
            </span>
          ))}
          {request.prompts.length > 1 && (
            <button className="small ghost" onClick={() => onDismiss({ request_id: request.id })} aria-label={`Call off ${request.label}`} title="Call the whole request off">✕ all</button>
          )}
        </div>
      ))}
    </div>
  )
}

/** The DM's pick of what a roll's dice land on: one die up to a d20 by its numbers, else typed (one per die). */
export function PresetPicker({ title, sides, forced, onPick, onClose }: {
  title: string; sides: number[]; forced?: (number | null)[] | null
  onPick: (values: number[] | null) => void; onClose: () => void
}) {
  return (
    <div className="dice-pick" data-interactive onPointerDown={(e) => e.stopPropagation()}>
      <div className="dice-pick-head">
        <strong>{title}: land on…</strong>
        <span className="muted small">Only you see this.</span>
        <button className="small ghost" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      {sides.length === 1 && sides[0] <= 20 ? (
        <div className="dice-pick-values">
          {Array.from({ length: sides[0] }, (_, i) => i + 1).map((v) => (
            <button key={v} className={`small ${forced?.[0] === v ? 'primary' : ''}`} onClick={() => onPick([v])}>{v}</button>
          ))}
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); onPick(parseValues((e.currentTarget.elements.namedItem('v') as HTMLInputElement).value)) }}>
          <input name="v" defaultValue={(forced ?? []).filter((v) => v !== null).join(', ')} autoFocus aria-label="Values"
            placeholder={sides.map((s) => `d${s}`).join(', ')} />
          <button className="small primary">Pick</button>
        </form>
      )}
      <button className="small ghost" onClick={() => onPick(null)}>Let it roll (random)</button>
    </div>
  )
}

/** What the DM last asked for: the next request starts from it (the same roll again is two clicks). */
export interface AskDraft { type_id: string; variable: string; groups: number[]; characters: number[] }

export interface AskArgs { type_id: string | null; variable: string | null; label: string; group_ids: number[]; resource_ids: number[]; values: number[] | null }

/** The roll select's "whoever rolls picks" (a variable with named rolls, plan 112). */
export const THEIR_PICK = ''

/** The variables to add, by category (plan 112): those of none first, then each category's. */
export function byCategory(variables: AskOptions['variables']): [string | null, AskOptions['variables']][] {
  const out = new Map<string | null, AskOptions['variables']>([[null, []]])
  for (const v of variables) out.set(v.category ?? null, [...(out.get(v.category ?? null) ?? []), v])
  return [...out]
}

/** The DM asks for a roll: which roll, what's added, who (groups and characters), and maybe what the dice land on. */
export function AskForm({ types, options, draft, onAsk, onClose }: {
  types: RollType[]; options: AskOptions; draft: AskDraft | null
  onAsk: (args: AskArgs, draft: AskDraft) => void; onClose: () => void
}) {
  const [variable, setVariableKey] = useState(options.variables.some((v) => v.key === draft?.variable) ? draft!.variable : '')
  const named = (key: string) => options.variables.find((v) => v.key === key)?.rolls ?? []
  const [typeId, setTypeId] = useState(draft?.type_id === THEIR_PICK && named(variable).length ? THEIR_PICK
    : types.some((t) => t.id === draft?.type_id) ? draft!.type_id : types[0]?.id ?? '')
  // A variable with named rolls: whoever rolls picks one, unless the DM names the roll
  const setVariable = (key: string) => {
    setVariableKey(key)
    if (named(key).length) setTypeId(THEIR_PICK)
    else if (typeId === THEIR_PICK) setTypeId(types[0]?.id ?? '')
  }
  // Who: as last time; the first time, the active player party
  const [groups, setGroups] = useState<number[]>(() => (draft ? draft.groups.filter((id) => options.groups.some((g) => g.id === id))
    : options.groups.filter((g) => g.party).map((g) => g.id)))
  const [characters, setCharacters] = useState<number[]>(() => (draft?.characters ?? []).filter((id) => options.characters.some((c) => c.id === id)))
  const [label, setLabel] = useState('')
  const [values, setValues] = useState('')
  const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id])
  const covered = new Set(options.groups.filter((g) => groups.includes(g.id)).flatMap((g) => g.resource_ids))
  const type = types.find((t) => t.id === typeId)
  const thing = options.variables.find((v) => v.key === variable)
  const ask = () => onAsk({ type_id: typeId === THEIR_PICK ? null : typeId, variable: variable || null, label, group_ids: groups, resource_ids: characters.filter((id) => !covered.has(id)), values: parseValues(values) },
    { type_id: typeId, variable, groups, characters })
  return (
    <form className="dice-pick dice-ask" data-interactive onPointerDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); ask() }}>
      <div className="dice-pick-head">
        <strong>Ask for a roll</strong>
        <button type="button" className="small ghost" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <div className="dice-ask-row">
        <select value={typeId} onChange={(e) => setTypeId(e.target.value)} aria-label="Roll">
          {named(variable).length > 0 && <option value={THEIR_PICK}>Their pick ({named(variable).join(', ')})</option>}
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <span className="muted">+</span>
        <select value={variable} onChange={(e) => setVariable(e.target.value)} aria-label="What's added" autoFocus>
          <option value="">Nothing</option>
          {byCategory(options.variables).map(([category, list]) => category === null
            ? list.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)
            : <optgroup key={category} label={category}>{list.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}</optgroup>)}
        </select>
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} aria-label="Called" placeholder={thing?.name ?? type?.name ?? 'Called…'} />
      </div>
      <div className="dice-ask-who" role="group" aria-label="Who rolls">
        {options.groups.map((g) => (
          <button type="button" key={`g${g.id}`} className={`small chip ${groups.includes(g.id) ? 'on' : ''}`} aria-pressed={groups.includes(g.id)}
            onClick={() => setGroups(toggle(groups, g.id))} title={`Everyone in ${g.name}`}>
            <span className="dice-dot" style={{ background: g.color }} />{g.name}
          </button>
        ))}
        {options.characters.map((c) => {
          const on = covered.has(c.id) || characters.includes(c.id)
          return (
            <button type="button" key={c.id} className={`small chip ${on ? 'on' : ''}`} aria-pressed={on} disabled={covered.has(c.id)}
              onClick={() => setCharacters(toggle(characters, c.id))}>{c.name}</button>
          )
        })}
        {!options.groups.length && !options.characters.length && <span className="muted small">No player characters nor groups yet.</span>}
      </div>
      <div className="dice-ask-row">
        <input value={values} onChange={(e) => setValues(e.target.value)} aria-label="The dice land on" className="dice-ask-values"
          placeholder="Dice land on… (random)" title="What the dice show, one number per die (e.g. 17, or 3, 5). Empty: they roll. Only you see this." />
        <span className="muted small">Only you see this.</span>
        <button className="small primary" disabled={(!type && typeId !== THEIR_PICK) || (!groups.length && !characters.length)}>Ask</button>
      </div>
    </form>
  )
}
