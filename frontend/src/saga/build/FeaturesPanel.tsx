/**
 * What a character can do (plan 100): the rules text of its archetypes, as far as its levels reach (a class's
 * features up to its level, a pick's ranks), by category, with how each is used (Action, Bonus Action, Reaction).
 * Read-only: the build is changed in its editor.
 */
import { useMemo, useState } from 'react'
import { api } from '../../api'
import type { PickedArchetype, Ruleset } from '../../api/types'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import { archetypeLabel, archetypesOf } from '../archetypes'
import { useOptionalSaga } from '../SagaContext'
import RuleText from './RuleText'

export interface FeatureEntry { id: string; category: string; name: string; note: string; activation: string; text: string; /** Plan 110: its archetype's picture (on the archetype's first entry). */ picture?: string }

/** A character's archetypes as entries to read: each archetype's own text, and each feature its level reaches. */
export function featureEntries(ruleset: Ruleset, picked: PickedArchetype[]): FeatureEntry[] {
  const byKey = archetypesOf(ruleset)
  const hidden = new Set((ruleset.archetype_categories ?? []).filter((c) => c.hidden).map((c) => c.key))
  const out: FeatureEntry[] = []
  for (const pick of picked) {
    const archetype = byKey.get(pick.key)
    if (!archetype || hidden.has(archetype.category)) continue
    const label = archetypeLabel(archetype, pick.level)
    const reached = (archetype.features ?? []).filter((f) => f.level <= pick.level)
    const first = out.length
    if (archetype.text || !reached.length) {
      out.push({ id: archetype.key, category: archetype.category, name: label, note: archetype.description, activation: archetype.activation ?? '', text: archetype.text ?? '' })
    }
    reached.forEach((f, i) => out.push({
      id: `${archetype.key}:${i}`, category: archetype.category, name: f.name, note: `${archetype.name}${archetype.max_level > 1 ? ` · level ${f.level}` : ''}`,
      activation: f.activation || '', text: f.text,
    }))
    if (archetype.picture?.url && out[first]) out[first].picture = archetype.picture.url
  }
  return out
}

export default function FeaturesPanel({ ruleset, archetypes }: { ruleset: Ruleset; archetypes: PickedArchetype[] }) {
  const entries = useMemo(() => featureEntries(ruleset, archetypes), [ruleset, archetypes])
  const [query, setQuery] = useState('')
  const [activation, setActivation] = useState('all')
  const activations = [...new Set(entries.map((e) => e.activation).filter(Boolean))]
  const words = query.trim().toLowerCase()
  const shown = entries.filter((e) => (activation === 'all' || e.activation === activation)
    && (!words || `${e.name} ${e.note} ${e.text}`.toLowerCase().includes(words)))
  const categories = (ruleset.archetype_categories ?? []).filter((c) => shown.some((e) => e.category === c.key))
  if (!entries.length) return <p className="muted">Nothing yet: its build gives it its features.</p>
  return (
    <div className="features-panel">
      <div className="features-filters">
        <input type="search" placeholder="Search its features" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search its features" />
        {activations.length > 0 && (
          <div className="chips small">
            <button type="button" className={`chip ${activation === 'all' ? 'on' : ''}`} onClick={() => setActivation('all')}>All</button>
            {activations.map((a) => <button key={a} type="button" className={`chip ${activation === a ? 'on' : ''}`} onClick={() => setActivation(a)}>{a}</button>)}
          </div>
        )}
      </div>
      <div className="features-list">
        {categories.map((category) => (
          <section key={category.key} className="features-group">
            <h3>{category.name}</h3>
            {shown.filter((e) => e.category === category.key).map((e) => (
              <details key={e.id} className="features-item" open={Boolean(words) && shown.length <= 6}>
                <summary>
                  {e.picture && <Picture url={e.picture} mode="full" className="features-pic" />}
                  <strong>{e.name}</strong>
                  {e.note && <span className="muted small">{e.note}</span>}
                  {e.activation && <span className="chip small">{e.activation}</span>}
                </summary>
                <div className="build-details"><RuleText text={e.text || 'No text.'} /></div>
              </details>
            ))}
          </section>
        ))}
        {!shown.length && <p className="muted">Nothing matches.</p>}
      </div>
    </div>
  )
}

/** The sheet's Features button: the character's features in a window (for who may read its build: the DM, its players). */
export function FeaturesButton({ resourceId, name }: { resourceId: number; name: string }) {
  const saga = useOptionalSaga()
  const [archetypes, setArchetypes] = useState<PickedArchetype[] | null>(null)
  const [error, setError] = useState('')
  const ruleset = saga?.ruleset
  if (!saga || !ruleset || !(ruleset.archetypes ?? []).some((a) => a.text || a.features?.length)) return null
  const sagaId = saga.sagaId
  const open = () => {
    setError('')
    api.resource(sagaId, resourceId).then((r) => setArchetypes(r.archetypes ?? [])).catch((e: Error) => { setError(e.message); setArchetypes([]) })
  }
  return (
    <>
      <button className="small icon-tool" onClick={open} title="Features: what it can do" aria-label="Features"><span aria-hidden>☰</span></button>
      <Modal open={archetypes !== null} wide title={`${name}: features`} onClose={() => setArchetypes(null)}>
        {error && <div className="error">{error}</div>}
        {archetypes && <FeaturesPanel ruleset={ruleset} archetypes={archetypes} />}
      </Modal>
    </>
  )
}
