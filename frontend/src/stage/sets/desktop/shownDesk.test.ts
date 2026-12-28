import { deskShown } from './shownDesk'
import type { DesktopContent } from './types'

const loot: DesktopContent = { layout: 'focus', gap: 40, pieces: [], config: { layout: 'focus', gap: 40 } }
const full: DesktopContent = {
  layout: 'auto', gap: 16, pieces: [], config: { layout: 'auto', gap: 16 }, desk: 1,
  desks: [{ id: 1, name: 'Desktop 1', count: 0 }, { id: 2, name: 'Loot', count: 3, view: loot }],
  templates: { character: [], item: [] },
}

describe('The desktop shown (plan 113)', () => {
  it('Play: the one players see, whatever was prepared', () => {
    expect(deskShown(full, 2, false)).toEqual({ id: 1, content: full })
  })

  it('Build: the one prepared, with the list and the templates', () => {
    const shown = deskShown(full, 2, true)
    expect([shown.id, shown.content.layout, shown.content.gap, shown.content.desk]).toEqual([2, 'focus', 40, 1])
    expect(shown.content.desks).toBe(full.desks)
    expect(shown.content.templates).toBe(full.templates)
  })

  it('none prepared, or one that is gone: the players\'; a player has just the one', () => {
    expect(deskShown(full, null, true).id).toBe(1)
    expect(deskShown(full, 9, true).id).toBe(1)
    const theirs: DesktopContent = { layout: 'auto', gap: 16, pieces: [] }
    expect(deskShown(theirs, null, false)).toEqual({ id: null, content: theirs })
  })

  it("plan 115: the one prepared isn't here yet: an empty desktop, marked pending, never the players' pieces", () => {
    const bare: DesktopContent = { ...full, pieces: [{ id: 7 } as never], desks: [{ id: 1, name: 'Desktop 1', count: 1 }, { id: 2, name: 'Loot', count: 3 }] }
    const shown = deskShown(bare, 2, true)
    expect([shown.id, shown.pending, shown.content.pieces]).toEqual([2, true, []])
    expect(deskShown(bare, 2, false).pending).toBeUndefined()
  })
})
