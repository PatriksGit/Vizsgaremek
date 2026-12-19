/**
 * Regression test (review 2026-12-18, A8-4). The bug it guards against:
 * "Management kilépés" answered after the player moved on pulls them home from the page they went to.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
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

function Where() {
  return <output aria-label="cím">{useLocation().pathname}</output>
}
const where = () => screen.getByLabelText('cím').textContent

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
        <Where />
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

async function slowLogout(moveOn: boolean) {
  const { server, calls } = renderAt('/rangok')
  let answer = () => {}
  server.logout = () => new Promise<Reply>((resolve) => (answer = () => resolve({ status: 204 })))
  await chooseInMenu('Management kilépés')
  await waitFor(() => expect(calls).toContain('POST /management/logout'))
  if (moveOn) {
    fireEvent.click(screen.getAllByRole('link', { name: 'Játékosok', hidden: true })[0])
    expect(where()).toBe('/jatekosok')
  }
  await act(async () => answer())
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))))
}

it('a late Management logout leaves the player on the page they went to', async () => {
  await slowLogout(true)
  expect(where()).toBe('/jatekosok')
})

it('without moving on the logout goes home', async () => {
  await slowLogout(false)
  expect(where()).toBe('/')
})
