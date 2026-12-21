/**
 * Two things pause the queries while the session gets a new id: the password change and the Google sign-in's popup.
 * Whichever ends first must not end the other one's pause: a request sent then logs the player out.
 */
import { onlineManager } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { pauseQueries } from '@/lib/queryPause'

it('the queries go on only when the last pause ends', () => {
  const first = pauseQueries()
  const second = pauseQueries()
  first()
  // Ended twice, it still counts once.
  first()
  expect(onlineManager.isOnline()).toBe(false)
  second()
  expect(onlineManager.isOnline()).toBe(true)
})

it('the network coming back does not end a pause', () => {
  // The browser's events are listened to only while somebody reads the state, as the app's query client does.
  const unsubscribe = onlineManager.subscribe(() => {})
  const resume = pauseQueries()
  window.dispatchEvent(new Event('offline'))
  window.dispatchEvent(new Event('online'))
  expect(onlineManager.isOnline()).toBe(false)
  resume()
  expect(onlineManager.isOnline()).toBe(true)
  // Without a pause the browser's events count as before.
  window.dispatchEvent(new Event('offline'))
  expect(onlineManager.isOnline()).toBe(false)
  window.dispatchEvent(new Event('online'))
  expect(onlineManager.isOnline()).toBe(true)
  unsubscribe()
})
