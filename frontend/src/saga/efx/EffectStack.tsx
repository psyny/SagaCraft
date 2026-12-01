import { useState } from 'react'
import type { EfxCatalog, EfxEffect, EfxLayer, EfxLayerKey, EfxParamSpec, Environment } from '../../api/types'
import ImageUploader from '../../components/imageEditor/ImageUploader'
import Modal from '../../components/Modal'
import Segmented from '../../components/Segmented'
import { fixedNumber, numericRange } from '../../efx/variation'
import { useSaga } from '../SagaContext'
import NumberField from './NumberField'
import RangeField from './RangeField'

const LAYERS: EfxLayerKey[] = ['far', 'near', 'fore']
const WEATHER_LAYERS: EfxLayerKey[] = ['near', 'fore']
const LAYER_SHORT: Record<EfxLayerKey, string> = { far: 'Far background', near: 'Near background', fore: 'Foreground' }
const newId = () => Math.random().toString(36).slice(2, 10)

function ParamField({ spec, value, onChange, onUpload }: {
  spec: EfxParamSpec
  value: unknown
  onChange: (value: unknown) => void
  onUpload: () => void
}) {
  if (spec.type === 'number') {
    const fixed = fixedNumber(value, fixedNumber(spec.default, spec.min ?? 0))
    if (spec.mode === 'period') {
      return <label className="efx-period">{spec.label}
        <span><NumberField label={spec.label} min={spec.min} max={spec.max} step={spec.step} value={fixed} onChange={onChange} /> s</span>
      </label>
    }
    if (spec.mode === 'number') {
      return (
        <div className="efx-fixed">
          <label>{spec.label}
            <NumberField label={spec.label} min={spec.min} max={spec.max} step={spec.step} value={fixed} onChange={onChange} />
          </label>
          {spec.key === 'seed' && <button type="button" className="small" onClick={() => {
            const low = spec.min!, span = spec.max! - low
            onChange(low + ((fixed - low + 1 + Math.floor(Math.random() * span)) % (span + 1)))
          }}>Randomize</button>}
        </div>
      )
    }
    if (spec.mode === 'slider') {
      return (
        <label className="efx-single-slider">
          <span>{spec.label}<output>{fixed}</output></span>
          <input type="range" aria-label={spec.label} min={spec.min} max={spec.max} step={spec.step} value={fixed}
            onChange={(e) => onChange(e.target.valueAsNumber)} />
        </label>
      )
    }
    return <RangeField label={spec.label} min={spec.min!} max={spec.max!} step={spec.step}
      value={numericRange(value ?? spec.default) ?? [fixed, fixed]} onChange={onChange} />
  }
  if (spec.type === 'color') {
    return (
      <label className="efx-param efx-color">{spec.label}
        <input type="color" value={String(value ?? spec.default)} onChange={(e) => onChange(e.target.value)} aria-label={spec.label} />
      </label>
    )
  }
  if (spec.type === 'bool') {
    return <label className="check efx-param"><input type="checkbox" checked={Boolean(value ?? spec.default)} onChange={(e) => onChange(e.target.checked)} /> {spec.label}</label>
  }
  if (spec.type === 'choice') {
    const options = spec.options ?? []
    return (
      <div className="efx-param efx-choice">
        <span className="field-label">{spec.label}</span>
        {options.length <= 4 ? <Segmented value={String(value ?? spec.default)} options={options} onChange={onChange} /> : (
          <select aria-label={spec.label} value={String(value ?? spec.default)} onChange={(e) => onChange(e.target.value)}>
            {options.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        )}
      </div>
    )
  }
  return (
    <div className="efx-param efx-image">
      <span className="field-label">{spec.label}</span>
      <button className="small" onClick={onUpload}>{value ? 'Change picture…' : 'Upload a picture…'}</button>
      {Boolean(value) && <button className="small ghost" onClick={() => onChange(null)}>Remove</button>}
    </div>
  )
}

const GROUPS: Record<string, [string, string[]][]> = {
  sky: [
    ['Sky', ['time', 'stars']],
    ['Sun and moon', ['sun', 'moon', 'height', 'body_x', 'body_size', 'glow', 'moon_phase']],
    ['Clouds', ['cloud_style', 'clouds', 'cloud_scale', 'cloud_height', 'cloud_motion', 'wind', 'billow']],
  ],
  landscape: [
    ['', ['seed', 'color', 'haze']],
    ['Mountains', ['mountains', 'mountain_style', 'mountain_height', 'mountain_height_drop', 'mountain_detail', 'mountain_density',
      'mountain_layers', 'mountain_color', 'mountain_haze', 'mountain_fog', 'mountain_fog_color', 'mountain_vary']],
    ['Hills', ['hills', 'hill_style', 'valley', 'hill_height', 'hill_detail', 'hill_haze', 'hill_vary']],
    ['Forest', ['forest', 'forest_style', 'tree_density', 'tree_layers', 'tree_size', 'tree_spread', 'tree_inverse_spread', 'forest_color', 'forest_haze', 'forest_vary']],
    ['Settlement', ['buildings', 'building_style', 'building_density', 'building_layers', 'building_size', 'building_spread', 'building_inverse_spread',
      'building_color', 'building_haze', 'windows', 'window_color', 'window_bloom', 'building_vary']],
    ['Water', ['water', 'waterfalls', 'water_style', 'water_color', 'water_level', 'roughness', 'water_motion', 'water_direction', 'water_vary']],
  ],
  abstract: [
    ['Light', ['style', 'color_a', 'color_b', 'size', 'speed']],
    ['Lens', ['aperture', 'focus', 'depth', 'bloom', 'scatter']],
  ],
  weather: [
    ['Particles', ['kind', 'leaf_style', 'color', 'size', 'depth', 'opacity', 'length']],
    ['Motion', ['wind', 'chaos', 'speed', 'lightning']],
  ],
}

function settingValue(effect: EfxEffect, key: string, settings: EfxParamSpec[]): unknown {
  const current = effect.params[key]
  if (current != null) return current
  const spec = settings.find((field) => field.key === key)
  if (spec?.mode === 'period') return effect.vary
  return spec?.inherit ? settingValue(effect, spec.inherit, settings) : spec?.default
}

function visibleSetting(effect: EfxEffect, spec: EfxParamSpec, settings: EfxParamSpec[]) {
  const value = (key: string) => settingValue(effect, key, settings)
  const key = spec.key
  if (effect.kind === 'sky') {
    const night = value('time') === 'night'
    const body = value(night ? 'moon' : 'sun')
    if (key === 'stars') return value('time') !== 'day'
    if (key === 'sun') return !night
    if (key === 'moon') return night
    if (key === 'moon_phase') return night && body
    if (['height', 'body_x', 'body_size', 'glow'].includes(key)) return body
    if (key === 'wind') return value('cloud_motion') !== 'still'
    if (key === 'billow') return value('cloud_motion') === 'billow'
  }
  if (effect.kind === 'space' && ['planet_color', 'planet_size'].includes(key)) return Boolean(value('planet'))
  if (effect.kind === 'weather') {
    if (key === 'length') return ['rain', 'storm', 'hail', 'wind', 'embers', 'sandstorm'].includes(String(value('kind')))
    if (key === 'leaf_style') return value('kind') === 'leaves'
    if (key === 'lightning') return value('kind') === 'storm'
  }
  if (effect.kind === 'landscape') {
    if (key.startsWith('mountain_')) return value('mountains')
    if (key.startsWith('hill_')) return value('hills') || value('valley') || (value('water') && value('water_style') === 'river')
    if (key.startsWith('forest_') || key.startsWith('tree_')) return value('forest')
    if (key.startsWith('building_') || key.startsWith('window')) return value('buildings')
    if (['water_style', 'water_level', 'roughness', 'water_direction'].includes(key)) return value('water')
    if (['water_color', 'water_motion', 'water_vary'].includes(key)) return value('water') || value('waterfalls')
  }
  if (effect.kind === 'abstract' && ['aperture', 'focus', 'depth', 'bloom', 'scatter'].includes(key)) return value('style') === 'bokeh'
  return true
}

function EffectEditor({ effect, catalog, weather, onChange }: {
  effect: EfxEffect; catalog: EfxCatalog; weather: boolean; onChange: (effect: EfxEffect) => void
}) {
  const { sagaId } = useSaga()
  const def = catalog.effects[effect.kind]
  const [uploading, setUploading] = useState<string | null>(null)
  const set = (key: string, value: unknown) => onChange({ ...effect, params: { ...effect.params, [key]: value,
    ...(value === null ? { [`${key}_url`]: null } : {}) } })
  if (!def) return null
  const specs = def.params.filter((spec) => visibleSetting(effect, spec, def.params))
  const grouping = GROUPS[effect.kind] ?? []
  const groups = grouping.map(([name, keys]) => ({
    name, specs: keys.flatMap((key) => specs.filter((spec) => spec.key === key)),
  }))
  const additional = specs.filter((spec) => !grouping.some(([, keys]) => keys.includes(spec.key)))
  if (additional.length) groups.push({ name: '', specs: additional })
  const activeRanges = effect.intensity[0] !== effect.intensity[1] || specs.some((spec) => {
    const range = numericRange(effect.params[spec.key])
    return spec.mode === 'animated' && range && range[0] !== range[1]
  })
  const renderField = (spec: EfxParamSpec) => <ParamField key={spec.key}
    spec={weather && effect.kind === 'weather' && spec.key === 'kind'
      ? { ...spec, options: spec.options?.filter(([key]) => !catalog.stage_weather?.includes(key)) } : spec}
    value={settingValue(effect, spec.key, def.params)} onChange={(v) => set(spec.key, v)} onUpload={() => setUploading(spec.key)} />
  const intensity = def.intensity && <RangeField label={def.intensity === 'Clouds' ? 'Cloud cover' : def.intensity}
    min={0} max={100} value={effect.intensity} onChange={(intensity) => onChange({ ...effect, intensity })} />
  return (
    <section className="efx-effect" aria-label={def.name}>
      <h2>{def.name} settings</h2>
      {intensity && effect.kind !== 'landscape' && (
        <div className="efx-motion">
          {intensity}
          <label className="efx-period">Variation interval
            <span><NumberField label="Variation interval" min={0} max={catalog.max_vary} step={0.1} value={effect.vary}
              onChange={(vary) => onChange({ ...effect, vary })} /> s</span>
          </label>
          {activeRanges && !effect.vary && <p className="muted small">Ranges hold their midpoint at 0 s.</p>}
        </div>
      )}
      {groups.filter((group) => group.specs.length).map(({ name, specs: fields }) => {
        if (!name) return <div key="settings" className="efx-params">{fields.map(renderField)}</div>
        const wind = effect.kind === 'landscape' && name === 'Forest' && settingValue(effect, 'forest', def.params)
        return <details key={name} className="efx-group" open>
          <summary>{name}</summary>
          <div className="efx-params">
            {fields.flatMap((spec) => wind && spec.key === 'forest_vary'
              ? [<div key="forest-wind">{intensity}</div>, renderField(spec)] : [renderField(spec)])}
          </div>
        </details>
      })}
      {uploading && (
        <Modal open wide title="Environment picture" onClose={() => setUploading(null)}>
          <ImageUploader sagaId={sagaId} category="efx" defaultRatio="16:9" onCancel={() => setUploading(null)}
            onUploaded={(file) => { onChange({ ...effect, params: { ...effect.params, [uploading]: file.id, [`${uploading}_url`]: file.url } }); setUploading(null) }} />
        </Modal>
      )}
    </section>
  )
}

export default function EffectStack({ env, catalog, weather, onChange }: {
  env: Environment; catalog: EfxCatalog; weather: boolean; onChange: (v: Environment) => void
}) {
  const layers = weather ? WEATHER_LAYERS : LAYERS
  const [layer, setLayer] = useState<EfxLayerKey>(() => layers.find((key) => env[key].effects.length) ?? layers[0])
  const value = env[layer]
  const [selected, setSelected] = useState<string>()
  const index = Math.max(0, value.effects.findIndex((e) => e.id === selected))
  const effect = value.effects[index]
  const change = (next: EfxLayer) => onChange({ ...env, [layer]: next })
  const set = (effects: EfxEffect[]) => change({ ...value, effects })
  const add = (kind: string) => {
    const def = catalog.effects[kind]
    if (!def) return
    const params = Object.fromEntries(def.params.map((p) => [p.key, p.default]))
    const id = newId()
    set([...value.effects, { id, kind, params, intensity: def.intensity ? [40, 60] : [50, 50], vary: def.intensity ? 60 : 0 }])
    setSelected(id)
  }
  const move = (by: number) => {
    const next = [...value.effects]
    next.splice(index + by, 0, next.splice(index, 1)[0])
    set(next)
  }
  const kinds = (weather ? catalog.weather_layers[layer] : catalog.layers[layer]) ?? []
  const [low, high, fallback] = catalog.weather_height ?? [0.1, 4, 1]
  return (
    <aside className="efx-sidebar" aria-label="Effects editor">
      <section className="efx-stack" aria-label="Environment layers">
        <div className="efx-layer-tabs" aria-label="Layers">
          {layers.map((key) => (
            <button type="button" key={key} aria-pressed={layer === key} onClick={() => { setLayer(key); setSelected(undefined) }}>
              {weather ? catalog.weather_layer_names[key] : LAYER_SHORT[key]} <span>{env[key].effects.length}</span>
            </button>
          ))}
        </div>
        <div className="efx-stack-body">
          {weather && layer === 'near' && (
            <label className="efx-period">Height among the map
              <span><NumberField label="Height among the map" min={low} max={high} step={0.1} value={value.height ?? fallback}
                onChange={(height) => change({ ...value, height })} /> tiles</span>
            </label>
          )}
          {value.effects.length > 0 && <div className="efx-effect-list" aria-label="Effects in drawing order">
            {value.effects.map((item) => {
              const def = catalog.effects[item.kind]
              const choice = def?.params.find((p) => ['style', 'kind', 'time'].includes(p.key))
              const name = choice?.options?.find(([key]) => key === (item.params[choice.key] ?? choice.default))?.[1]
              return <button type="button" key={item.id} aria-pressed={item.id === effect?.id} onClick={() => setSelected(item.id)}>
                <strong>{def?.name ?? item.kind}</strong>{name && <span>{name}</span>}
              </button>
            })}
          </div>}
          <div className="efx-stack-actions">
            <select aria-label="Add effect" value="" disabled={value.effects.length >= catalog.max_effects} onChange={(e) => add(e.target.value)}>
              <option value="">{value.effects.length >= catalog.max_effects ? 'Layer full' : '+ Add effect…'}</option>
              {kinds.map((kind) => <option key={kind} value={kind}>{catalog.effects[kind].name}</option>)}
            </select>
            {effect && <div className="button-row">
              <button type="button" className="small ghost" disabled={index === 0} onClick={() => move(-1)} aria-label="Move selected effect back" title="Move back">↑</button>
              <button type="button" className="small ghost" disabled={index === value.effects.length - 1} onClick={() => move(1)} aria-label="Move selected effect forward" title="Move forward">↓</button>
              <button type="button" className="small ghost danger" onClick={() => set(value.effects.filter((e) => e.id !== effect.id))} aria-label="Remove selected effect" title="Remove effect">×</button>
            </div>}
          </div>
        </div>
      </section>
      {effect && <EffectEditor key={effect.id} effect={effect} catalog={catalog} weather={weather}
        onChange={(e) => set(value.effects.map((item) => item.id === e.id ? e : item))} />}
    </aside>
  )
}
