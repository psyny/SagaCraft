/** The Template page's Guidance tab (plan 109): the themes players pick from when they build a character ("I want
 *  to be a…"), each with the tags it likes, its plan (the archetypes it takes, in order: a ready-made build) and the
 *  scores it suggests; and the words for tags. Archetypes get their tags in their own Rules. Edited in place: a text
 *  saves when left, a pick at once. */
import { useState } from 'react'
import type { Guidance, GuidanceTheme, SagaTemplateDoc } from '../../api/types'
import { NumberField, useDraft } from './BuildEditors'
import PictureField from './PictureField'
import { docVariables } from './RulesEditors'

type Run = (name: string, args: Record<string, unknown>) => Promise<boolean>

const DIFFICULTY = ['Easy', 'Medium', 'Advanced']

export default function GuidanceTab({ doc, run, error }: { doc: SagaTemplateDoc; run: Run; error: string }) {
  const given: Guidance = { tags: doc.guidance?.tags ?? [], themes: doc.guidance?.themes ?? [] }
  const [guidance, setGuidance, commitAll] = useDraft(given, (next) => {
    const changes: Record<string, unknown> = {}
    for (const k of ['tags', 'themes'] as const) if (JSON.stringify(next[k]) !== JSON.stringify(given[k])) changes[k] = next[k]
    void run('guidance.set', { changes })
  })
  const [open, setOpen] = useState<number | null>(null)
  const archetypes = doc.archetypes ?? []
  const categories = doc.archetype_categories ?? []
  const names = Object.fromEntries(docVariables(doc, 'character').map((v) => [v.key, v.name]))
  const scoreKeys = doc.creation?.scores?.variables ?? []
  // Every tag archetypes or themes use: what a theme can like
  const known = [...new Set([...archetypes.flatMap((a) => a.tags ?? []), ...guidance.tags.map((t) => t.key), ...guidance.themes.flatMap((t) => Object.keys(t.tags))])].sort()
  const tagName = (key: string) => guidance.tags.find((t) => t.key === key)?.name || key
  const themes = guidance.themes
  const theme = (i: number, changes: Partial<GuidanceTheme>, save = true) => {
    const next = { ...guidance, themes: themes.map((t, j) => (j === i ? { ...t, ...changes } : t)) }
    if (save) commitAll(next); else setGuidance(next)
  }
  const add = () => {
    commitAll({ ...guidance, themes: [...themes, { key: '', name: `Theme ${themes.length + 1}`, pitch: '', text: '', difficulty: 1, tags: {}, plan: [], scores: {} }] })
    setOpen(themes.length)
  }
  const move = <T,>(list: T[], i: number, by: number): T[] => {
    const next = [...list]
    const [item] = next.splice(i, 1)
    next.splice(Math.max(0, Math.min(list.length - 1, i + by)), 0, item)
    return next
  }
  return (
    <div className="tpl-creation tpl-guidance">
      {error && <div className="error rules-error">{error} <span className="small">Not saved yet.</span></div>}
      <p className="muted small">Help for whoever builds a character. A player picks a theme first ("I want to be a…"); every choice after it shows
        the theme's plan first, then what shares its tags, with the reason. It's advice only: the rules decide what's allowed.
        Give archetypes their tags in Archetypes → an archetype → Rules.</p>

      <h3>Themes <span className="muted small">{themes.length}</span></h3>
      <div className="rules-list">
        {themes.map((t, i) => (
          <div key={i} className="rules-item">
            <div className="rules-row">
              <button type="button" className="small ghost" aria-expanded={open === i} aria-label={`${open === i ? 'Close' : 'Open'} ${t.name}`} onClick={() => setOpen(open === i ? null : i)}>{open === i ? '▾' : '▸'}</button>
              <label>Name<input value={t.name} onChange={(e) => theme(i, { name: e.target.value }, false)} onBlur={() => commitAll()} /></label>
              <label className="grow">Pitch <span className="muted small">(one line)</span><input value={t.pitch} onChange={(e) => theme(i, { pitch: e.target.value }, false)} onBlur={() => commitAll()} /></label>
              <span className="muted small">{t.plan.length} in its plan</span>
              <button className="small ghost" disabled={i === 0} aria-label={`Move ${t.name} up`} onClick={() => { commitAll({ ...guidance, themes: move(themes, i, -1) }); setOpen(null) }}>↑</button>
              <button className="small ghost danger" aria-label={`Delete the theme ${t.name}`} onClick={() => { commitAll({ ...guidance, themes: themes.filter((_, j) => j !== i) }); setOpen(null) }}>✕</button>
            </div>
            {open === i && (
              <>
                <label>What it plays like <span className="muted small">(a few sentences: what to take and why)</span>
                  <textarea rows={3} value={t.text} onChange={(e) => theme(i, { text: e.target.value }, false)} onBlur={() => commitAll()} /></label>
                <PictureField value={t.picture} onChange={(picture) => theme(i, { picture })} />
                <div className="rules-row">
                  <label>How hard it is to play
                    <select value={t.difficulty} onChange={(e) => theme(i, { difficulty: Number(e.target.value) })}>
                      {DIFFICULTY.map((word, n) => <option key={word} value={n + 1}>{word}</option>)}
                    </select></label>
                </div>
                <div className="field"><span className="field-label">The tags it likes <span className="muted small">(click: a little, more, most, off)</span></span>
                  <div className="chips">
                    {known.map((tag) => {
                      const weight = t.tags[tag] ?? 0
                      return <button key={tag} type="button" className={`chip ${weight ? 'on' : ''}`} aria-label={`${tagName(tag)}: weight ${weight}`}
                        onClick={() => {
                          const tags = { ...t.tags }
                          if (weight >= 3) delete tags[tag]; else tags[tag] = weight + 1
                          theme(i, { tags })
                        }}>{tagName(tag)}{weight ? ` ${'●'.repeat(weight)}` : ''}</button>
                    })}
                    {!known.length && <span className="muted small">No tags yet: add them to archetypes (their Rules), or to the words below.</span>}
                  </div>
                </div>
                <div className="field"><span className="field-label">Its plan <span className="muted small">(what it takes, in the order it takes it: "Fill in from its plan" follows this)</span></span>
                  <div className="rules-list">
                    {t.plan.map((step, j) => {
                      const found = archetypes.find((a) => a.key === step.key)
                      const set = (changes: Partial<GuidanceTheme['plan'][number]>, save = true) => theme(i, { plan: t.plan.map((s, k) => (k === j ? { ...s, ...changes } : s)) }, save)
                      return (
                        <div key={j} className="rules-row">
                          <select value={step.key} aria-label="An archetype of its plan" onChange={(e) => set({ key: e.target.value, level: 1 })}>
                            {categories.map((c) => (
                              <optgroup key={c.key} label={c.name}>
                                {archetypes.filter((a) => a.category === c.key).map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
                              </optgroup>
                            ))}
                          </select>
                          {(found?.max_level ?? 1) > 1 && <label className="rules-narrow">to level<NumberField value={step.level} min={1} max={found!.max_level} onCommit={(n) => n !== null && set({ level: n })} /></label>}
                          <label className="grow">Why <input value={step.note} onChange={(e) => set({ note: e.target.value }, false)} onBlur={() => commitAll()} /></label>
                          <button className="small ghost" disabled={j === 0} aria-label="Earlier in its plan" onClick={() => theme(i, { plan: move(t.plan, j, -1) })}>↑</button>
                          <button className="small ghost" disabled={j === t.plan.length - 1} aria-label="Later in its plan" onClick={() => theme(i, { plan: move(t.plan, j, 1) })}>↓</button>
                          <button className="small ghost danger" aria-label="Take it out of its plan" onClick={() => theme(i, { plan: t.plan.filter((_, k) => k !== j) })}>✕</button>
                        </div>
                      )
                    })}
                    <div><button className="small" disabled={!archetypes.length} onClick={() => theme(i, { plan: [...t.plan, { key: archetypes[0].key, level: 1, note: '' }] })}>＋ Archetype</button></div>
                  </div>
                </div>
                {scoreKeys.length > 0 && (
                  <div className="field"><span className="field-label">The scores it suggests <span className="muted small">(empty: none)</span></span>
                    <div className="rules-row">
                      {scoreKeys.map((key) => (
                        <label key={key} className="rules-narrow">{names[key] ?? key}
                          <NumberField value={t.scores[key] ?? null} empty={null} onCommit={(n) => {
                            const scores = { ...t.scores }
                            if (n === null) delete scores[key]; else scores[key] = n
                            theme(i, { scores })
                          }} /></label>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ))}
        <div><button className="small" onClick={add}>＋ Theme</button></div>
      </div>

      <h3>Words for tags</h3>
      <p className="muted small">How a tag reads where it's shown ("Fits Pack Alpha: Support, Howl"). A tag without words shows as it's written.</p>
      <div className="rules-list">
        {guidance.tags.map((tag, i) => {
          const set = (changes: Partial<Guidance['tags'][number]>, save = true) => {
            const next = { ...guidance, tags: guidance.tags.map((x, j) => (j === i ? { ...x, ...changes } : x)) }
            if (save) commitAll(next); else setGuidance(next)
          }
          return (
            <div key={i} className="rules-row rules-item">
              <label className="rules-narrow">Tag<input value={tag.key} onChange={(e) => set({ key: e.target.value.toLowerCase() }, false)} onBlur={() => commitAll()} /></label>
              <label>Name<input value={tag.name} onChange={(e) => set({ name: e.target.value }, false)} onBlur={() => commitAll()} /></label>
              <label className="grow">What it means<input value={tag.text} onChange={(e) => set({ text: e.target.value }, false)} onBlur={() => commitAll()} /></label>
              <button className="small ghost danger" aria-label={`Delete the words for ${tag.key}`} onClick={() => commitAll({ ...guidance, tags: guidance.tags.filter((_, j) => j !== i) })}>✕</button>
            </div>
          )
        })}
        <div className="button-row">
          {known.filter((k) => !guidance.tags.some((t) => t.key === k)).slice(0, 1).map((k) => (
            <button key={k} className="small" onClick={() => commitAll({ ...guidance, tags: [...guidance.tags, ...known.filter((x) => !guidance.tags.some((t) => t.key === x)).map((x) => ({ key: x, name: x.charAt(0).toUpperCase() + x.slice(1), text: '' }))] })}>＋ Words for every tag in use</button>
          ))}
          <button className="small" onClick={() => commitAll({ ...guidance, tags: [...guidance.tags, { key: `tag ${guidance.tags.length + 1}`, name: '', text: '' }] })}>＋ Tag</button>
        </div>
      </div>
    </div>
  )
}
