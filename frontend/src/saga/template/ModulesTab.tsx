/** Template › Modules (plan 121): the parts of the template this Saga keeps on or off. A module that asks for a
 *  declaration (a book's spells: owning the book) goes on only once it's made. */
import { useState } from 'react'
import type { TemplateModule } from '../../api/types'
import { EchoCheck } from '../../components/EchoControls'
import type { Run } from './TypesTab'

export default function ModulesTab({ modules, run }: { modules: TemplateModule[]; run: Run }) {
  const [asking, setAsking] = useState<string | null>(null)
  const byKey = new Map(modules.map((m) => [m.key, m]))
  const groups: [string, TemplateModule[]][] = []
  for (const module of modules) {
    const name = module.group || 'Modules'
    const found = groups.find(([g]) => g === name)
    if (found) found[1].push(module)
    else groups.push([name, [module]])
  }
  const set = (module: TemplateModule, on: boolean) => {
    if (on && module.declaration && !module.declared) setAsking(module.key)
    else void run('module.set', { key: module.key, on })
  }
  return (
    <div className="tpl-modules">
      <p className="muted small">What this Saga plays with. Turning a module off takes what it holds (classes, spells, actions, conditions) out of this
        Saga's game; turning it on brings it back.</p>
      {groups.map(([group, list]) => (
        <section key={group} className="tpl-col">
          <h3>{group} <span className="muted small">{list.filter((m) => m.on).length} of {list.length} on</span></h3>
          {list.map((module) => {
            const missing = module.requires.filter((key) => !byKey.get(key)?.on).map((key) => byKey.get(key)?.name ?? key)
            const needed = modules.filter((m) => m.on && m.requires.includes(module.key)).map((m) => m.name)
            return (
              <div key={module.key} className={`tpl-module ${module.on ? 'on' : ''}`}>
                <label className="tpl-module-head">
                  <EchoCheck checked={module.on} disabled={!module.on && missing.length > 0} aria-label={module.name}
                    onChange={(on) => set(module, on)} />
                  <strong>{module.name}</strong>
                  {module.description && <span className="muted small">{module.description}</span>}
                </label>
                {!module.on && missing.length > 0 && <span className="muted small">Needs {missing.join(', ')} on.</span>}
                {module.on && needed.length > 0 && <span className="muted small">Turning it off also turns off: {needed.join(', ')}.</span>}
                {module.on && module.declaration && <span className="muted small">Declared: “{module.declaration}”</span>}
                {asking === module.key && !module.on && (
                  <div className="tpl-module-declare" role="group" aria-label={`Declaration for ${module.name}`}>
                    <span>{module.declaration}</span>
                    <span className="button-row">
                      <button className="primary" onClick={() => { setAsking(null); void run('module.set', { key: module.key, on: true, declared: true }) }}>
                        I declare it: turn on</button>
                      <button onClick={() => setAsking(null)}>Cancel</button>
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
