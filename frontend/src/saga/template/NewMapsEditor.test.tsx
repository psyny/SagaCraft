import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { NewMapLooks } from '../../api/types'
import NewMapsEditor from './NewMapsEditor'

const look = { color: '#ffffff', opacity: 0.25, mode: 'contrast' as const, line: 0.5, style: 'crosshair' as const, glow: 0,
  glow_color: '#6cc9e0', glow_opacity: 0.6 }
const looks: NewMapLooks = {
  grid: { ...look, top: true, terrain: { ...look, on: true, opacity: 0.2, style: 'solid' } },
  tactical: { style: 'board', height_scale: 0.2 },
}

describe('Template › Locations › New maps (plan 94)', () => {
  it("saves the top grid's look, the terrain's, and the tactical look", () => {
    const save = vi.fn()
    render(<NewMapsEditor looks={looks} onSave={save} />)
    fireEvent.click(screen.getByRole('button', { name: 'Dots' }))
    expect(save).toHaveBeenLastCalledWith({ grid: { style: 'dot' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show' }))
    expect(save).toHaveBeenLastCalledWith({ grid: { top: false } })

    fireEvent.click(screen.getByRole('button', { name: 'Over the terrain' }))
    fireEvent.click(screen.getByRole('button', { name: 'Inverse' }))
    expect(save).toHaveBeenLastCalledWith({ grid: { terrain: { mode: 'inverse' } } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show' }))
    expect(save).toHaveBeenLastCalledWith({ grid: { terrain: { on: false } } })

    fireEvent.click(screen.getByRole('button', { name: 'Radar' }))
    expect(save).toHaveBeenLastCalledWith({ tactical: { style: 'radar' } })
  })

  it('saves a slider once released, not while it moves', () => {
    const save = vi.fn()
    render(<NewMapsEditor looks={looks} onSave={save} />)
    const opacity = screen.getByLabelText('Opacity')
    fireEvent.change(opacity, { target: { value: '0.4' } })
    expect(save).not.toHaveBeenCalled()
    fireEvent.pointerUp(opacity)
    expect(save).toHaveBeenLastCalledWith({ grid: { opacity: 0.4 } })
    fireEvent.change(screen.getByLabelText('Height scale'), { target: { value: '1.5' } })
    fireEvent.pointerUp(screen.getByLabelText('Height scale'))
    expect(save).toHaveBeenLastCalledWith({ tactical: { height_scale: 1.5 } })
  })
})
