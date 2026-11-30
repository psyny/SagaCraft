import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LocationMap, MapGrid } from '../../api/types'
import { GridPanel } from './GridTool'

const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#ffffff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const TERRAIN = { on: true, color: '#aa3300', opacity: 0.8, mode: 'color' as const, line: 1.5, style: 'solid' as const, glow: 0, glow_color: '#6cc9e0', glow_opacity: 0.6 }
const map = (grid: Partial<MapGrid>, painted = false) => ({
  grid: { ...GRID, ...grid }, fog: { enabled: false }, layers: [], layer: 'layer1', links: [], paths: [], regions: [],
  paint: painted ? { tiles: 'x' } : null,
}) as unknown as LocationMap

describe("the Grid tab's two grids (plans 61, 87)", () => {
  it('shows the grid on top of the map (the default); the one over the terrain is hidden until shown', () => {
    const run = vi.fn(async () => null)
    render(<GridPanel map={map({}, true)} run={run} setMap={() => undefined} />)
    expect(screen.getByRole('button', { name: 'On top of the map' }).className).toBe('on')
    expect((screen.getByRole('checkbox', { name: 'Show' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText(/Over the whole map/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Over the terrain' }))
    expect((screen.getByRole('checkbox', { name: 'Show' }) as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByRole('slider', { name: 'Opacity' })).toBeNull() // a hidden grid's look isn't shown
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show' }))
    expect(run).toHaveBeenCalledWith('grid.set', { changes: { terrain: { on: true } } })
  })

  it("edits each grid's own look", () => {
    const run = vi.fn(async () => null)
    render(<GridPanel map={map({ terrain: TERRAIN }, true)} run={run} setMap={() => undefined} />)
    expect(screen.getByText(/only where something covers the terrain/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Inverse' }))
    expect(run).toHaveBeenLastCalledWith('grid.set', { changes: { mode: 'inverse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Over the terrain' }))
    expect((screen.getByRole('slider', { name: 'Line width' }) as HTMLInputElement).value).toBe('1.5')
    expect(screen.getByText(/under scenery, walls, effects and features/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dots' }))
    expect(run).toHaveBeenLastCalledWith('grid.set', { changes: { terrain: { style: 'dot' } } })
    const width = screen.getByRole('slider', { name: 'Line width' })
    fireEvent.change(width, { target: { value: '2' } })
    fireEvent.pointerUp(width)
    expect(run).toHaveBeenLastCalledWith('grid.set', { changes: { terrain: { line: 2 } } })
  })

  it('opens on the terrain grid when only it shows; says a map without painting shows it on top', () => {
    const { rerender } = render(<GridPanel map={map({ top: false, terrain: TERRAIN })} run={vi.fn()} setMap={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Over the terrain' }).className).toBe('on')
    expect(screen.getByText(/no painting yet, so this grid shows on top/)).toBeTruthy()
    rerender(<GridPanel map={map({ top: false, terrain: TERRAIN }, true)} run={vi.fn()} setMap={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'On top of the map' }))
    expect(screen.getByText(/^Hidden\. Shown, it’s over everything/)).toBeTruthy()
  })
})
