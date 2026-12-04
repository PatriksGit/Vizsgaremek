/**
 * The Google sign-in popup (spec 2026-12-03): the popup window's own boot (bootPopupWindow) and
 * the main tab's watcher (watchSignInPopup). jsdom's location is read-only and its real
 * window.close() would destroy the test document, so both are replaced; BroadcastChannel is a
 * fake that records posts and lets a test deliver messages.
 */
import { onlineManager } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { MANAGEMENT_NAV } from '@/features/app/nav'
import { GOOGLE_REDIRECT_URL } from '@/features/management/api'
import {
  openSignInPopup,
  POPUP_CHANNEL,
  POPUP_MARKER,
  POPUP_PAUSE_LIMIT_MS,
  POPUP_START_PATH,
  POPUP_WATCH_LIMIT_MS,
  stopSignInWatch,
  watchSignInPopup,
  type PopupResult,
} from '@/features/management/popupSignIn'
import { bootPopupWindow } from '@/features/management/popupWindow'

const ORIGIN = 'http://localhost:5173'

class FakeChannel {
  static all: FakeChannel[] = []
  closed = false
  posted: unknown[] = []
  private listeners = new Set<(event: MessageEvent) => void>()
  name: string
  constructor(name: string) {
    this.name = name
    FakeChannel.all.push(this)
  }
  postMessage(data: unknown) {
    this.posted.push(data)
  }
  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }
  removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.delete(listener)
  }
  close() {
    this.closed = true
    this.listeners.clear()
  }
  deliver(data: unknown) {
    for (const listener of [...this.listeners]) listener({ data } as MessageEvent)
  }
}

/** Every message the popup's landing posted, over all channels. */
const posted = () => FakeChannel.all.flatMap((channel) => channel.posted)
/** Deliver a message to every open channel, like the browser does for the watcher's. */
const deliver = (data: unknown) => FakeChannel.all.forEach((channel) => channel.deliver(data))

const replace = vi.fn()
function stubLocation(pathname: string, search = '', hash = '') {
  vi.stubGlobal('location', { origin: ORIGIN, pathname, search, hash, replace })
}
const result = (id: string): PopupResult => ({ id, path: '/management', error: null, email: null })

beforeEach(() => {
  FakeChannel.all = []
  replace.mockClear()
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.spyOn(window, 'close').mockImplementation(() => {})
  document.body.innerHTML = '<div id="root"></div>'
  stubLocation('/')
})

afterEach(() => {
  stopSignInWatch()
  onlineManager.setOnline(true)
  sessionStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('the start page with a same-origin opener marks the window and goes to Google', () => {
  stubLocation(POPUP_START_PATH, '', '#w1')
  vi.stubGlobal('opener', { location: { origin: ORIGIN } })

  expect(bootPopupWindow()).toBe(true)

  expect(sessionStorage.getItem(POPUP_MARKER)).toBe('w1')
  expect(window.opener).toBeNull()
  expect(replace).toHaveBeenCalledWith(GOOGLE_REDIRECT_URL)
})

it('a cross-origin opener gets no marker', () => {
  stubLocation(POPUP_START_PATH, '', '#w1')
  vi.stubGlobal('opener', {
    get location(): never {
      throw new DOMException('Blocked a frame', 'SecurityError')
    },
  })

  expect(bootPopupWindow()).toBe(true)

  expect(sessionStorage.getItem(POPUP_MARKER)).toBeNull()
  expect(replace).toHaveBeenCalledWith(MANAGEMENT_NAV.to)
})

it('the start page without an opener goes to the management page', () => {
  stubLocation(POPUP_START_PATH, '', '#w1')
  vi.stubGlobal('opener', null)

  expect(bootPopupWindow()).toBe(true)

  expect(sessionStorage.getItem(POPUP_MARKER)).toBeNull()
  expect(replace).toHaveBeenCalledWith(MANAGEMENT_NAV.to)
})

it('a reused window with the marker is marked again with the new id', () => {
  sessionStorage.setItem(POPUP_MARKER, 'w1')
  stubLocation(POPUP_START_PATH, '', '#w2')
  vi.stubGlobal('opener', null)

  expect(bootPopupWindow()).toBe(true)

  expect(sessionStorage.getItem(POPUP_MARKER)).toBe('w2')
  expect(replace).toHaveBeenCalledWith(GOOGLE_REDIRECT_URL)
})

it('a marked landing posts once, clears the marker, closes and shows the close text', () => {
  sessionStorage.setItem(POPUP_MARKER, 'w1')
  stubLocation('/management', '?error=management.not_allowed&email=a%40b.hu')

  expect(bootPopupWindow()).toBe(true)

  expect(posted()).toEqual([{ id: 'w1', path: '/management', error: 'management.not_allowed', email: 'a@b.hu' }])
  expect(FakeChannel.all.every((channel) => channel.closed && channel.name === POPUP_CHANNEL)).toBe(true)
  expect(sessionStorage.getItem(POPUP_MARKER)).toBeNull()
  expect(window.close).toHaveBeenCalledTimes(1)
  expect(document.getElementById('root')?.textContent).toBe('Bezárhatod ezt az ablakot.')
})

it('blocked site data (a throwing sessionStorage) boots the app normally', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    get(): never {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    },
  })
  try {
    stubLocation('/management')
    expect(bootPopupWindow()).toBe(false)
    stubLocation(POPUP_START_PATH, '', '#w1')
    expect(bootPopupWindow()).toBe(false)
    expect(replace).not.toHaveBeenCalled()
  } finally {
    if (original) Object.defineProperty(window, 'sessionStorage', original)
  }
})

