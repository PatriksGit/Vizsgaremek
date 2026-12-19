/**
 * Regression test (review 2026-12-18, A8-5). The bug it guards against:
 * offline, the Management click neither opens anything nor says why.
 */
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AppLayout } from '@/features/app/AppLayout'
import type { Account } from '@/features/auth/api'
import { ManagementPage } from '@/features/management/ManagementPage'
import { RequireManager } from '@/features/management/RequireManager'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}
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
  onlineManager.setOnline(true)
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

async function openWithoutNetwork(offline: boolean) {
  const { server } = renderAt('/')
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Management kilépés' })
  // What axios makes of a dropped connection.
  server.me = () => Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK))
  if (offline) act(() => onlineManager.setOnline(false))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Management' }))
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 200))))
}

it('offline, the Management click says why nothing opens', async () => {
  await openWithoutNetwork(true)
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})

it('the same failure with the browser online is said', async () => {
  await openWithoutNetwork(false)
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})
