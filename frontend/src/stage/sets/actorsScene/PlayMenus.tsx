/** Play view popups: what the DM can do at the table without leaving the Stage. */
import { EchoCheck, EchoSelect } from '../../../components/EchoControls'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../../api'
import type { StageSetView } from '../../../api/types'
import Segmented from '../../../components/Segmented'
import type { SetMenuProps, StageEditor } from '../../types'
import { sceneCommands, type SceneCommands } from './commands'
import { GAP } from './layout'
import { openAddCreatures, setPreparedTake } from './viewedTab'
import { FLOW_SHAPES, tabView, type ActorsSceneContent, type CardStyle, type Flow, type SceneTab, type Shape, type TabCard } from './types'

export const SHAPES: [Shape, string, string][] = [
  ['grid', '▦', 'Grid'],
  ['row', '▤', 'Row'],
  ['circle', '◌', 'Circle'],
  ['bar', '▭', 'Turn bar'],
  ['boundary', '◫', 'Boundary'],
  ['scatter', '⁘', 'Scatter'],
  ['standee', '♟', 'Standee'],
  ['free', '✥', 'Free'],
]

export function CardMenu({ card, set, tab, content, editor, commands, close, onOpenSheet, onConditions, onActions }: {
  card: TabCard
  set: StageSetView
  tab: SceneTab
  content: ActorsSceneContent
  editor: StageEditor
  commands: SceneCommands
  close: () => void
  onOpenSheet?: () => void
  /** Plan 76: the Conditions grid for this card's creature; an instance's actions (its own values). */
  onConditions?: () => void
  onActions?: () => void
}) {
  // A spotlit card isn't highlighted: stopping the spotlight leaves it as any other card
  const spotlit = tab.highlight_actor_id === card.id && tab.spotlight
  const highlighted = tab.highlight_actor_id === card.id && !spotlit
  const act = (action: () => Promise<unknown>) => {
    void action()
    close()
  }
  const playersSee = tab.id === content.active_tab
  return (
    <div className="menu">
      <div className="menu-title">
        {card.real_name}
        {card.player_name !== card.real_name && <span className="muted small"> · players see {card.player_name ?? '???'}</span>}
      </div>
      <button className={`menu-item ${highlighted ? 'on' : ''}`} onClick={() => act(() => commands.highlight(tab.id, highlighted ? null : card.id))}>
        <span className="menu-icon">★</span>{highlighted ? 'Remove highlight' : 'Highlight'}
      </button>
      <button className={`menu-item ${spotlit ? 'on' : ''}`} onClick={() => act(() => commands.highlight(tab.id, spotlit ? null : card.id, !spotlit))}>
        <span className="menu-icon">◐</span>{spotlit ? 'Stop spotlight' : 'Spotlight (dim the others)'}
      </button>
      <button
        className="menu-item"
        disabled={!editor.stage.is_live || card.hidden || !playersSee}
        title={!editor.stage.is_live ? 'Make this Stage live first' : card.hidden ? 'Reveal the card first' : undefined}
        onClick={() => act(() => editor.run(() => api.grabAttention(editor.sagaId, set.id, card.id)))}
      >
        <span className="menu-icon">◎</span>Grab attention
      </button>
      <button className="menu-item" onClick={() => act(() => commands.showCard(tab.id, card.id, Boolean(card.hidden)))}>
        <span className="menu-icon">{card.hidden ? '👁' : '⦸'}</span>{card.hidden ? 'Reveal to players' : 'Hide from players'}
      </button>
      {onConditions && (
        <button className="menu-item" onClick={onConditions}>
          <span className="menu-icon">✦</span>Conditions…
        </button>
      )}
      {onActions && (
        <button className="menu-item" onClick={onActions}>
          <span className="menu-icon">⚡</span>Actions…
        </button>
      )}
      {onOpenSheet && (
        <button className="menu-item" onClick={() => { onOpenSheet(); close() }}>
          <span className="menu-icon">❏</span>Open sheet
        </button>
      )}
      <TabsOfCard card={card} content={content} commands={commands} />
      <button className="menu-item subtle" onClick={() => {
        if (window.confirm(`Remove ${card.real_name ?? 'this card'} from the scene (every tab)?`)) act(() => editor.run(() => api.deleteActor(editor.sagaId, card.id)))
      }}>
        <span className="menu-icon">✕</span>Remove from the scene
      </button>
      {editor.openSettings && (
        <button className="menu-item subtle" onClick={() => { editor.openSettings!(set.id, card.id); close() }}>
          <span className="menu-icon">⚙</span>Card settings…
        </button>
      )}
    </div>
  )
}

