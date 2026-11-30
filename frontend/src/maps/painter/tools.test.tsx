import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { vi } from 'vitest'
import type { LocationMap, PaintFeature } from '../../api/types'
import { MapToolButtons, MapToolRow, useMapTools, type MapTools } from '../toolbar/MapTools'
import { halfTile, offsetSpot, turnRange } from './tools'
import { emptyPaint, rleDecode, withTiles } from './data'
import { setPack } from './pack'
import { TEST_PACK } from './testPack'

vi.mock('../../api', () => ({ api: { paintPack: () => Promise.resolve(TEST_PACK), characterGroups: () => Promise.resolve([]) } }))
vi.mock('../../saga/SagaContext', () => ({ useSaga: () => ({ sagaId: 3 }), useOptionalSaga: () => ({ sagaId: 3 }) }))

const base: LocationMap = {
  location: { id: 5, name: 'Barovia' }, version: 1, size: [600, 400],
  grid: { type: 'square', size: 100, x: 0, y: 0, cols: 6, rows: 4, auto: false, unit_size: 5, unit: 'mi', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 },
  links: [], paths: [], regions: [], fog: { enabled: false, layers: {} }, background: '#000000',
  layers: [{ id: 'layer1', name: 'Map', see_through: false }], layer: 'layer1', images: [], paint: null,
  painter: { style: 'storybook', kind: 'world', animated: false },
}

