import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ECHO_MS, useEcho } from './echo'

describe('a control echoes what the user set (plan 115)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('shows the user\'s value until the server says the same, whatever older answers say meanwhile', () => {
    const { result, rerender } = renderHook(({ value }) => useEcho(value), { initialProps: { value: 10 } })
    expect(result.current[0]).toBe(10)
    act(() => result.current[1](40))
    expect(result.current[0]).toBe(40)
    rerender({ value: 25 }) // an earlier change's answer
    expect(result.current[0]).toBe(40)
    rerender({ value: 40 }) // this one's
    expect(result.current[0]).toBe(40)
    rerender({ value: 12 }) // then someone else's change shows
    expect(result.current[0]).toBe(12)
  })

  it('goes back to the server\'s value when the change never arrives', () => {
    const { result } = renderHook(() => useEcho('a'))
    act(() => result.current[1]('b'))
    expect(result.current[0]).toBe('b')
    act(() => { vi.advanceTimersByTime(ECHO_MS + 10) })
    expect(result.current[0]).toBe('a')
  })

  it('a slider being dragged keeps its value with no time limit; ranges compare by their ends', () => {
    const { result, rerender } = renderHook(({ value }) => useEcho<[number, number]>(value), { initialProps: { value: [1, 5] as [number, number] } })
    act(() => result.current[1]([2, 5], true))
    act(() => { vi.advanceTimersByTime(ECHO_MS * 3) })
    expect(result.current[0]).toEqual([2, 5])
    act(() => result.current[1]([2, 5])) // let go: saved, waiting for the server
    rerender({ value: [2, 5] })
    rerender({ value: [3, 5] })
    expect(result.current[0]).toEqual([3, 5])
  })
})
