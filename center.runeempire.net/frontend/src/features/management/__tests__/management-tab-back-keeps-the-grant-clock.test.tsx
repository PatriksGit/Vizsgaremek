/**
 * Every /management/me slides the 30-minute grant, so the open frame asks once and not again when its
 * tab comes back to the front. Else a manager who only looks at the tab now and then would stay signed in for good.
 */
import { focusManager } from '@tanstack/react-query'
import { act, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { MANAGER, signedIn } from '@/test/manager'

import { frameShown, renderWebsite } from './signInPages'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

it('coming back to the tab does not ask for the grant again', async () => {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': signedIn,
  })
  renderWebsite('/management')
  await frameShown()

  // Long past the answer's five fresh seconds.
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await act(() => vi.advanceTimersByTimeAsync(1_000))

  expect(calls.filter((call) => call.startsWith('GET /management/me'))).toEqual(['GET /management/me'])
})
