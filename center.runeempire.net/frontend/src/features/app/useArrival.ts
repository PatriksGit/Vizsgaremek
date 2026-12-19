import { useState } from 'react'
import { useLocation } from 'react-router'

/**
 * How the open page builds up as it appears (index.css [data-quiet], [data-again]), decided once per page:
 * - quiet: reached with router state {quiet: true}, it skips the build-up, e.g. home after a refused management sign-in,
 *   so it does not look like a fresh login. A later entry of the same page (its own menu link, the logo) has no state,
 *   and dropping it then would replay the build-up on a page already shown;
 * - again: opened before since the app loaded, it builds up in a third of the time: the full one is for the first look.
 */
export function useArrival() {
  const { pathname, state } = useLocation()
  const [arrival, setArrival] = useState({ pathname, quiet: isQuiet(state), again: false, seen: [pathname] })
  if (arrival.pathname !== pathname) {
    const { seen } = arrival
    const again = seen.includes(pathname)
    setArrival({ pathname, quiet: isQuiet(state), again, seen: again ? seen : [...seen, pathname] })
  }
  return arrival
}

function isQuiet(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'quiet' in state && state.quiet === true
}