it('an unmarked page boots the app', () => {
  stubLocation('/management', '?error=management.not_allowed')

  expect(bootPopupWindow()).toBe(false)

  expect(posted()).toEqual([])
  expect(window.close).not.toHaveBeenCalled()
})

it('the watch pauses queries until its own message', () => {
  const onMessage = vi.fn()
  watchSignInPopup('w1', { onMessage, onFocus: vi.fn() })
  expect(onlineManager.isOnline()).toBe(false)

  deliver(result('other'))
  deliver({ path: 1 })
  deliver(null)
  expect(onlineManager.isOnline()).toBe(false)
  expect(onMessage).not.toHaveBeenCalled()

  deliver(result('w1'))
  expect(onlineManager.isOnline()).toBe(true)
  expect(onMessage).toHaveBeenCalledWith(result('w1'))
  expect(FakeChannel.all[0].closed).toBe(true)
})

it('focus resumes and calls onFocus; blur pauses again', () => {
  const onFocus = vi.fn()
  watchSignInPopup('w1', { onMessage: vi.fn(), onFocus })

  window.dispatchEvent(new Event('focus'))
  expect(onlineManager.isOnline()).toBe(true)
  expect(onFocus).toHaveBeenCalledTimes(1)

  window.dispatchEvent(new Event('blur'))
  expect(onlineManager.isOnline()).toBe(false)
})

it('visibilitychange to visible resumes and calls onFocus; to hidden pauses again', () => {
  const onFocus = vi.fn()
  const visibility = vi.spyOn(document, 'visibilityState', 'get')
  watchSignInPopup('w1', { onMessage: vi.fn(), onFocus })

  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(onlineManager.isOnline()).toBe(true)
  expect(onFocus).toHaveBeenCalledTimes(1)

  visibility.mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(onlineManager.isOnline()).toBe(false)
  expect(onFocus).toHaveBeenCalledTimes(1)
})

it('a closed-by-hand popup does not keep the tab paused', () => {
  watchSignInPopup('w1', { onMessage: vi.fn(), onFocus: vi.fn() })
  expect(onlineManager.isOnline()).toBe(false)

  window.dispatchEvent(new Event('focus'))

  expect(onlineManager.isOnline()).toBe(true)
})

it('the pause ends after five minutes, the watch after fifteen', () => {
  vi.useFakeTimers()
  const onMessage = vi.fn()
  watchSignInPopup('w1', { onMessage, onFocus: vi.fn() })

  vi.advanceTimersByTime(POPUP_PAUSE_LIMIT_MS)
  expect(onlineManager.isOnline()).toBe(true)
  window.dispatchEvent(new Event('blur'))
  expect(onlineManager.isOnline()).toBe(true)
  deliver(result('w1'))
  expect(onMessage).toHaveBeenCalledTimes(1)

  const late = vi.fn()
  watchSignInPopup('w2', { onMessage: late, onFocus: vi.fn() })
  vi.advanceTimersByTime(POPUP_WATCH_LIMIT_MS)
  deliver(result('w2'))
  expect(late).not.toHaveBeenCalled()
  expect(onlineManager.isOnline()).toBe(true)
})

it('a message after stop is ignored', () => {
  const onMessage = vi.fn()
  const onFocus = vi.fn()
  const stop = watchSignInPopup('w1', { onMessage, onFocus })

  stop()
  stop()
  deliver(result('w1'))
  window.dispatchEvent(new Event('focus'))

  expect(onMessage).not.toHaveBeenCalled()
  expect(onFocus).not.toHaveBeenCalled()
  expect(onlineManager.isOnline()).toBe(true)
})

it('a second watch stops the first', () => {
  const first = { onMessage: vi.fn(), onFocus: vi.fn() }
  const second = { onMessage: vi.fn(), onFocus: vi.fn() }
  watchSignInPopup('w1', first)
  watchSignInPopup('w2', second)

  deliver(result('w1'))
  window.dispatchEvent(new Event('focus'))
  deliver(result('w2'))

  expect(first.onMessage).not.toHaveBeenCalled()
  expect(first.onFocus).not.toHaveBeenCalled()
  expect(second.onFocus).toHaveBeenCalledTimes(1)
  expect(second.onMessage).toHaveBeenCalledWith(result('w2'))
})

it('openSignInPopup opens the start page with the watch id and returns null when the browser blocks it', () => {
  const open = vi.fn().mockReturnValue(null)
  vi.stubGlobal('open', open)
  expect(openSignInPopup('w1')).toBeNull()
  expect(open).toHaveBeenCalledWith(`${POPUP_START_PATH}#w1`, 'runecenter-google', 'popup,width=500,height=650')

  open.mockReturnValue(undefined)
  expect(openSignInPopup('w1')).toBeNull()

  // A reused named window can stay behind the tab: the popup is brought to the front.
  const popup = { focus: vi.fn() } as unknown as Window
  open.mockReturnValue(popup)
  expect(openSignInPopup('w1')).toBe(popup)
  expect(popup.focus).toHaveBeenCalledTimes(1)
})
