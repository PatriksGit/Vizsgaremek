import { onlineManager } from '@tanstack/react-query'

/** How many pauses are held right now. */
let held = 0

// TanStack's own listeners, except that the network coming back does not end a pause.
onlineManager.setEventListener((setOnline) => {
  const online = () => held === 0 && setOnline(true)
  const offline = () => setOnline(false)
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  return () => {
    window.removeEventListener('online', online)
    window.removeEventListener('offline', offline)
  }
})

/**
 * Pauses every query while the session gets a new id (the password change, the Google sign-in): a request sent meanwhile
 * would carry the old one and log the player out. Returns what ends this pause; the queries go on when the last one ends.
 */
export function pauseQueries(): () => void {
  let mine = true
  held += 1
  onlineManager.setOnline(false)
  return () => {
    if (!mine) return
    mine = false
    held -= 1
    if (held === 0) onlineManager.setOnline(navigator.onLine)
  }
}
