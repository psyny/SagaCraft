/**
 * A character group's alliances (plan 62), in its editor's Alliances tab: with each other group, **Allies**,
 * **Neutral** (none set) or **Enemies**, as a list (each change saved at once) or a graph around the group (how many
 * steps out). Only direct alliances count for movement (an ally's enemy isn't the group's); neutral counts as allied.
 * Player parties start as enemies of the other groups and allies of each other.
 */
import { useMemo, useState } from 'react'
import type { AllianceState, CharacterGroup, GraphData } from '../api/types'
import Segmented from '../components/Segmented'
import RelationshipGraph from './lore/graph/RelationshipGraph'

type State = AllianceState | 'neutral'
const STATES: [State, string][] = [['ally', 'Allies'], ['neutral', 'Neutral'], ['enemy', 'Enemies']]
const EDGE_COLORS: Record<AllianceState, string> = { ally: '#5fae7a', enemy: '#e2604f' }

/** Pure: the alliance graph around a group, `hops` steps out (0: every group): groups as nodes, alliances as edges. */
export function allianceGraph(groups: CharacterGroup[], center: number, hops: number): GraphData {
  const pairs = new Map<string, { a: number; b: number; state: AllianceState }>()
  for (const g of groups) {
    for (const [other, state] of Object.entries(g.alliances ?? {})) {
      const a = Math.min(g.id, Number(other)), b = Math.max(g.id, Number(other))
      pairs.set(`${a}-${b}`, { a, b, state })
    }
  }
  const ids = new Set(groups.map((g) => g.id))
  let shown = new Set(ids)
  if (hops > 0) {
    shown = new Set([center])
    let edge = [center]
    for (let i = 0; i < hops; i++) {
      const next: number[] = []
      for (const { a, b } of pairs.values()) {
        for (const [x, y] of [[a, b], [b, a]]) if (edge.includes(x) && !shown.has(y) && ids.has(y)) { shown.add(y); next.push(y) }
      }
      edge = next
    }
  }
  return {
    nodes: groups.filter((g) => shown.has(g.id)).map((g) => ({
      id: `g${g.id}`, resource_id: null, kind: null, type: null, name: g.name, icon: null, hidden: false, start: g.id === center, color: g.color,
    })),
    edges: [...pairs.values()].filter((p) => shown.has(p.a) && shown.has(p.b)).map((p) => ({
      id: `a${p.a}-${p.b}`, relationship_id: null, from: `g${p.a}`, to: `g${p.b}`, label: p.state === 'ally' ? 'Allies' : 'Enemies',
      inverse: '', directed: false, reference: false, group_id: null, created_role: null, note: '', start: null, end: null, type_ref: null, color: EDGE_COLORS[p.state],
    })),
  }
}

export default function GroupAlliances({ group, groups, onSet }: {
  group: CharacterGroup
  groups: CharacterGroup[]
  onSet: (other: number, state: State) => void
}) {
  const [view, setView] = useState<'list' | 'graph'>('list')
  const [hops, setHops] = useState(1)
  const others = groups.filter((g) => g.id !== group.id)
  const mine = group.alliances ?? {}
  const graph = useMemo(() => allianceGraph(groups, group.id, hops), [groups, group.id, hops])
  return (
    <div className="group-alliances">
      <div className="group-alliances-head">
        <Segmented value={view} options={[['list', 'List'], ['graph', 'Graph']]} onChange={setView} />
        {view === 'graph' && (
          <label className="inline">Steps out
            <select value={hops} onChange={(e) => setHops(Number(e.target.value))} aria-label="Steps out">
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              <option value={0}>Every group</option>
            </select>
          </label>
        )}
        <span className="muted small">Only direct alliances count in moves (an ally's enemy isn't yours); neutral counts as allied.</span>
      </div>
      {view === 'list' ? (
        others.length === 0 ? <p className="muted">No other groups yet.</p> : (
          <ul className="alliance-list">
            {others.map((g) => {
              const state: State = mine[String(g.id)] ?? 'neutral'
              return (
                <li key={g.id} className={`alliance-row state-${state}`}>
                  <span className="color-dot" style={{ background: g.color }} />
                  <span className="alliance-name">{g.name}{g.player_party && <span className="muted small"> · player party</span>}</span>
                  <Segmented<State> value={state} options={STATES} onChange={(next) => next !== state && onSet(g.id, next)} />
                </li>
              )
            })}
          </ul>
        )
      ) : (
        <RelationshipGraph data={graph} className="alliance-graph" />
      )}
    </div>
  )
}
