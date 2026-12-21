/**
 * Regression test. The bug it guards against:
 * the backend sends a refused Google sign-in to /management?error=<code>, and the page toasts the reason.
 * When the reason is that the permission is gone (management.forbidden), /auth/me says can_manage: false too, so
 * RequireManager sends the visitor home first and nobody says why.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it } from 'vitest'

import type { Account } from '@/features/auth/api'
import { RequireAccount } from '@/features/auth/guards'
import { ManagementPage } from '@/features/management/ManagementPage'
import { RequireManager } from '@/features/management/signIn/RequireManager'
import { installFakeBackend } from '@/test/fakeBackend'
import { toastMock } from '@/test/toastMock'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}

/** The full-page return from Google (a phone): the app starts on the address the backend redirected to. */
async function landOnRefusal(canManage: boolean) {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: { ...ACCOUNT, can_manage: canManage } } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management?error=management.forbidden']}>
        <Routes>
          <Route index element={<h1>Főoldal</h1>} />
          <Route
            path="management"
            element={
              <RequireAccount>
                <RequireManager>
                  <ManagementPage />
                </RequireManager>
              </RequireAccount>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Főoldal' })
  expect(calls).not.toContain('GET /management/me')
}

it('a sign-in refused because the permission is gone says why', async () => {
  await landOnRefusal(false)
  expect(toastMock.error).toHaveBeenCalledWith('Ehhez nincs jogosultságod.', expect.anything())
})

it('the same refusal with the permission still there says why', async () => {
  await landOnRefusal(true)
  expect(toastMock.error).toHaveBeenCalledWith('Ehhez nincs jogosultságod.', expect.anything())
})
