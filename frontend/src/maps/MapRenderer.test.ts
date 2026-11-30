import type { MapGrid } from '../api/types'
import { describe, expect, it } from 'vitest'
import { pot, viewRect, gridLooks } from './MapRenderer'

const box = (left: number, top: number, w: number, h: number) =>
  ({ left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top, toJSON: () => null }) as DOMRect

describe('the map canvas', () => {
  it('covers the part of the map in view (with a margin), not the whole map', () => {
    // A 4000 px map drawn 4× bigger (16000 screen px), the screen showing a 1000×800 px part of it
    const rect = viewRect(box(-8000, -4000, 16000, 8000), { left: 0, top: 0, right: 1000, bottom: 800 }, 4000, 2000)!
    expect(rect.x).toBeLessThanOrEqual(2000)
    expect(rect.x + rect.w).toBeGreaterThanOrEqual(2250)
    expect(rect.w).toBeLessThan(400) // about the view (250 map px) plus margins: a canvas the screen's size
    // Off screen: nothing to draw
    expect(viewRect(box(2000, 0, 100, 100), { left: 0, top: 0, right: 1000, bottom: 800 }, 100, 100)).toBeNull()
    // Fully in view: all of it
    expect(viewRect(box(0, 0, 500, 250), { left: 0, top: 0, right: 1000, bottom: 800 }, 1000, 500)).toEqual({ x: 0, y: 0, w: 1000, h: 500 })
  })
  it('sizes the picture texture in powers of two (mipmaps), within the limit', () => {
    expect([pot(1000, 4096), pot(1024, 4096), pot(5000, 4096), pot(1, 4096)]).toEqual([1024, 1024, 4096, 1])
  })
})

describe('the two grids (plan 87): which look the map shader draws, and where', () => {
  const GRID: MapGrid = { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#ffffff', opacity: 0.5, mode: 'contrast', line: 0.5 }
  const terrain = { on: true, color: '#aa3300', opacity: 0.8, mode: 'color' as const, line: 1.5 }

  it('the top grid alone: everywhere (as before)', () => {
    expect(gridLooks(GRID, true)).toEqual({ shader: GRID, terrain: null, cover: 0 })
    expect(gridLooks({ ...GRID, terrain: { ...terrain, on: false } }, true).cover).toBe(0)
  })

  it("both: the painter draws the terrain's, the shader the top one only where something covers the terrain", () => {
    const grid = { ...GRID, terrain }
    expect(gridLooks(grid, true)).toEqual({ shader: grid, terrain, cover: 1 })
    // the painter can't (no painting, building): the top one everywhere
    expect(gridLooks(grid, false)).toEqual({ shader: grid, terrain: null, cover: 0 })
  })

  it("the terrain's alone: the painter's (the shader only on the editor's unknown tiles), else on top", () => {
    const grid = { ...GRID, top: false, terrain }
    expect(gridLooks(grid, true)).toEqual({ shader: terrain, terrain, cover: 2 })
    expect(gridLooks(grid, false)).toEqual({ shader: terrain, terrain: null, cover: 0 })
    expect(gridLooks({ ...grid, terrain: { ...terrain, on: false } }, true).shader).toBeNull() // neither: no lines
  })
})

