import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ActionNotices, { type ShownNotice } from './ActionNotices'

const notice = {
  id: 1, type: 'action_notice', by: 'Ana', action: 'Long Rest', on: 'Thorin', conditions: [], rolls: [],
  changes: [{ name: 'Thorin', variable: 'HP', before: '3', after: '12' }, { name: 'Thorin', variable: 'Hit Dice', before: '0', after: '1' }],
  step: { stage_id: 4, stack: 'stage', id: 9 },
} as unknown as ShownNotice

describe('action notices', () => {
  it('shows a summary with Undo, More and Close at its top right; the details open on demand', () => {
    const onDismiss = vi.fn()
    const { container, getByLabelText } = render(<ActionNotices notices={[notice]} onDismiss={onDismiss} sagaId={1} />)
    expect(container.querySelector('.action-notice-text')!.textContent).toBe('Ana ran Long Rest on Thorin2 changes')
    expect([...container.querySelectorAll('.action-notice-buttons button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Undo', 'More', 'Close'])
    expect(container.querySelector('ul')).toBeNull()
    fireEvent.click(getByLabelText('More'))
    expect(container.querySelectorAll('li').length).toBe(2)
    fireEvent.click(getByLabelText('Less'))
    expect(container.querySelector('ul')).toBeNull()
    fireEvent.click(getByLabelText('Close'))
    expect(onDismiss).toHaveBeenCalledWith(1)
  })
  it('has no Undo for a player, nor More with nothing to tell', () => {
    const { container } = render(<ActionNotices notices={[{ ...notice, changes: [] }]} onDismiss={() => {}} />)
    expect([...container.querySelectorAll('.action-notice-buttons button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Close'])
  })
})
