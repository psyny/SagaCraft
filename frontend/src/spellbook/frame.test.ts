import { describe, expect, it, vi } from 'vitest'
import { frameMessage, listen } from './frame'

describe("the spellbook page's messages (plan 122)", () => {
  it('reads only what the page says', () => {
    expect(frameMessage({ type: 'sc.ready' })).toEqual({ type: 'sc.ready' })
    expect(frameMessage({ type: 'sc.player' })).toEqual({ type: 'sc.player' })
    expect(frameMessage({ type: 'sc.done', id: 4 })).toEqual({ type: 'sc.done', id: 4 })
    expect(frameMessage({ type: 'sc.done', id: 'x' })).toBeNull()
    // Its state: text by key, nothing else kept
    expect(frameMessage({ type: 'sc.state', state: { a: '1', b: 2, c: { d: 1 } } })).toEqual({ type: 'sc.state', state: { a: '1' } })
    expect(frameMessage({ type: 'other' })).toBeNull()
    expect(frameMessage(null)).toBeNull()
    expect(frameMessage('sc.ready')).toBeNull()
  })

  it("listens to its own frame only", () => {
    const frame = {} as Window
    const heard = vi.fn()
    const stop = listen(() => frame, heard)
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'sc.ready' }, source: window }))
    expect(heard).not.toHaveBeenCalled()
    const mine = new MessageEvent('message', { data: { type: 'sc.done', id: 3 } })
    Object.defineProperty(mine, 'source', { value: frame })
    window.dispatchEvent(mine)
    expect(heard).toHaveBeenCalledWith({ type: 'sc.done', id: 3 })
    stop()
    window.dispatchEvent(mine)
    expect(heard).toHaveBeenCalledTimes(1)
  })
})
