import { onlineManager } from '@tanstack/react-query'

import { MANAGEMENT_NAV } from '@/features/app/nav'

// The Google sign-in popup (spec 2026-12-03). This file is the main tab's half: it opens the popup and
// watches for its answer (signInWithPopup.ts decides what the answer means).

/** The popup's first page: it marks the window, then forwards to Google (popupWindow.ts). */
export const POPUP_START_PATH = `${MANAGEMENT_NAV.to}/belepes`
export const POPUP_CHANNEL = 'runecenter-management'
/** sessionStorage key in the POPUP's own window; its value is the watch id from the start page's hash. */
export const POPUP_MARKER = 'runecenter.management-popup'
/** How long the queries stay paused. */
export const POPUP_PAUSE_LIMIT_MS = 5 * 60_000
/** How long the watch listens. A message carries no authority, so listening longer only lets a slow sign-in land. */
export const POPUP_WATCH_LIMIT_MS = 15 * 60_000

/** What the popup's landing page reports; `id` only correlates it with a watch, it proves nothing. */
export type PopupResult = { id: string; path: string; error: string | null; email: string | null }

/** Opens the popup. Null when the browser blocked it (jsdom's window.open answers undefined). */
export function openSignInPopup(watchId: string): Window | null {
  const popup = window.open(`${POPUP_START_PATH}#${watchId}`, 'runecenter-google', 'popup,width=500,height=650')
  // A reused named window can stay behind the tab, and a paused tab would look dead: bring it to the front.
  popup?.focus()
  return popup || null
}

let stopCurrent: (() => void) | null = null
let holdsPause: (() => boolean) | null = null

/** True while a watch keeps the queries paused: another pause (the password change) must not end it. */
export function signInWatchHoldsPause(): boolean {
  return holdsPause?.() ?? false
}

/** Stops the current watch, if any. */
export function stopSignInWatch(): void {
  stopCurrent?.()
}

/**
 * Pauses the queries (the Google callback renews the session id and destroys the old one, and a request
 * answered with the old id would write it back into the cookie, logging the player out of the website)
 * and waits for the popup's own message. The window's focus and visibility are the backstop: a
 * popup closed by hand posts nothing, but coming back to the tab resumes the queries and calls onFocus.
 * Only one watch lives at a time; returns its idempotent stop.
 */
export function watchSignInPopup(
  watchId: string,
  handlers: { onMessage(result: PopupResult): void; onFocus(): void },
): () => void {
  stopSignInWatch()

  let stopped = false
  let pauseOver = false
  // Whether this watch holds the queries paused right now (its focus backstop and the time limit let them go on).
  let pausing = true
  onlineManager.setOnline(false)

  const channel = new BroadcastChannel(POPUP_CHANNEL)

  function stop() {
    if (stopped) return
    stopped = true
    pausing = false
    onlineManager.setOnline(true)
    channel.close()
    window.removeEventListener('focus', onFocus)
    window.removeEventListener('blur', pause)
    document.removeEventListener('visibilitychange', onVisibility)
    clearTimeout(pauseTimer)
    clearTimeout(watchTimer)
    if (stopCurrent === stop) stopCurrent = null
    if (holdsPause === holding) holdsPause = null
  }

  function pause() {
    if (pauseOver) return
    pausing = true
    onlineManager.setOnline(false)
  }

  function onFocus() {
    pausing = false
    onlineManager.setOnline(true)
    handlers.onFocus()
  }

  function onVisibility() {
    if (document.visibilityState === 'visible') onFocus()
    else pause()
  }

  // Only this site's own popupWindow.ts writes to the channel; another tab's watch has another id.
  channel.addEventListener('message', (event: MessageEvent<PopupResult>) => {
    if (event.data.id !== watchId) return
    stop()
    handlers.onMessage(event.data)
  })
  window.addEventListener('focus', onFocus)
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', onVisibility)

  const pauseTimer = setTimeout(() => {
    pauseOver = true
    pausing = false
    onlineManager.setOnline(true)
  }, POPUP_PAUSE_LIMIT_MS)
  const watchTimer = setTimeout(stop, POPUP_WATCH_LIMIT_MS)

  const holding = () => pausing
  stopCurrent = stop
  holdsPause = holding
  return stop
}
