import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LocationMap, MapGrid } from '../../api/types'
import { GridPanel } from './GridTool'

const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#ffffff', opacity: 0.5, mode: 'contrast', line: 0.5 }
const map = (grid: Partial<MapGrid>, painted = false) => ({
  grid: { ...GRID, ...grid }, fog: { enabled: false }, layers: [], layer: 'layer1', links: [], paths: [], regions: [],
  paint: painted ? { tiles: 'x' } : null,
}) as unknown as LocationMap

describe("the Grid tab's layer (plan 61)", () => {
  it('puts the grid on top (the default) or over the terrain', () => {
    const run = vi.fn(async () => null)
    render(<GridPanel map={map({})} run={run} setMap={() => undefined} />)
    expect(screen.getByRole('button', { name: 'On top' }).className).toBe('on')
    expect(screen.getByText('Over the whole map.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Over terrain' }))
    expect(run).toHaveBeenCalledWith('grid.set', { changes: { layer: 'terrain' } })
  })

  it("says what over the terrain does, or that a map without painting keeps it on top", () => {
    const { rerender } = render(<GridPanel map={map({ layer: 'terrain' }, true)} run={vi.fn()} setMap={() => undefined} />)
    expect(screen.getByText(/under scenery, walls, effects and features/)).toBeTruthy()
    rerender(<GridPanel map={map({ layer: 'terrain' })} run={vi.fn()} setMap={() => undefined} />)
    expect(screen.getByText(/no painting yet, so its grid is on top/)).toBeTruthy()
  })
})