let tools: MapTools
let shown: LocationMap
function Harness({ run, editor = true, initial = base }: {
  run: (name: string, args: Record<string, unknown>) => void; editor?: boolean; initial?: LocationMap
}) {
  const [map, setMap] = useState<LocationMap>(initial)
  shown = map
  tools = useMapTools({ map, enabled: true, setMap: editor ? setMap : undefined, run: async (name, args = {}) => { run(name, args); return map } })
  return (
    <>
      <div role="toolbar" aria-label="tools"><MapToolButtons tools={tools} /></div>
      <div role="toolbar" aria-label="row"><MapToolRow tools={tools} /></div>
    </>
  )
}
const ev = (buttons: number) => ({ buttons, button: 0 }) as never // a primary-button pointer event
/** The brush picker (plan 79): the tool's first button opens it; a theme, a category, then a brush (it closes). */
const picker = (current: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Type: ${current}` }))
  return screen.getByRole('dialog', { name: 'Pick a brush' })
}
const inGroup = (dialog: HTMLElement, group: 'Theme' | 'Category', name: string) =>
  within(within(dialog).getByRole('group', { name: group })).getByRole('button', { name })
async function pickBrush(current: string, brush: string, { theme, category }: { theme?: string; category?: string } = {}) {
  const dialog = picker(current)
  if (theme) fireEvent.click(inGroup(dialog, 'Theme', theme))
  if (category) fireEvent.click(inGroup(dialog, 'Category', category))
  fireEvent.click(within(dialog).getByRole('button', { name: brush }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a brush' })).toBeNull())
}
const stroke = (tiles: [number, number][]) => {
  act(() => { tools.mapProps.onTile!('down', tiles[0], [50, 50], ev(1)) })
  for (const t of tiles.slice(1)) act(() => { tools.mapProps.onTile!('move', t, [t[0] * 100 + 50, t[1] * 100 + 50], ev(1)) })
  act(() => { tools.mapProps.onTile!('up', tiles[tiles.length - 1], [50, 50], ev(0)) })
}

describe("the map editor's painter tools (plans 47, 48)", () => {
  it("are the editor's only, one per layer: a Stage shows none of them", () => {
    render(<Harness run={vi.fn()} editor={false} />)
    for (const name of ['Images', 'Terrain', 'Routes', 'Scenery', 'Lights', 'Features']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('places and edits independent lights with three colors and a siren phase', async () => {
    const existing: NonNullable<LocationMap['light_markers']>[number] = {
      id: 'lt1', tile: [1, 1], offset: [0, 0], animation: 'torch', phase: 0, radius: 4, height: 1,
      intensity: 1, colors: ['#ffbb77', '#885533', '#333333'], on: true,
    }
    const initial: LocationMap = { ...base, painter: { style: 'painterly_fantasy', kind: 'local', animated: true },
      grid: { ...base.grid, unit: 'ft' }, light_markers: [existing] }
    const run = vi.fn()
    render(<Harness run={run} initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lights' }))
    for (const name of ['Radius', 'Spot', 'Falloff', 'Ambient']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Light animation' }), { target: { value: 'siren' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Siren phase' }), { target: { value: '1' } })
    act(() => tools.mapProps.onTile!('down', [0, 0], [70, 40], ev(1)))
    expect(run).toHaveBeenLastCalledWith('paint.light.save', {
      light: expect.objectContaining({ tile: [0, 0], offset: [.2, -.1], animation: 'siren', phase: 1, radius: 4 }),
    })
    act(() => tools.mapProps.onLight!(existing))
    fireEvent.change(screen.getByRole('combobox', { name: 'Light animation' }), { target: { value: 'fireplace' } })
    expect(run).toHaveBeenLastCalledWith('paint.light.save', { light: { id: 'lt1', animation: 'fireplace' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move light' }))
    await act(async () => {
      tools.mapProps.onTile!('down', [2, 1], [250, 150], ev(1))
      tools.mapProps.onTile!('down', [3, 1], [375, 125], ev(1))
    })
    expect(run).toHaveBeenNthCalledWith(3, 'paint.light.save', { light: { id: 'lt1', tile: [2, 1], offset: [0, 0] } })
    expect(run).toHaveBeenLastCalledWith('paint.light.save', { light: { id: 'lt1', tile: [3, 1], offset: [.25, -.25] } })
    expect(screen.getByRole('button', { name: 'Move light' })).toHaveAttribute('aria-pressed', 'true')
    expect(tools.mapProps.selectedLight?.id).toBe('lt1')
  })

  it('shows local placeables and lets the eyedropper reuse existing world brushwork', async () => {
    const initial: LocationMap = { ...base, painter: { ...base.painter!, kind: 'local' },
      paint: withTiles(emptyPaint(), base.grid, { type: 'trees.pine', colors: ['#456648', '#283724', '#4e3824'] }, [[0, 0]], 'scenery') }
    const run = vi.fn()
    render(<Harness run={run} initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: 'Features' }))
    await screen.findByRole('button', { name: 'Type: Windmill' })
    await pickBrush('Windmill', 'Large oak')
    fireEvent.click(screen.getByRole('button', { name: 'Scenery' }))
    expect(screen.queryByRole('button', { name: 'Type: Pine forest' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pick' }))
    act(() => tools.mapProps.onTile!('down', [0, 0], [50, 50], ev(1)))
    expect(screen.getByRole('button', { name: 'Type: Pine forest' })).toBeInTheDocument()
    expect(shown.painter!.kind).toBe('local')
    expect(run).not.toHaveBeenCalled()
  })

  it('paint terrain with a stroke: shown at once, saved once when released', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Terrain' }))
    await screen.findByRole('button', { name: 'Type: Grassland' })
    await pickBrush('Grassland', 'Lake', { category: 'Water' })
    expect(screen.getByRole('button', { name: 'Type: Lake' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shoreline' })).toBeInTheDocument() // the type's colours, by their roles
    const onTile = tools.mapProps.onTile!
    act(() => { onTile('down', [0, 0], [50, 50], ev(1)) })
    act(() => { onTile('move', [1, 0], [150, 50], ev(1)) })
    expect([...rleDecode(shown.paint!.tiles, 24)].slice(0, 3)).toEqual([1, 1, 1]) // brush size 2: (0,0) and neighbours
    expect(run).not.toHaveBeenCalled()
    act(() => { onTile('up', [1, 0], [150, 50], ev(0)) })
    expect(run).toHaveBeenCalledTimes(1)
    const [name, args] = run.mock.calls[0]
    expect(name).toBe('paint.tiles')
    expect(args.type).toBe('water.lake')
    expect(args.colors).toEqual(['#93c2d1', '#5f93a8', '#d6c79e'])
  })

  it("pick what a tile has (the eyedropper), then paint with it; the colours' reset is always there", async () => {
    render(<Harness run={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Terrain' }))
    await screen.findByRole('button', { name: 'Type: Grassland' })
    expect(screen.getByRole('button', { name: "The type's own colours" })).toBeDisabled()
    await pickBrush('Grassland', 'Lake', { category: 'Water' })
    stroke([[0, 0]])
    await pickBrush('Lake', 'Grassland', { category: 'Ground' })
    expect(screen.getByRole('button', { name: 'Type: Grassland' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pick' }))
    act(() => { tools.mapProps.onTile!('down', [0, 0], [50, 50], ev(1)) })
    expect(screen.getByRole('button', { name: 'Type: Lake' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Paint' })).toHaveAttribute('aria-pressed', 'true')
    expect(shown.paint!.palette).toHaveLength(1) // picking changes nothing
  })

  it('set the daytime from the tools bar (also on a Stage): shown at once, sent as it changes', () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Daytime' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Hour of the day' }), { target: { value: '20' } })
    expect(shown.ambience?.hour).toBe(20)
    expect(run).toHaveBeenLastCalledWith('ambience.set', { changes: { hour: 20 } })
  })

  it('paint scenery over the terrain, routes from tile to tile, and place features', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Scenery' }))
    await screen.findByRole('button', { name: 'Type: Pine forest' })
    stroke([[2, 2]])
    expect(run).toHaveBeenLastCalledWith('paint.scenery', expect.objectContaining({ type: 'trees.pine' }))
    expect([...rleDecode(shown.paint!.scenery, 24)][2 * 6 + 2]).toBe(1)
    expect(shown.paint!.tiles).toBe('') // the terrain under it untouched
    fireEvent.click(screen.getByRole('button', { name: 'Routes' }))
    await screen.findByRole('button', { name: 'Type: Dirt road' })
    const onTile = tools.mapProps.onTile!
    act(() => { onTile('down', [0, 0], [50, 50], ev(1)) })
    act(() => { onTile('move', [3, 0], [350, 50], ev(1)) }) // fast: the tiles between are joined too
    act(() => { onTile('up', [3, 0], [350, 50], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.connect', expect.objectContaining({ channel: 'road', type: 'road.dirt', erase: false,
      tiles: [[0, 0], [1, 0], [2, 0], [3, 0]] }))
    fireEvent.click(screen.getByRole('button', { name: 'Features' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Type: Windmill' })).toBeInTheDocument())
    act(() => { tools.mapProps.onTile!('down', [2, 1], [250, 150], ev(1)) })
    act(() => { tools.mapProps.onTile!('up', [2, 1], [250, 150], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [
      { type: 'feature.windmill', tile: [2, 1], size: 1, variant: 0, colors: ['#e6d8b8', '#8a6a4a', '#8a4a3a'] }] })
  })

  it('show the link under the pointer between two centres, added by a click; rivers flow the way chosen (plans 51, 52)', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Routes' }))
    await screen.findByRole('button', { name: 'Type: Dirt road' })
    act(() => { tools.mapProps.onTile!('move', [1, 1], [190, 150], ev(0)) }) // between (1,1) and (2,1)
    expect(tools.mapProps.overlay?.preview?.edges).toEqual([[[150, 150], [250, 150]]])
    act(() => { tools.mapProps.onTile!('move', [1, 1], [152, 152], ev(0)) }) // on a centre: the tile
    expect(tools.mapProps.overlay?.preview).toEqual(expect.objectContaining({ tiles: [[1, 1]], edges: [] }))
    expect(screen.queryByRole('button', { name: /^Flow/ })).not.toBeInTheDocument() // roads don't flow
    await pickBrush('Dirt road', 'River', { category: 'Rivers' })
    fireEvent.click(screen.getByRole('button', { name: 'Flow: Surrounding' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Direction B/ }))
    act(() => { tools.mapProps.onTile!('down', [0, 0], [50, 50], ev(1)) })
    act(() => { tools.mapProps.onTile!('move', [1, 0], [150, 50], ev(1)) })
    act(() => { tools.mapProps.onTile!('up', [1, 0], [150, 50], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.connect', expect.objectContaining({ channel: 'river', flow: 'b', tiles: [[0, 0], [1, 0]] }))
    expect([...rleDecode(shown.paint!.river_out, 24)].slice(0, 2)).toEqual([0, 16])
    // a click on a link is enough (plan 52)
    act(() => { tools.mapProps.onTile!('down', [3, 2], [395, 250], ev(1)) }) // between (3,2) and (4,2)
    act(() => { tools.mapProps.onTile!('up', [3, 2], [395, 250], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.connect', expect.objectContaining({ channel: 'river', tiles: [[3, 2], [4, 2]] }))
  })

  it('put boundaries on the edges a stroke passes over (plan 50): along a grid line, a continuous wall; cliffs turn', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Boundaries' }))
    await screen.findByRole('button', { name: 'Type: Castle wall' })
    expect(screen.queryByRole('button', { name: 'Turn' })).not.toBeInTheDocument() // walls have no high side
    const onTile = tools.mapProps.onTile!
    // the edge under the pointer shows
    act(() => { onTile('move', [1, 1], [195, 150], ev(0)) })
    expect(tools.mapProps.overlay?.preview?.edges).toEqual([[[200, 100], [200, 200]]])
    // along the line between rows 0 and 1, fast: every edge on the way
    act(() => { onTile('down', [0, 1], [10, 102], ev(1)) })
    act(() => { onTile('move', [3, 1], [390, 102], ev(1)) })
    expect([...rleDecode(shown.paint!.bounds_1, 24)].slice(0, 6)).toEqual([1, 1, 1, 1, 0, 0])
    expect(run).not.toHaveBeenCalled()
    act(() => { onTile('up', [3, 1], [390, 102], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.boundaries', expect.objectContaining({ type: 'wall.castle',
      edges: [[0, 1, 6], [1, 1, 6], [2, 1, 6], [3, 1, 6]] }))
    // a cliff: Turn, a click on its edge
    await pickBrush('Castle wall', 'Low cliff', { category: 'Cliffs' })
    fireEvent.click(screen.getByRole('button', { name: 'Turn' }))
    act(() => { tools.mapProps.onTile!('down', [1, 0], [150, 97], ev(1)) })
    act(() => { tools.mapProps.onTile!('up', [1, 0], [150, 97], ev(0)) })
    expect(run).toHaveBeenLastCalledWith('paint.boundaries.turn', { edges: [[1, 0, 2]] })
  })

  it("paint scenery at a density and routes at a width (plan 56), picked back with the eyedropper", async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Scenery' }))
    await screen.findByRole('button', { name: 'Type: Pine forest' })
    stroke([[0, 0]]) // at its own: none sent
    expect(run.mock.calls[run.mock.calls.length - 1][1]).not.toHaveProperty('per_tile')
    fireEvent.click(screen.getByRole('button', { name: 'Density' }))
    expect(screen.getByText('about 16 a tile')).toBeInTheDocument() // its own: 16% of a forest's 100 a tile
    const slider = screen.getByRole('slider', { name: 'Density' })
    expect(slider).toHaveValue('16')
    fireEvent.change(slider, { target: { value: '40' } })
    expect(screen.getByText('about 40 a tile')).toBeInTheDocument() // the hint follows the slider
    fireEvent.pointerUp(slider)
    stroke([[0, 0]])
    expect(run).toHaveBeenLastCalledWith('paint.scenery', expect.objectContaining({ type: 'trees.pine', per_tile: 40 }))
    expect(shown.paint!.palette.some((e) => e.type === 'trees.pine' && e.per_tile === 40)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Routes' }))
    await screen.findByRole('button', { name: 'Type: Dirt road' })
    fireEvent.click(screen.getByRole('button', { name: 'Width' }))
    const width = screen.getByRole('slider', { name: 'Width' })
    expect(width).toHaveValue('25') // the type's own: 25% (100%: four times)
    fireEvent.change(width, { target: { value: '15' } })
    fireEvent.pointerUp(width)
    stroke([[0, 1], [1, 1]])
    expect(run).toHaveBeenLastCalledWith('paint.connect', expect.objectContaining({ type: 'road.dirt', width: 0.6 }))
  })

  it("pick by theme (plan 72): the map's, the same in every tool, kept with it; Pick switches to a theme that has it", async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Routes' }))
    await screen.findByRole('button', { name: 'Type: Dirt road' })
    stroke([[0, 0], [1, 0]]) // a dirt road (Fantasy, Modern)
    // the picker's theme is the map's
    const dialog = picker('Dirt road')
    expect(inGroup(dialog, 'Theme', 'Fantasy')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(inGroup(dialog, 'Theme', 'Future'))
    expect(run).toHaveBeenLastCalledWith('painter.set', { changes: { theme: 'future' } })
    expect(shown.painter?.theme).toBe('future')
    // Future's routes: Transit (the light road) and rivers, no dirt road
    expect(screen.getByRole('button', { name: 'Type: Light road' })).toBeInTheDocument()
    const future = screen.getByRole('dialog', { name: 'Pick a brush' })
    expect(within(within(future).getByRole('group', { name: 'Category' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Transit', 'Rivers'])
    expect(within(future).getByRole('button', { name: 'Light road' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(future).queryByRole('button', { name: 'Dirt road' })).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a brush' })).toBeNull())
    // every tool shows it (types flagged with no theme are everyone's)
    fireEvent.click(screen.getByRole('button', { name: 'Terrain' }))
    await screen.findByRole('button', { name: 'Type: Grassland' })
    expect(inGroup(picker('Grassland'), 'Theme', 'Future')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a brush' })).toBeNull())
    // Pick on the dirt road: back to a theme that has it
    fireEvent.click(screen.getByRole('button', { name: 'Routes' }))
    await screen.findByRole('button', { name: 'Type: Light road' })
    fireEvent.click(screen.getByRole('button', { name: 'Pick' }))
    act(() => { tools.mapProps.onTile!('down', [0, 0], [52, 52], ev(1)) })
    expect(shown.painter?.theme).toBe('fantasy')
    expect(screen.getByRole('button', { name: 'Type: Dirt road' })).toBeInTheDocument()
  })
})

describe('the brush picker (plan 79)', () => {
  it('shows all three themes in the Painterly Fantasy picker', async () => {
    const grass = TEST_PACK.types.find((type) => type.key === 'ground.grass')!
    setPack({
      ...TEST_PACK,
      style: { ...TEST_PACK.style, key: 'painterly_fantasy', name: 'Painterly Fantasy', map_kind: 'local' },
      types: [
        { ...grass, key: 'local.grass', themes: ['fantasy'] },
        { ...grass, key: 'local.asphalt', name: 'Asphalt', themes: ['modern'] },
        { ...grass, key: 'local.alloy', name: 'Alloy deck', themes: ['future'] },
      ],
    })
    const run = vi.fn()
    render(<Harness run={run} initial={{ ...base, painter: { style: 'painterly_fantasy', kind: 'local', animated: false } }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Terrain' }))
    const dialog = picker('Grassland')
    expect(inGroup(dialog, 'Theme', 'Fantasy')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(inGroup(dialog, 'Theme', 'Modern'))
    expect(within(dialog).getByRole('button', { name: 'Asphalt' })).toBeInTheDocument()
    fireEvent.click(inGroup(dialog, 'Theme', 'Future'))
    expect(within(dialog).getByRole('button', { name: 'Alloy deck' })).toBeInTheDocument()
    expect(run).toHaveBeenLastCalledWith('painter.set', { changes: { theme: 'future' } })
  })

  it("shows the tool's brushes as cards by category, the current one marked; a card picks it, Esc keeps the brush", async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    fireEvent.click(screen.getByRole('button', { name: 'Scenery' }))
    await screen.findByRole('button', { name: 'Type: Pine forest' })
    let dialog = picker('Pine forest')
    expect(inGroup(dialog, 'Category', 'Forests')).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: 'Pine forest' })).toHaveAttribute('aria-pressed', 'true')
    // without WebGL (here) a card shows the brush's colours
    expect(dialog.querySelector('.brush-card .brush-swatch')).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a brush' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Type: Pine forest' })).toBeInTheDocument()
    dialog = picker('Pine forest')
    const categories = within(within(dialog).getByRole('group', { name: 'Category' })).getAllByRole('button').map((b) => b.textContent)
    expect(categories.length).toBeGreaterThan(1)
    fireEvent.click(inGroup(dialog, 'Category', categories[1]!))
    const cards = within(within(dialog).getByLabelText('Brushes')).getAllByRole('button')
    const name = cards[0].textContent!
    fireEvent.click(cards[0])
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a brush' })).toBeNull())
    expect(screen.getByRole('button', { name: `Type: ${name}` })).toBeInTheDocument()
    expect(run).not.toHaveBeenCalled() // picking paints nothing
  })
})

describe('the Features tool (plan 78): a paint tool, plus Select', () => {
  const MILL: [string, string, string] = ['#e6d8b8', '#8a6a4a', '#8a4a3a']
  const placed = (id: string, tile: [number, number], more: Partial<PaintFeature> = {}): PaintFeature =>
    ({ id, type: 'feature.windmill', tile, size: 1, variant: 0, colors: MILL, ...more })
  const withThem = (...features: PaintFeature[]): LocationMap => ({ ...base, paint: { ...emptyPaint(), features } })
  const click = (point: [number, number]) => {
    act(() => { tools.mapProps.onTile!('down', [0, 0], point, ev(1)) })
    act(() => { tools.mapProps.onTile!('up', [0, 0], point, ev(0)) })
  }
  const dragAlong = (points: [number, number][]) => {
    act(() => { tools.mapProps.onTile!('down', [0, 0], points[0], ev(1)) })
    for (const p of points.slice(1)) act(() => { tools.mapProps.onTile!('move', [0, 0], p, ev(1)) })
    act(() => { tools.mapProps.onTile!('up', [0, 0], points[points.length - 1], ev(0)) })
  }
  const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Features' }))
    await screen.findByRole('button', { name: 'Type: Windmill' })
  }

  it('has no list and no ＋: a click places one, a drag a row; its outline follows the pointer', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    await open()
    expect(screen.queryByRole('button', { name: /the list/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add a feature' })).toBeNull()
    expect(tools.armed).toBe(true)
    act(() => { tools.mapProps.onTile!('move', [1, 1], [160, 140], ev(0)) })
    render(<svg>{tools.mapProps.overlay?.children}</svg>)
    expect(document.querySelector('.map-feature-ghost')).not.toBeNull()
    // a row along the third row: one a tile (a windmill is narrower than a tile)
    dragAlong([[50, 250], [120, 250], [150, 250], [250, 250]])
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [0, 1, 2].map((c) =>
      ({ type: 'feature.windmill', tile: [c, 2], size: 1, variant: 0, colors: MILL })) })
    expect(shown.paint!.features).toHaveLength(3) // shown at once
    // bigger, turned, mirrored, free: the next ones are
    fireEvent.click(screen.getByRole('button', { name: 'Size' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Size: from' }), { target: { value: '150' } }) // (the To end follows)
    fireEvent.pointerUp(screen.getByRole('slider', { name: 'Size: from' }))
    expect(screen.getByRole('button', { name: 'Size' })).toHaveTextContent('150%')
    fireEvent.keyDown(window, { key: 'r' })
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByRole('button', { name: 'Mirror' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Snap: Tiles' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Free/ }))
    click([420, 130])
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [{ type: 'feature.windmill', tile: [4, 1], size: 1.5,
      variant: 0, colors: MILL, angle: 90, flip: true, offset: [-0.3, -0.2] }] })
  })

  it('places each one at a size and a rotation at random within the ranges; its outline shows the next one', async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    await open()
    const range = (name: string, from: string, to: string) => {
      fireEvent.click(screen.getByRole('button', { name }))
      for (const [end, value] of [['from', from], ['to', to]]) {
        fireEvent.change(screen.getByRole('slider', { name: `${name}: ${end}` }), { target: { value } })
        fireEvent.pointerUp(screen.getByRole('slider', { name: `${name}: ${end}` }))
      }
    }
    range('Size', '100', '200')
    range('Rotation', '-30', '30')
    expect(screen.getByRole('button', { name: 'Size' })).toHaveTextContent('100% to 200%')
    expect(screen.getByRole('button', { name: 'Rotation' })).toHaveTextContent('-30° to 30°')
    // each roll: a size, a rotation, the two offsets, a look
    const rolls = [0, 0.9999, 0, 0, 0, 0.5, 0, 0, 0, 0]
    const random = vi.spyOn(Math, 'random').mockImplementation(() => rolls.shift() ?? 0.5)
    click([150, 150])
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [expect.objectContaining({ size: 1, angle: 30 })] })
    act(() => { tools.mapProps.onTile!('move', [3, 1], [350, 150], ev(0)) }) // the next one's outline: rolled already
    const { container } = render(<svg>{tools.mapProps.overlay?.children}</svg>)
    const ghost = container.querySelector('.map-feature-ghost')!.getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number))
    // 1.5 times its size (54 × 67.8 px at 100%), turned 30° back: as wide as that box turned
    const [w, h, a] = [54 * 1.5, 67.8 * 1.5, Math.PI / 6]
    expect(Math.max(...ghost.map(([x]) => x)) - Math.min(...ghost.map(([x]) => x))).toBeCloseTo(w * Math.cos(a) + h * Math.sin(a), 1)
    click([350, 150])
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [expect.objectContaining({ size: 1.5, angle: 330 })] })
    random.mockRestore()
    // R turns the range a quarter; Pick sets both ends to the picked one's
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByRole('button', { name: 'Rotation' })).toHaveTextContent('60° to 120°')
    expect([turnRange([170, 180], 90), turnRange([-180, 180], 90), turnRange([-10, 175], 90)]).toEqual([[-100, -90], [-180, 180], [80, 180]])
  })

  it("moves each one placed off its snapped spot by an offset at random within the ranges (±100%: the tile's edges)", async () => {
    const run = vi.fn()
    render(<Harness run={run} />)
    await open()
    for (const [name, from, to] of [['Offset X', '100', '100'], ['Offset Y', '-50', '50']]) {
      fireEvent.click(screen.getByRole('button', { name }))
      fireEvent.change(screen.getByRole('slider', { name: `${name}: from` }), { target: { value: from } })
      fireEvent.pointerUp(screen.getByRole('slider', { name: `${name}: from` }))
      fireEvent.change(screen.getByRole('slider', { name: `${name}: to` }), { target: { value: to } })
      fireEvent.pointerUp(screen.getByRole('slider', { name: `${name}: to` }))
    }
    expect(screen.getByRole('button', { name: 'Offset Y' })).toHaveTextContent('-50% to 50%')
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.25)
    click([150, 150])
    random.mockRestore()
    // on tile (1, 1): its right edge across, a quarter of the way from -50% to 50% down (-25%: an eighth of a tile up)
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [expect.objectContaining({ tile: [1, 1], offset: [0.5, -0.125] })] })
    // the selected one's offsets: shown and changed (no handles for them)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    click([200, 110])
    expect(screen.getByRole('button', { name: 'Offset X' })).toHaveTextContent('100%')
    expect(screen.getByRole('button', { name: 'Offset Y' })).toHaveTextContent('-25%')
    fireEvent.click(screen.getByRole('button', { name: 'Offset Y' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Offset Y' }), { target: { value: '50' } })
    fireEvent.pointerUp(screen.getByRole('slider', { name: 'Offset Y' }))
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: expect.objectContaining({ offset: [0.5, 0.25] }) })
  })

  it("keeps an offset spot on its tile while within it, else on the tile it lands on", () => {
    const grid = base.grid
    expect(offsetSpot(grid, { tile: [1, 1], offset: [0, 0] }, [1, -1])).toEqual({ tile: [1, 1], offset: [0.5, -0.5] })
    expect(offsetSpot(grid, { tile: [1, 1], offset: [0.4, 0] }, [0.5, 0])).toEqual({ tile: [2, 1], offset: [-0.35, 0] })
    expect(offsetSpot(grid, { tile: [5, 1], offset: [0.4, 0] }, [0.5, 0])).toEqual({ tile: [5, 1], offset: [0.5, 0] }) // off the grid
    expect(halfTile({ ...grid, type: 'hex' })[1]).toBeCloseTo(0.577, 3)
  })

  it('erases the features a click or a drag passes over; Pick takes one to paint more like it', async () => {
    const run = vi.fn()
    render(<Harness run={run} initial={withThem(placed('f1', [0, 0]), placed('f2', [2, 0]), placed('f3', [4, 2], { size: 1.5, angle: 45, flip: true }))} />)
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Erase' }))
    dragAlong([[50, 30], [150, 30], [250, 30]]) // (a windmill stands on its tile's centre, rising above it)
    expect(run).toHaveBeenLastCalledWith('paint.features.delete', { ids: ['f1', 'f2'] })
    expect(shown.paint!.features.map((f) => f.id)).toEqual(['f3'])
    fireEvent.click(screen.getByRole('button', { name: 'Pick' }))
    click([450, 240])
    expect(screen.getByRole('button', { name: 'Paint' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Size' })).toHaveTextContent('150%')
    expect(screen.getByRole('button', { name: 'Rotation' })).toHaveTextContent('45°')
    click([150, 350])
    expect(run).toHaveBeenLastCalledWith('paint.features.add', { features: [expect.objectContaining({ tile: [1, 3], size: 1.5, angle: 45, flip: true })] })
  })

  it('selects one: its box and handles; a drag moves it, its corner sizes it, its knob turns it; keys and the row change it', async () => {
    const run = vi.fn()
    render(<Harness run={run} initial={withThem(placed('f1', [2, 1]), placed('f2', [4, 3], { hidden: true }))} />)
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    const marks = () => { const { container } = render(<svg>{tools.mapProps.overlay?.children}</svg>); return container }
    expect(marks().querySelectorAll('.map-feature-hidden')).toHaveLength(1) // the hidden one, dotted
    click([250, 120])
    expect(screen.getByText('Windmill', { selector: '.entity-label' })).toBeInTheDocument()
    expect(marks().querySelectorAll('.map-feature-box, .map-feature-handle, .map-feature-knob')).toHaveLength(6)
    expect(run).not.toHaveBeenCalled() // a click selects, nothing changes
    // moved a tile to the right (snapped to its centre)
    dragAlong([[250, 120], [330, 125], [350, 120]])
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', tile: [3, 1], offset: [0, 0] } })
    // its bottom right corner (27, 2.4 from where it stands) dragged twice as far: twice as big
    dragAlong([[377, 152.4], [404, 154.8]])
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', size: 2 } })
    // its knob (above its box: 65.4 × 2 up, then 40) to the right of where it stands: a quarter turn
    dragAlong([[350, 150 - 130.8 - 40], [450, 151]])
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', angle: 90 } })
    fireEvent.keyDown(window, { key: ']' })
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', size: 2.1 } })
    fireEvent.keyDown(window, { key: 'R', shiftKey: true })
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', angle: 0 } })
    fireEvent.keyDown(window, { key: 'l' }) // one look only: nothing
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', angle: 0 } })
    fireEvent.click(screen.getByRole('button', { name: 'Hide it from players' }))
    expect(run).toHaveBeenLastCalledWith('paint.features.save', { feature: { id: 'f1', hidden: true } })
    expect(shown.paint!.features[0]).toMatchObject({ tile: [3, 1], size: 2.1, angle: 0, hidden: true })
    fireEvent.keyDown(window, { key: 'Delete' })
    expect(run).toHaveBeenLastCalledWith('paint.features.delete', { id: 'f1' })
    expect(screen.getByText('Click a feature to select it')).toBeInTheDocument()
    // the hidden one selected, then a click away deselects; Esc deselects too
    click([450, 330])
    expect(screen.getByRole('button', { name: 'Show it to players' })).toBeInTheDocument()
    click([50, 350])
    expect(screen.getByText('Click a feature to select it')).toBeInTheDocument()
    click([450, 330])
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByText('Click a feature to select it')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Features' })).toHaveAttribute('aria-pressed', 'true') // still open
  })
})

