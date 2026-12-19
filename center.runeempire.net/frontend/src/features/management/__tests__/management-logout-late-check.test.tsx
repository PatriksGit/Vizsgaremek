/**
 * Regression test (review 2026-12-18, A8-3). The bug it guards against:
 * a /management/me answer that was on its way during "Management kilépés" brings the ended grant back into the menu.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import type { Account } from '@/features/auth/api'
import { ManagementPage } from '@/features/management/ManagementPage'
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

beforeAll(stubBrowserApis)
beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
})
afterEach(() => {
  cleanup()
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
const logoutRow = () => screen.queryByRole('button', { name: 'Management kilépés' })
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))))

async function logoutWith(checkOnItsWay: boolean) {
  const { server, router, meCalls, arrive } = setup(true)
  await waitFor(() => expect(logoutRow()).not.toBeNull())
  if (checkOnItsWay) {
    server.slow = true
    await openRow()
    await waitFor(() => expect(meCalls()).toBe(1))
  }
  fireEvent.click(logoutRow()!)
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  await waitFor(() => expect(logoutRow()).toBeNull())
  await arrive()
  await settle()
  expect(server.grant).toBe(false)
  return logoutRow()
}

it('a late check does not bring the Kilépés row back after the logout', async () => {
  const rows: (HTMLElement | null)[] = []
  for (let round = 0; round < 10; round++) {
    rows.push(await logoutWith(true))
    cleanup()
  }
  expect(rows.filter(Boolean)).toHaveLength(0)
})

it('without a late check the row stays away after the logout', async () => {
  expect(await logoutWith(false)).toBeNull()
})
