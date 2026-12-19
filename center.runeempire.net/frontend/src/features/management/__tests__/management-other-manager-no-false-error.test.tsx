/**
 * Regression test (review 2026-12-18, A8-6). The bug it guards against:
 * another manager logs in from another tab: Management opened from the menu shows a false error until the answer.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AppLayout } from '@/features/app/AppLayout'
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
const OTHER: Account = { ...ACCOUNT, uuid: 'u-2', username: 'chief', display_name: 'Chief' }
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
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
  const server = {
    account: ACCOUNT,
    me: signedIn as () => Reply | Promise<Reply>,
    logout: (() => ({ status: 204 })) as () => Reply | Promise<Reply>,
  }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: server.account } }),
    'GET /management/me': () => server.me(),
    'GET /management/me?peek=1': signedIn,
    'POST /management/logout': () => server.logout(),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<h1>Főoldal</h1>} />
            <Route path="*" element={<h1>Másik oldal</h1>} />
          </Route>
          <Route path="management" element={<RequireManager><ManagementPage /></RequireManager>}>
            <Route index element={<p>Áttekintés oldal</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { server, calls }
}

async function chooseInMenu(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name }))
}

async function otherManagerFromAnotherTab(fromMenu: boolean) {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const { server, calls } = renderAt(fromMenu ? '/' : '/management')
  if (fromMenu) await chooseInMenu('Management')
  await screen.findByRole('navigation', { name: 'Management' })
  const before = calls.filter((call) => call === 'GET /management/me').length
  // The other tab logs in as another manager; a minute later this tab comes to the front and checks the account.
  server.account = OTHER
  server.me = () => new Promise<Reply>(() => {})
  await act(async () => {
    await vi.advanceTimersByTimeAsync(61_000)
  })
  await act(async () => void window.dispatchEvent(new Event('visibilitychange')))
  await waitFor(() => expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(before + 1))
}

it('the new manager\'s check is awaited quietly, with no false error', async () => {
  await otherManagerFromAnotherTab(true)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('the same on a page opened by its address', async () => {
  await otherManagerFromAnotherTab(false)
  expect(screen.queryByRole('alert')).toBeNull()
})
