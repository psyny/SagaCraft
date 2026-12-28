import { act, renderHook } from '@testing-library/react'
import { useHeld } from './held'

const later = () => { let done!: () => void; const p = new Promise<void>((r) => { done = r }); return { p, done } }
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() })

describe('held places (plan 114)', () => {
  it('keeps what was dropped until the answer to its last change, sending changes in order', async () => {
    const { result } = renderHook(() => useHeld<string>())
    const a = later(), b = later()
    const sent: string[] = []
    act(() => result.current[1]([[1, 'first']], () => { sent.push('a'); return a.p }))
    act(() => result.current[1]([[1, 'second'], [2, 'other']], () => { sent.push('b'); return b.p }))
    await flush()
    expect(sent).toEqual(['a']) // the second waits for the first
    expect(result.current[0].get(1)).toBe('second')
    a.done()
    await flush()
    expect(sent).toEqual(['a', 'b'])
    expect(result.current[0].get(1)).toBe('second') // the first answer doesn't let go of it
    b.done()
    await flush()
    expect(result.current[0].size).toBe(0)
  })

  it('lets go when a change fails, and goes on with the next', async () => {
    const { result } = renderHook(() => useHeld<string>())
    const sent: string[] = []
    act(() => result.current[1]([[1, 'x']], () => Promise.reject(new Error('no'))))
    act(() => result.current[1]([[2, 'y']], () => { sent.push('next'); return Promise.resolve() }))
    await flush()
    await flush()
    expect(sent).toEqual(['next'])
    expect(result.current[0].size).toBe(0)
  })
})
