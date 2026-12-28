import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from './client'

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
})
