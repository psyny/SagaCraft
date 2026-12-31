import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frameMessage } from './frame'
import SigilThumb from './SigilThumb'
import { forgetSigilPictures, sigilPicture } from './sigilPictures'

const sigil = { school: 'Evocation', essence_top: ['Fire'], intent_top: ['Burst'], reach: 'far', flow: 'burst', style: { color_1: 'rgb(255, 80, 0)' } }
const spell = (id: number, level = 3) => ({ id, name: `Spell ${id}`, level, school: 'Evocation', sigil_params: sigil })
const PICTURE = 'data:image/png;base64,AAAA'

/** The hidden player's frame, once it is there. */
const playerFrame = () => waitFor(() => {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[title="Sigil pictures"]')
  if (!frame?.contentWindow) throw new Error('no player yet')
  return frame
})
/** The page in the frame says something. */
const says = (frame: HTMLIFrameElement, data: unknown) => {
  const message = new MessageEvent('message', { data })
  Object.defineProperty(message, 'source', { value: frame.contentWindow })
  window.dispatchEvent(message)
}

describe('still pictures of sigils (plan 134)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ sigil: 'v9' }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    forgetSigilPictures()
    document.querySelectorAll('iframe').forEach((frame) => frame.remove())
  })

  it("reads the player's answer: an image or nothing", () => {
    expect(frameMessage({ type: 'sc.picture', id: 2, url: PICTURE })).toEqual({ type: 'sc.picture', id: 2, url: PICTURE })
    expect(frameMessage({ type: 'sc.picture', id: 2, url: 'javascript:alert(1)' })).toEqual({ type: 'sc.picture', id: 2, url: null })
    expect(frameMessage({ type: 'sc.picture', id: 2, url: null })).toEqual({ type: 'sc.picture', id: 2, url: null })
    expect(frameMessage({ type: 'sc.picture', url: PICTURE })).toBeNull()
  })

  it('asks one hidden player, once per sigil and level, and keeps the answer', async () => {
    const first = sigilPicture(spell(1))
    expect(sigilPicture(spell(1))).toBe(first)
    expect(sigilPicture(spell(1), 5)).not.toBe(first)
    const frame = await playerFrame()
    expect(document.querySelectorAll('iframe')).toHaveLength(1)
    const told = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined)
    says(frame, { type: 'sc.ready' })
    expect(told).toHaveBeenCalledWith({ type: 'sc.boot', mode: 'sigil', state: {} }, '*')
    says(frame, { type: 'sc.player' })
    await waitFor(() => expect(told.mock.calls.filter(([m]) => (m as { type: string }).type === 'sc.picture')).toHaveLength(2))
    const asked = told.mock.calls.map(([m]) => m as { type: string; id: number; level: number; spell: { id: number } }).filter((m) => m.type === 'sc.picture')
    expect(asked.map((m) => [m.spell.id, m.level])).toEqual([[1, 3], [1, 5]])
    says(frame, { type: 'sc.picture', id: asked[0].id, url: PICTURE })
    expect(await first).toBe(PICTURE)
    // One that couldn't be drawn is asked again the next time
    const failing = sigilPicture(spell(1), 5)
    says(frame, { type: 'sc.picture', id: asked[1].id, url: null })
    expect(await failing).toBeNull()
    expect(sigilPicture(spell(1), 5)).not.toBe(failing)
    expect(sigilPicture(spell(1))).toBe(first)
  })

  it('shows the picture in its place once it is there', async () => {
    const { container } = render(<SigilThumb spell={spell(7)} />)
    const place = container.querySelector('.sigil-thumb')!
    expect(place.querySelector('img')).toBeNull()
    expect((place as HTMLElement).style.getPropertyValue('--sigil-glow')).toBe('rgb(255, 80, 0)')
    const frame = await playerFrame()
    const told = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined)
    says(frame, { type: 'sc.player' })
    const id = await waitFor(() => {
      const asked = told.mock.calls.map(([m]) => m as { type: string; id: number }).find((m) => m.type === 'sc.picture')
      if (!asked) throw new Error('not asked yet')
      return asked.id
    })
    says(frame, { type: 'sc.picture', id, url: PICTURE })
    await waitFor(() => expect(place.querySelector('img')?.getAttribute('src')).toBe(PICTURE))
    expect(place.classList.contains('drawn')).toBe(true)
  })
})
