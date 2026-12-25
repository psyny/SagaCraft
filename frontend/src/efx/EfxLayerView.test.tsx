import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import EfxLayerView from './EfxLayerView'

describe('EFX layer view', () => {
  it('draws an uploaded picture from the API server, not the page\'s own address (the bug: a blank picture)', () => {
    const layer = { effects: [{ id: 'p', kind: 'image', params: { file: 4, file_url: '/api/files/4?e=1&s=x', fit: 'cover', align: 'center', drift: false },
      intensity: [50, 50] as [number, number], vary: 0 }] }
    render(<EfxLayerView layer={layer} />)
    const picture = document.querySelector('.efx-css') as HTMLElement
    expect(picture.style.backgroundImage).toMatch(/^url\("?https?:\/\/[^/]+\/api\/files\/4\?e=1&s=x"?\)$/)
  })

  it('draws nothing for a Picture with no picture yet', () => {
    render(<EfxLayerView layer={{ effects: [{ id: 'p', kind: 'image', params: { file: null, file_url: null }, intensity: [50, 50], vary: 0 }] }} />)
    expect((document.querySelector('.efx-css') as HTMLElement).style.backgroundImage).toBe('')
  })
})