/** Every tab has the scene's creatures: which tabs show this card to players, one click each. */
export function TabsOfCard({ card, content, commands }: { card: TabCard; content: ActorsSceneContent; commands: SceneCommands }) {
  return (
    <div className="menu-field">
      <span className="field-label">Shown in</span>
      <div className="chips">
        {content.tabs?.map((t) => {
          const on = Boolean(card.tabs?.[String(t.id)]?.shown)
          return (
            <button key={t.id} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => void commands.showCard(t.id, card.id, !on)}>
              {t.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

type SliderField = 'spacing' | 'spacing_y' | 'margin_top' | 'margin_sides' | 'neutral' | 'scatter' | 'card_size' | 'current_size' | 'float_distance' | 'float_speed'
  | 'standee_height' | 'standee_bar' | 'standee_negative' | 'standee_gap' | 'standee_group_gap' | 'order_seed'

/**
 * A layout slider (spacing, distance to top, neutral zone, scatter). Dragging it moves the cards on the DM's screen
 * right away (a local preview); the setting is saved, and sent to the players, when the slider is released.
 */
function LayoutSlider({ set, tab, editor, commands, field, label, help, min = 0, max, unit = 'px', step = 2 }: {
  set: StageSetView
  tab: SceneTab
  editor: StageEditor
  commands: SceneCommands
  field: SliderField
  label: string
  /** What the setting does, on the label's hover and its question mark. */
  help?: string
  min?: number
  max: number
  unit?: string
  step?: number
}) {
  const saved = Number(tab[field] ?? GAP)
  const [value, setValue] = useState(saved)
  const start = useRef<number | null>(null)
  // What the user set stays, on the slider and on the scene, while it is dragged and until the server has the last
  // change: an answer to an earlier change doesn't bring the old value back
  const pending = useRef(0)
  const mine = useRef(saved)
  useEffect(() => {
    if (start.current === null && pending.current === 0) { mine.current = saved; setValue(saved) } else if (saved !== mine.current) show(mine.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved])

  const show = (next: number) => {
    const changed = (t: SceneTab) => (t.id === tab.id ? { ...t, [field]: next } : t)
    editor.apply({
      ...editor.stage,
      sets: editor.stage.sets.map((s) => {
        if (s.id !== set.id) return s
        const c = s.content as ActorsSceneContent
        return { ...s, content: { ...c, tab: changed(c.tab), tabs: c.tabs?.map(changed) } }
      }),
    })
  }
  const preview = (next: number) => {
    if (start.current === null) start.current = saved
    mine.current = next
    setValue(next)
    show(next)
  }
  const commit = () => {
    const before = start.current
    start.current = null
    if (before === null || value === before) return
    pending.current += 1
    void Promise.resolve(commands.setTab(tab.id, { [field]: value })).catch(() => undefined).finally(() => { pending.current -= 1 })
  }

  return (
    <div className="menu-field slider">
      <span className="field-label" title={help}>
        {label}{help && <span className="help-dot" title={help} aria-label={help}>?</span>} <span className="muted">{value}{unit}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => preview(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  )
}

/** The styles a tab's cards can take: the card modes and the sheets (each laid out in the display templates). */
const CARD_STYLE_OPTIONS: [CardStyle, string][] = [['face', 'Face'], ['full', 'Full picture'], ['none', 'No picture'], ['informative', 'Sheet']]

function CardStyleField({ label, help, value, onChange }: { label: string; help?: string; value: CardStyle; onChange: (style: CardStyle) => void }) {
  return (
    <label className="menu-field">
      <span className="field-label" title={help}>{label}{help && <span className="help-dot" title={help} aria-label={help}>?</span>}</span>
      <EchoSelect className="small" value={value} title="Each style's layout is set in the display templates"
        onChange={(picked) => onChange(picked as CardStyle)}>
        {CARD_STYLE_OPTIONS.map(([style, name]) => <option key={style} value={style}>{name}</option>)}
      </EchoSelect>
    </label>
  )
}

/**
 * What the take shown uses for this tab. The layout: "Use tab options" (ticked, as a take starts: the tab's layout
 * and settings, the same in every take that uses them; unticked: this take's own layout type and settings, starting
 * from the tab's). The order: "Only in this take" (ticked: its own "order by").
 */
function OwnCheck({ tab, field, commands, several }: { tab: SceneTab; field: 'layout' | 'order_by'; commands: SceneCommands; several: boolean }) {
  const own = Boolean(tab.own?.includes(field))
  if (!several && !own) return null
  if (field === 'layout') {
    return (
      <label className="check small" title="Ticked: the tab's layout and settings, the same in every take that uses them. Unticked: this take has its own layout and settings">
        <EchoCheck checked={!own} onChange={(on) => void commands.ownTab(tab.id, field, !on)} />
        Use tab options
      </label>
    )
  }
  return (
    <label className="check small" title="Ticked: this take has its own. Unticked: the tab's, the same in every take">
      <EchoCheck checked={own} onChange={(on) => void commands.ownTab(tab.id, field, on)} />
      Only in this take
    </label>
  )
}

/** A tab's layout settings: shared by the Play menu and the Build side panel. */
export function TabLayoutSettings({ set, content, tab, editor, commands }: {
  set: StageSetView
  content: ActorsSceneContent
  tab: SceneTab
  editor: StageEditor
  commands: SceneCommands
}) {
  const keys = content.sort_keys || []
  const slider = { set, tab, editor, commands }
  const several = (content.takes?.length ?? 0) > 1 // one take: nothing to tell apart
  const standee = tab.shape === 'standee'
  return (
    <>
      <div className="menu-field stacked">
        <span className="field-label">Layout</span>
        <div className="menu-stack">
          <OwnCheck tab={tab} field="layout" commands={commands} several={several} />
          <div className="layout-picker">
            {SHAPES.map(([key, icon, label]) => (
              <button key={key} className={tab.shape === key ? 'on' : ''} onClick={() => void commands.setTab(tab.id, { shape: key })}>
                <span className="shape-icon">{icon}</span>{label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {FLOW_SHAPES.includes(tab.shape) && (
        <div className="menu-field">
          <span className="field-label">Initiative flow</span>
          <Segmented<Flow>
            value={tab.flow}
            options={[['static', 'Static'], ['rotate', 'Rotate (current first)']]}
            onChange={(flow) => void commands.setTab(tab.id, { flow })}
          />
        </div>
      )}
      {/* Plan 116: standees are drawn one way (the display templates' Standee mode), sized by the characters' heights */}
      {standee ? (
        <>
          <LayoutSlider {...slider} field="standee_height" label="Total height" help="How much of the scene's height the tallest character takes" min={10} max={100} unit="%" step={1} />
          <div className="menu-field">
            <span className="field-label" title="A character this tall, or taller, stands as tall as the total height; the others in proportion">Tallest character<span className="help-dot" title="A character this tall, or taller, stands as tall as the total height; the others in proportion">?</span></span>
            <input className="small seed-input" type="number" min={30} max={3000} aria-label="Tallest character (cm)" key={tab.standee_max} defaultValue={tab.standee_max ?? 200}
              onBlur={(e) => { const cm = Math.max(30, Math.min(3000, Math.round(Number(e.target.value) || 0))); if (cm !== (tab.standee_max ?? 200)) void commands.setTab(tab.id, { standee_max: cm }) }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            <span className="muted small">cm</span>
          </div>
          <LayoutSlider {...slider} field="standee_bar" label="Status bar height" max={400} step={2} />
          <LayoutSlider {...slider} field="standee_negative" label="Negative height" help="How much of each character's bottom stays out of the scene: the rest is drawn bigger, in the same place" max={300} unit="cm" step={1} />
          <LayoutSlider {...slider} field="standee_gap" label="Crowded gap" help="In a crowded scene, the least distance between neighbours before they get smaller, in % of a standee's width. Under 0: they may overlap that much" min={-50} max={50} unit="%" step={1} />
          <LayoutSlider {...slider} field="standee_group_gap" label="Group gap" help="Ordered by group: the room added between two groups, in % of a standee's width, so each group stands as a cluster" min={0} max={100} unit="%" step={1} />
          <label className="check">
            <EchoCheck checked={tab.standee_center !== false} onChange={(on) => void commands.setTab(tab.id, { standee_center: on })} />
            Looking to the centre
          </label>
        </>
      ) : (
        <CardStyleField label="Default card style" value={tab.card_style} onChange={(card_style) => void commands.setTab(tab.id, { card_style })} />
      )}
      {/* The card in evidence is the turn bar's current creature */}
      {tab.shape === 'bar' && (
        <CardStyleField label="Evidence card style" help="The style of the current turn's card" value={tab.evidence_card_style}
          onChange={(evidence_card_style) => void commands.setTab(tab.id, { evidence_card_style })} />
      )}
      {!standee && <LayoutSlider {...slider} field="margin_top" label="Top margin" max={300} step={2} />}
      {/* Layouts that start from an edge; the circle and the turn bar are centred */}
      {tab.shape !== 'circle' && tab.shape !== 'bar' && !standee && <LayoutSlider {...slider} field="margin_sides" label="Sides margin" max={300} step={2} />}
      {!standee && <LayoutSlider {...slider} field="card_size" label="Card size" min={50} max={200} unit="%" step={5} />}
      {tab.shape === 'bar' && <LayoutSlider {...slider} field="current_size" label="Current turn card size" min={50} max={300} unit="%" step={5} />}
      {(tab.shape === 'grid' || tab.shape === 'bar') && (
        <>
          <LayoutSlider {...slider} field="spacing" label="Horizontal space" max={200} />
          <LayoutSlider {...slider} field="spacing_y" label="Vertical space" help={tab.shape === 'bar' ? 'From the bar to the card drawn under it' : undefined} max={200} />
        </>
      )}
      {tab.shape === 'row' && <LayoutSlider {...slider} field="spacing" label="Horizontal space" max={200} />}
      {(tab.shape === 'circle' || tab.shape === 'boundary') && <LayoutSlider {...slider} field="spacing" label="Spacing" max={200} />}
      {tab.shape === 'boundary' && (
        <>
          <LayoutSlider {...slider} field="neutral" label="Neutral zone" help="The empty middle of the scene, between the two sides" max={80} unit="%" step={1} />
          <LayoutSlider {...slider} field="scatter" label="Scatter" help="A random shift for each card" max={80} step={1} />
        </>
      )}
      {tab.shape === 'scatter' && (
        <>
          <LayoutSlider {...slider} field="spacing" label="Space between cards" max={200} />
          <div className="menu-field">
            <span className="field-label">Seed</span>
            <input className="small seed-input" type="number" min={0} max={999999} aria-label="Seed" key={tab.seed} defaultValue={tab.seed ?? 1234}
              onBlur={(e) => { const seed = Math.max(0, Math.min(999999, Math.round(Number(e.target.value) || 0))); if (seed !== (tab.seed ?? 1234)) void commands.setTab(tab.id, { seed }) }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            <button className="small" title="Spread them another way" onClick={() => void commands.setTab(tab.id, { seed: Math.floor(Math.random() * 1000000) })}>Shuffle</button>
          </div>
        </>
      )}
      {/* Plan 114: cards drift around their place (not the turn bar's; standees stand) */}
      {tab.shape !== 'bar' && !standee && (
        <>
          <LayoutSlider {...slider} field="float_distance" label="Float distance" max={60} step={1} />
          <LayoutSlider {...slider} field="float_speed" label="Float speed" max={100} unit="%" step={1} />
        </>
      )}
      {tab.shape !== 'free' && tab.shape !== 'scatter' && tab.order_by === '@group_random' && (
        <LayoutSlider {...slider} field="order_seed" label="Random" help="By group, then random: each place of the slider draws another order inside the groups" min={0} max={100} unit="" step={1} />
      )}
      {tab.shape !== 'free' && tab.shape !== 'scatter' && (
        <div className="menu-field">
          <span className="field-label">Order</span>
          {/* Any number, counter or calculated variable characters have (plan 38), highest first */}
          <div className="menu-stack end">
            <EchoSelect value={tab.order_by} aria-label="Order" onChange={(picked) => void commands.orderBy(tab.id, picked)}>
              <option value="custom">My order</option>
              <option value="@group">By group, then by name</option>
              <option value="@group_random">By group, then random</option>
              {keys.map(([k, name]) => <option key={k} value={k}>By {name}, highest first</option>)}
            </EchoSelect>
            <OwnCheck tab={tab} field="order_by" commands={commands} several={several} />
          </div>
        </div>
      )}
      <label className="check">
        <EchoCheck checked={Boolean(tab.turn_controls)} onChange={(on) => void commands.setTab(tab.id, { turn_controls: on })} />
        Turn controls (start, next, previous)
      </label>
    </>
  )
}

/** Popup when the DM clicks the scene's title in the Play view: tabs, layout, order, turns, reveal. */
export function ScenePlayMenu({ set, editor, close }: SetMenuProps) {
  const content = set.content as ActorsSceneContent // Play: the live take's (plan 96)
  const commands = sceneCommands(editor, set.id)
  const { tab, cards } = tabView(content, null)
  const hiddenCount = cards.filter((c) => c.hidden).length
  const takes = content.takes ?? []
  return (
    <div className="menu wide">
      <div className="menu-title">{set.name} · {tab.name}</div>
      {takes.length > 1 && (
        <div className="menu-field">
          <span className="field-label">Take</span>
          <div className="chips">
            {takes.map((t) => (
              <button key={t.id} type="button" className={`chip ${t.id === content.take ? 'on' : ''}`}
                onClick={() => { setPreparedTake(set.id, t.id); if (t.id !== content.take) void commands.switchTake(t.id) }}>
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="menu-field">
        <span className="field-label">Players see</span>
        <div className="chips">
          {content.tabs?.map((t) => (
            <button key={t.id} type="button" className={`chip ${t.id === content.active_tab ? 'on' : ''}`} onClick={() => void commands.switchTab(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <TabLayoutSettings set={set} content={content} tab={tab} editor={editor} commands={commands} />
      <div className="menu-row">
        <button className="primary" onClick={() => { openAddCreatures(set.id); close() }}>＋ Add creatures</button>
        <button disabled={!hiddenCount} onClick={() => void commands.showAll(tab.id, true)}>
          Reveal all{hiddenCount ? ` (${hiddenCount})` : ''}
        </button>
        <button disabled={hiddenCount === cards.length} onClick={() => void commands.showAll(tab.id, false)}>Hide all</button>
        {tab.highlight_actor_id !== null && (
          <button onClick={() => void commands.highlight(tab.id, null)}>Clear highlight</button>
        )}
      </div>
      <div className="menu-row">
        <button
          disabled={!editor.stage.is_live}
          title={editor.stage.is_live ? undefined : 'Make this Stage live first'}
          onClick={() => { void editor.run(() => api.grabAttention(editor.sagaId, set.id, null)); close() }}
        >
          ◎ Grab attention
        </button>
        {editor.openSettings && (
          <button className="ghost" onClick={() => { editor.openSettings!(set.id, null); close() }}>⚙ Scene settings…</button>
        )}
      </div>
    </div>
  )
}
