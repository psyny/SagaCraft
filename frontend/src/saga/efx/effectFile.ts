/**
 * Plan 143: one effect as a file, to carry between Sagas: an EFX environment, a map weather, an action effect or a
 * fog preset. The file is made in the browser from what the page already holds, and importing one makes a new
 * effect through the ordinary "new" request, so the server checks it like anything typed in. A file never holds
 * a Saga's uploads (an environment's pictures are left out) nor what an action effect plays for (the template's
 * keys are the Saga's own). Pure, but `download`.
 */
export type EffectFileType = 'environment' | 'action_effect' | 'fog_preset'
export interface EffectFile {
  sagacraft: 'effect'
  version: 1
  type: EffectFileType
  /** An environment's kind: stage, weather (world maps), local_weather (local maps). */
  kind?: string
  name: string
  data: Record<string, unknown>
}

const WHAT: Record<string, string> = {
  environment: 'an environment', action_effect: 'an action effect', fog_preset: 'a fog preset',
  'environment:stage': 'an environment', 'environment:weather': 'a world map weather', 'environment:local_weather': 'a local map weather',
}

export function effectFile(type: EffectFileType, name: string, data: Record<string, unknown>, kind?: string): EffectFile {
  return { sagacraft: 'effect', version: 1, type, ...(kind ? { kind } : {}), name, data }
}

/** A layer of an environment without the Saga's uploads: each picture setting emptied, its address dropped. */
export function withoutPictures<T>(layer: T): T {
  const out = JSON.parse(JSON.stringify(layer ?? { effects: [] })) as { effects?: { params?: Record<string, unknown> }[] }
  for (const effect of out.effects ?? []) {
    const params = effect.params
    if (!params) continue
    for (const key of Object.keys(params)) {
      if (!key.endsWith('_url')) continue
      delete params[key]
      params[key.slice(0, -4)] = null
    }
  }
  return out as T
}

export function fileName(file: Pick<EffectFile, 'name' | 'type'>): string {
  const slug = file.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'effect'
  return `${slug}.${file.type.replace('_', '-')}.json`
}

/** Reads a file's text as an effect of this type (and kind); throws with words for the user. */
export function parseEffectFile(text: string, type: EffectFileType, kind?: string): EffectFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This is not an effect file')
  }
  const file = raw as Partial<EffectFile> | null
  if (!file || typeof file !== 'object' || file.sagacraft !== 'effect' || typeof file.type !== 'string'
    || !file.data || typeof file.data !== 'object' || Array.isArray(file.data)) throw new Error('This is not an effect file')
  const wanted = kind ? `${type}:${kind}` : type, got = file.type === 'environment' ? `${file.type}:${file.kind ?? 'stage'}` : file.type
  if (file.type !== type || (kind && (file.kind ?? 'stage') !== kind)) {
    throw new Error(`This file is ${WHAT[got] ?? 'another kind of effect'}, not ${WHAT[wanted]}`)
  }
  return { sagacraft: 'effect', version: 1, type, ...(kind ? { kind } : {}), name: typeof file.name === 'string' ? file.name.slice(0, 80) : '', data: file.data }
}

export function download(file: EffectFile): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(file)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const readText = (file: File): Promise<string> => typeof file.text === 'function' ? file.text()
  : new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('The file could not be read')); r.readAsText(file) })
