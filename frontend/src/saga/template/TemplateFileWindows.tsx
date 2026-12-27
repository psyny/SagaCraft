/** The Template page's file windows (plan 99): what a template file holds, part by part, and what each part does on
 *  import (skipped, added to what the Saga has, or taking its place); which parts an export carries. */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import type { ImportPreview, PartMode, SagaTemplateView, TemplateFile, TemplatePart, TemplateSource } from '../../api/types'
import Modal from '../../components/Modal'

export const PARTS: TemplatePart[] = ['rules', 'game', 'display', 'starting']
export const PART_WORDS: Record<TemplatePart, { name: string; holds: string }> = {
  rules: { name: 'Rules', holds: 'What a character, item or place is: variables, types, archetypes, how characters are built' },
  game: { name: 'Game', holds: 'What happens in play: actions, conditions, movement on maps, who sees and edits each variable' },
  display: { name: 'Display', holds: 'How characters and items look: display templates' },
  starting: { name: 'Starting content', holds: 'What a new Saga starts with: groups, Actors Scene tabs, dice rolls, the calendar, new maps, fog presets, EFX environments, Stages' },
}
const MODE_WORDS: Record<PartMode, { name: string; hint: string }> = {
  skip: { name: 'Skip', hint: 'Left as this Saga has it' },
  add: { name: 'Add', hint: "This Saga keeps what it has and gets what it lacks" },
  replace: { name: 'Replace', hint: "The file's takes the place of this Saga's" },
}
const COUNT_WORDS: Record<string, [string, string]> = {
  variables: ['variable', 'variables'], types: ['type', 'types'], archetypes: ['archetype', 'archetypes'], actions: ['action', 'actions'],
  conditions: ['condition', 'conditions'], display_templates: ['display template', 'display templates'], stages: ['Stage', 'Stages'],
  environments: ['EFX environment', 'EFX environments'], fog_presets: ['fog preset', 'fog presets'], groups: ['character group', 'character groups'],
}

/** "12 variables, 3 types": a part's numbers in words. */
export function countWords(counts: Record<string, number> | undefined): string {
  const said = Object.entries(counts || {}).filter(([, n]) => n > 0).map(([key, n]) => `${n} ${(COUNT_WORDS[key] ?? [key, key])[n === 1 ? 0 : 1]}`)
  return said.length ? said.join(', ') : 'nothing to count'
}

/** A picked file or built-in template, before it's imported: each part it holds, with what to do with it. */
export function ImportWindow({ sagaId, source, onClose, onDone }: {
  sagaId: number; source: TemplateSource; onClose: () => void; /** `replaced`: the names of the parts that took the Saga's place. */
  onDone: (result: SagaTemplateView & { added: Record<string, number> }, replaced: string[]) => void
}) {
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [modes, setModes] = useState<Partial<Record<TemplatePart, PartMode>> | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    api.importPreview(sagaId, source, modes).then((p) => { if (live) { setPreview(p); setError('') } }).catch((e: Error) => live && setError(e.message))
    return () => { live = false }
  }, [sagaId, source, modes])
  const chosen = modes ?? preview?.modes
  const nothing = !preview || preview.parts.every((p) => (chosen?.[p] ?? 'skip') === 'skip')
  const go = async () => {
    setBusy(true)
    try {
      onDone(await api.importTemplate(sagaId, source, chosen), PARTS.filter((p) => chosen?.[p] === 'replace').map((p) => PART_WORDS[p].name))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open title={preview ? `Import "${preview.name}"` : 'Import a template'} onClose={onClose}>
      <div className="form tpl-import">
        {!preview && !error && <p className="muted">Reading the file…</p>}
        {preview && PARTS.map((part) => {
          const has = preview.parts.includes(part)
          const mode = has ? chosen?.[part] ?? 'skip' : 'skip'
          return (
            <div key={part} className={`tpl-import-part ${has ? '' : 'off'}`}>
              <div>
                <strong>{PART_WORDS[part].name}</strong>
                <div className="muted small">{has ? countWords(preview.summary[part]) : 'Not in this file'}</div>
              </div>
              {has && (
                <div className="chips" role="radiogroup" aria-label={`${PART_WORDS[part].name}: what to do`}>
                  {(Object.keys(MODE_WORDS) as PartMode[]).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={mode === m} title={MODE_WORDS[m].hint} className={`chip ${mode === m ? 'on' : ''}`}
                      onClick={() => setModes({ ...(chosen ?? {}), [part]: m })}>{MODE_WORDS[m].name}</button>
                  ))}
                </div>
              )}
              {has && <div className="muted small tpl-import-hint">{MODE_WORDS[mode].hint}.</div>}
            </div>
          )
        })}
        {preview?.problem && <div className="error">{preview.problem}</div>}
        {error && <div className="error">{error}</div>}
        <div className="button-row">
          <span className="muted small">Never this Saga's content: its characters, items, documents and places stay.</span>
          <span className="spacer" />
          <button className="primary" disabled={busy || nothing || !!preview?.problem} onClick={() => void go()}>Import</button>
        </div>
      </div>
    </Modal>
  )
}

/** Which parts the exported file carries. */
export function ExportWindow({ sagaId, onClose }: { sagaId: number; onClose: () => void }) {
  const [parts, setParts] = useState<TemplatePart[]>(PARTS)
  const [error, setError] = useState('')
  const download = async () => {
    try {
      const doc: TemplateFile = await api.exportTemplate(sagaId, parts.length === PARTS.length ? undefined : parts)
      const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${(doc.name || 'saga-template').replace(/[^\w-]+/g, '-').toLowerCase()}.sagacraft.json`
      a.click()
      URL.revokeObjectURL(url)
      onClose()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Modal open title="Export the template" onClose={onClose}>
      <div className="form tpl-import">
        {PARTS.map((part) => (
          <label key={part} className="check tpl-import-part">
            <input type="checkbox" checked={parts.includes(part)} onChange={(e) => setParts(PARTS.filter((p) => (p === part ? e.target.checked : parts.includes(p))))} />
            <span><strong>{PART_WORDS[part].name}</strong><span className="muted small"> {PART_WORDS[part].holds}</span></span>
          </label>
        ))}
        {error && <div className="error">{error}</div>}
        <div className="button-row"><span className="spacer" /><button className="primary" disabled={!parts.length} onClick={() => void download()}>⇩ Download</button></div>
      </div>
    </Modal>
  )
}
