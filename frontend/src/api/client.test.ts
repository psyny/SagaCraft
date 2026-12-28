import { afterEach, describe, expect, it, vi } from 'vitest'
import { request, setShown, shownHeader, stageAnswered } from './client'

const answer = (body: unknown) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)

describe('the API client', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('sends the same read asked twice at the same moment once, each caller its own copy', async () => {
    const fetched = vi.fn(() => answer({ list: [1] }))
    vi.stubGlobal('fetch', fetched)
    const [a, b] = await Promise.all([request<{ list: number[] }>('/api/x'), request<{ list: number[] }>('/api/x')])
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(a).toEqual({ list: [1] })
    expect(a).not.toBe(b) // one changing its copy never changes the other's
    await request('/api/y')
    expect(fetched).toHaveBeenCalledTimes(2)
  })

  it('asks again later, and never shares a change', async () => {
    const fetched = vi.fn(() => answer({}))
    vi.stubGlobal('fetch', fetched)
    await request('/api/z')
    await new Promise((r) => setTimeout(r, 5))
    await request('/api/z') // a later read is a new request: it may be asking about something newer
    expect(fetched).toHaveBeenCalledTimes(2)
    await Promise.all([request('/api/z', { method: 'POST', body: {} }), request('/api/z', { method: 'POST', body: {} })])
    expect(fetched).toHaveBeenCalledTimes(4)
  })

  it('gives each change an id, and remembers the ones answered with a Stage', async () => {
    const sent: (string | undefined)[] = []
    const fetched = vi.fn((_url: string, init: { headers: Record<string, string> }) => {
      sent.push(init.headers['X-SagaCraft-Request'])
      return answer(sent.length === 1 ? { id: 7, name: 'Camp', sets: [] } : { ok: true })
    })
    vi.stubGlobal('fetch', fetched)
    await request('/api/s/1/sets/2/command', { method: 'POST', body: {} })
    await request('/api/s/1/sets/2/act', { method: 'POST', body: {} })
    await request('/api/s/1/stages/7')
    expect(sent[0]).toBeTruthy()
    expect(sent[1]).not.toBe(sent[0])
    expect(sent[2]).toBeUndefined() // reads carry none
    expect(stageAnswered(sent[0])).toBe(7)
    expect(stageAnswered(sent[1])).toBeUndefined()
    expect(stageAnswered('someone-else')).toBeUndefined()
    expect(stageAnswered(null)).toBeUndefined()
  })

  it('plan 115: says what this screen shows of a Set (the take or desktop prepared) with every request', async () => {
    const fetched = vi.fn((_url: string, _init?: RequestInit) => answer({}))
    vi.stubGlobal('fetch', fetched)
    await request('/api/plain')
    expect((fetched.mock.calls[0][1]!.headers as Record<string, string>)['X-SagaCraft-Shown']).toBeUndefined()
    setShown(12, 'take', 3)
    setShown(14, 'desk', 2)
    await request('/api/s', { method: 'POST', body: {} })
    expect(JSON.parse((fetched.mock.calls[1][1]!.headers as Record<string, string>)['X-SagaCraft-Shown'])).toEqual({ 12: { take: 3 }, 14: { desk: 2 } })
    setShown(12, 'take', null)
    setShown(14, 'desk', null)
    expect(shownHeader()).toBeNull()
  })
})
