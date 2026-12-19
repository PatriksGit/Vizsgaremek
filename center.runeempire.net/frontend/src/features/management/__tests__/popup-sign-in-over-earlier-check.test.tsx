/**
 * Regression test (review 2026-12-18, A8-2). The bug it guards against:
 * the tab's focus asked /management/me before Google finished; the popup's message then shares that older request,
 * so its "no" ends the watch and the finished sign-in opens nothing.
 */
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import type { Account } from '@/features/auth/api'
import { ManagementPage } from '@/features/management/ManagementPage'
import { stopSignInWatch } from '@/features/management/popupSignIn'
import { RequireManager } from '@/features/management/RequireManager'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}
const SIGNED_OUT: Reply = { status: 200, data: { data: { signed_in: false } } }
const signedIn = (): Reply => ({
  status: 200,
  data: { data: { signed_in: true, email: 'boss@example.com', expires_at: new Date(Date.now() + 30 * 60_000).toISOString() } },
})

let listeners: ((event: MessageEvent) => void)[] = []
class FakeChannel {
  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    listeners.push(listener)
  }
  postMessage() {}
  close() {}
}

const open = vi.fn()
beforeAll(stubBrowserApis)
beforeEach(() => {
  listeners = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
  open.mockReturnValue({ focus: vi.fn() })
})
afterEach(() => {
  cleanup()
  stopSignInWatch()
  onlineManager.setOnline(true)
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

/** The server decides at once (the session's grant when the request came), the answer travels until it is let through. */
function setup(grantAtLoad: boolean) {
  const server = { grant: grantAtLoad, slow: false, arrive: [] as (() => void)[] }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  const router = createMemoryRouter(
    [
      {
        element: <Outlet />,
        children: [
          { path: 'beallitasok', element: <AccountPage /> },
          { path: '/', element: <AccountPage /> },
          { path: 'management', element: <RequireManager><ManagementPage /></RequireManager>, children: [{ index: true, element: <p>Áttekintés oldal</p> }] },
        ],
      },
    ],
    { initialEntries: ['/beallitasok'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  const meCalls = () => calls.filter((call) => call === 'GET /management/me').length
  return { server, router, calls, meCalls, arrive: () => act(async () => server.arrive.splice(0).forEach((let_) => let_())) }
}

const openRow = async () => fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))))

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
  await act(async () => listeners.forEach((listener) => listener({ data: { id, path: '/management', error: null, email: null } } as MessageEvent)))
  await arrive()
  await settle()
  return router.state.location.pathname
}

it('the popup\'s success opens Management while an older check is on its way', async () => {
  const landed: string[] = []
  for (let round = 0; round < 10; round++) {
    landed.push(await popupSignIn(true))
    cleanup()
    stopSignInWatch()
    open.mockClear()
    listeners = []
  }
  expect(landed).toEqual(Array(10).fill('/management'))
})

it('the popup\'s success opens Management without an older check', async () => {
  expect(await popupSignIn(false)).toBe('/management')
})
