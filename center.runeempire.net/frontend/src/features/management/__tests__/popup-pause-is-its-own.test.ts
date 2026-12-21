/**
 * The Google popup's watch holds its own pause of the queries, whatever else pauses or resumes them: a request sent while
 * the session gets a new id logs the player out, and a pause nobody ends leaves the page dead until a reload.
 */
import { onlineManager } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { stopSignInWatch, watchSignInPopup } from '@/features/management/signIn/popupSignIn'
import { pauseQueries } from '@/lib/queryPause'

const watch = () => watchSignInPopup('w1', { onMessage: vi.fn(), onFocus: vi.fn() })
const fire = (name: string) => window.dispatchEvent(new Event(name))

beforeEach(() => {
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      addEventListener() {}
      close() {}
    },
  )
})

afterEach(() => {
  stopSignInWatch()
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

it('a popup opened during a password change stays paused when the change ends', () => {
  const passwordChanged = pauseQueries()
  watch()
  passwordChanged()
  expect(onlineManager.isOnline()).toBe(false)
})

it('leaving the tab during a password change pauses for the popup too', () => {
  watch()
  fire('focus')
  const passwordChanged = pauseQueries()
  fire('blur')
  passwordChanged()
  expect(onlineManager.isOnline()).toBe(false)
  fire('focus')
  expect(onlineManager.isOnline()).toBe(true)
})

it('leaving the tab twice leaves no pause behind', () => {
  watch()
  fire('blur')
  fire('blur')
  expect(onlineManager.isOnline()).toBe(false)
  fire('focus')
  expect(onlineManager.isOnline()).toBe(true)
})
