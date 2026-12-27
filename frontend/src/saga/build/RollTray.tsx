/**
 * The dice of a character's rolled scores, thrown in a small tray when the player rolls (plan 106): for the fun of
 * it. The server rolled already: every die lands on its number. Each set is thrown in its own colour (the first in
 * the member's), in the member's dice style.
 */
import { lazy, Suspense, useMemo } from 'react'
import type { RolledScore } from '../../api/types'
import type { SceneRoll } from '../../dice/DiceScene'
import { useOptionalSaga } from '../SagaContext'

// three.js is big: the 3D dice load with the first throw, not with the app
const DiceScene = lazy(() => import('../../dice/DiceScene'))

/** Each set's dice colour after the first (the member's own). */
const SET_COLORS = ['#ece6da', '#4a8fe8', '#3fae6a', '#e6c42c', '#8f6ff0']
/** Pure: the colour a set's dice are thrown in. */
export const setColor = (index: number, mine: string) => (index === 0 ? mine : SET_COLORS[(index - 1) % SET_COLORS.length])

export default function RollTray({ sets, sides, throwId }: { sets: RolledScore[][]; sides: number; throwId: number }) {
  const me = useOptionalSaga()?.saga.me
  const mine = me?.color ?? '#d6a84a'
  const style = me?.die_style ?? 'minimal'
  const rolls = useMemo((): SceneRoll[] => sets.map((scores, i) => ({
    id: throwId * 100 + i, seed: (throwId * 7919 + i * 104729) % 2147483647,
    dice: scores.flatMap((score, j) => score.dice.map((value, k) => ({ id: throwId * 100000 + i * 1000 + j * 10 + k, sides, value, color: setColor(i, mine), style }))),
  })), [sets, sides, throwId, mine, style])
  return (
    <div className="build-roll-tray" aria-hidden>
      <Suspense fallback={null}>
        <DiceScene width={620} height={230} tray={[]} rolls={rolls} speed={2} size={1} still={me?.dice_still} simple={me?.dice_simple} />
      </Suspense>
    </div>
  )
}
