import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LocationMap } from '../../../api/types'
import Minimap from './Minimap'

const map = {
  location: { id: 1, name: 'Town' }, size: [400, 300], layer: 'layer1', layers: [], tokens: [], links: [], labels: [], paths: [], regions: [],
  grid: { type: 'square', size: 100, x: 0, y: 0, cols: 4, rows: 3, auto: false, unit_size: 5, unit: 'ft', color: '#fff', opacity: 0.5, mode: 'contrast', line: 0.5 },
  fog: { enabled: false }, moves: { '1,1': 2 }, elevation: {}, walls: [],
} as unknown as LocationMap

HTMLCanvasElement.prototype.getContext = (() => null) as never // jsdom draws nothing

describe('the minimap on the tactical map (plan 68)', () => {
  it("draws the board (no picture to make) and the camera's view; a click looks there", () => {
    const onLook = vi.fn()
    const { container } = render(<Minimap map={map} view={null} onLook={onLook}
      tactical={{ fog: null, dm: true, look: 'board', camera: { quad: [[0, 0], [200, 0], [200, 150], [0, 150]], center: [100, 75] } }} />)
    expect(container.querySelector('canvas.map-minimap-board')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('polygon')?.getAttribute('points')).toBe('0,0 200,0 200,150 0,150')
    const box = container.querySelector('.map-minimap') as HTMLElement
    box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 220, height: 165, right: 220, bottom: 165, x: 0, y: 0, toJSON: () => ({}) })
    box.setPointerCapture = () => undefined
    fireEvent.pointerDown(box, { clientX: 165, clientY: 33, pointerId: 1 })
    expect(onLook).toHaveBeenCalledTimes(1)
  })
})
