/**
 * Arriving at the home page (plan 119): only the arrival (signing in, opening the app) may go straight into a Saga;
 * coming back to the home page shows it. This browser tab remembers that it arrived, until sign-out.
 */
const KEY = 'sagacraft_arrived'

/** True the first time it's asked in this tab (then marked). */
export function takeArrival(): boolean {
  const first = sessionStorage.getItem(KEY) === null
  sessionStorage.setItem(KEY, '1')
  return first
}

export const forgetArrival = () => sessionStorage.removeItem(KEY)
