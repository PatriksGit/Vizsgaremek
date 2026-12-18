/**
 * The website's logout ends the management grant too (the backend drops the whole session), so after logging back in
 * the account menu must not offer "Management kilépés" from the answer remembered before (owner, 2026-12-18).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { AppLayout } from '@/features/app/AppLayout'
import type { Account } from '@/features/auth/api'
import { AuthPage } from '@/features/auth/AuthPage'
import { GuestOnly, RequireAccount } from '@/features/auth/guards'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}

const originalAdapter = http.defaults.adapter

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const openMenu = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Management' })
}

it('a logout and a login later the menu has no Management kilépés', async () => {
  let loggedIn = true
  let granted = true
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: loggedIn ? ACCOUNT : null } }),
    'GET /management/me?peek=1': () => ({
      status: 200,
      data: { data: granted ? { signed_in: true, email: ACCOUNT.email, expires_at: new Date(Date.now() + 30 * 60_000).toISOString() } : { signed_in: false } },
    }),
    'POST /auth/logout': () => {
      loggedIn = granted = false
      return { status: 204 }
    },
    'POST /auth/login': () => {
      loggedIn = true
      return { status: 200, data: { data: ACCOUNT } }
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // What the management pages left behind: staff data must not outlive the login either.
  client.setQueryData(['management', 'overview'], { players: 14 })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route path="login" element={<GuestOnly><AuthPage /></GuestOnly>} />
          <Route
            element={
              <RequireAccount>
                <AppLayout />
              </RequireAccount>
            }
          >
            <Route index element={<h1>Főoldal</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  await openMenu()
  expect(await screen.findByRole('menuitem', { name: 'Management kilépés' })).toBeTruthy()

  fireEvent.click(screen.getByRole('menuitem', { name: 'Kijelentkezés' }))
  const login = (await screen.findByRole('button', { name: 'Belépés' })).closest('form')!
  // The logged-out page asks nothing about management: a 401 there would speak for the ended session.
  expect(calls.filter((call) => call === 'GET /management/me?peek=1')).toHaveLength(1)

  fireEvent.change(within(login).getByLabelText('Játékosnév'), { target: { value: 'boss' } })
  fireEvent.change(within(login).getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.submit(login)

  await openMenu()
  expect(screen.queryByRole('menuitem', { name: 'Management kilépés' })).toBeNull()
  expect(calls.filter((call) => call === 'GET /management/me?peek=1')).toHaveLength(2)
  expect(client.getQueryData(['management', 'overview'])).toBeUndefined()
})
