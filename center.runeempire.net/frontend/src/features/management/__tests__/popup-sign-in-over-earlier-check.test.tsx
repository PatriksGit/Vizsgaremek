/**
 * Regression test. The bug it guards against:
 * the tab's focus asked /management/me before Google finished; the popup's message then shares that older request,
 * so its "no" ends the watch and the finished sign-in opens nothing.
 */
import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { stopSignInWatch } from '@/features/management/signIn/popupSignIn'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { settle } from '@/test/settle'

import { FakeChannel } from './fakeChannel'
import { renderSettings } from './signInPages'

const open = vi.fn()
beforeEach(() => {
  FakeChannel.all = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
  open.mockReturnValue({ focus: vi.fn() })
})
afterEach(() => {
  cleanup()
  stopSignInWatch()
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

/** The server decides at once (the session's grant when the request came), the answer travels until it is let through. */
function setup(grantAtLoad: boolean) {
  const server = { grant: grantAtLoad, slow: false, arrive: [] as (() => void)[] }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => {
      const reply = server.grant ? signedIn() : SIGNED_OUT
      return server.slow ? new Promise<Reply>((resolve) => server.arrive.push(() => resolve(reply))) : reply
    },
    'GET /management/me?peek=1': () => (server.grant ? signedIn() : SIGNED_OUT),
    'POST /management/logout': () => {
      server.grant = false
      return { status: 204 }
    },
  })
  const { router } = renderSettings()
  const meCalls = () => calls.filter((call) => call === 'GET /management/me').length
  return { server, router, calls, meCalls, arrive: () => act(async () => server.arrive.splice(0).forEach((let_) => let_())) }
}

const openRow = async () => fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))

async function popupSignIn(focusDuringGoogle: boolean) {
  const { server, router, calls, meCalls, arrive } = setup(false)
  await waitFor(() => expect(calls).toContain('GET /management/me?peek=1'))
  await openRow()
  expect(open).toHaveBeenCalledTimes(1)
  if (focusDuringGoogle) {
    // The player clicks back into the tab while Google is still open: the check leaves without a grant.
    server.slow = true
    await act(async () => void window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(meCalls()).toBe(1))
    server.slow = false
  }
  // Google is done; the popup reports and closes.
  server.grant = true
  const id = String(open.mock.calls[0][0]).split('#')[1]
  await act(async () => FakeChannel.deliver({ id, path: '/management', error: null, email: null }))
  await arrive()
  await settle(50)
  return router.state.location.pathname
}

it('the popup\'s success opens Management while an older check is on its way', async () => {
  const landed: string[] = []
  for (let round = 0; round < 10; round++) {
    landed.push(await popupSignIn(true))
    cleanup()
    stopSignInWatch()
    open.mockClear()
    FakeChannel.all = []
  }
  expect(landed).toEqual(Array(10).fill('/management'))
})

it('the popup\'s success opens Management without an older check', async () => {
  expect(await popupSignIn(false)).toBe('/management')
})
