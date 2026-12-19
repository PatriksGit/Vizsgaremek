/**
 * Regression test (review 2026-12-18, second round, A18-2). The bug it guards against:
 * the grant runs out while the tab is in the background. The peek due then is skipped (TanStack's interval
 * asks only in a focused tab), and the next one comes half an hour later: back on the tab, "Management kilépés" is
 * still offered, and "Megnyitás" leaves the website for Google instead of opening the sign-in popup.
 */
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import type { Account } from '@/features/auth/api'
import { stopSignInWatch } from '@/features/management/popupSignIn'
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
const MINUTE = 60_000

const open = vi.fn()
const assign = vi.fn()
beforeAll(stubBrowserApis)
beforeEach(() => {
  vi.useFakeTimers()
  open.mockReturnValue({ focus: vi.fn() })
  vi.stubGlobal('open', open)
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => {
  cleanup()
  stopSignInWatch()
  focusManager.setFocused(undefined)
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** 31 minutes after the page opened with a 30-minute grant, then ten seconds on the tab. */
async function afterTheGrantRanOut(inBackground: boolean) {
  const expires = Date.now() + 30 * MINUTE
  const me = () => ({
    status: 200,
    data: { data: Date.now() <= expires ? { signed_in: true, email: ACCOUNT.email, expires_at: new Date(expires).toISOString() } : { signed_in: false } },
  })
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': me,
    'GET /management/me?peek=1': me,
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <AccountPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await pass(1_000)
  expect(screen.queryByRole('button', { name: 'Management kilépés' })).not.toBeNull()

  if (inBackground) focusManager.setFocused(false)
  await pass(31 * MINUTE)
  if (inBackground) focusManager.setFocused(true)
  await pass(10_000)
  return calls
}

it('the menu no longer offers the lapsed grant after the tab was in the background', async () => {
  await afterTheGrantRanOut(true)
  expect(screen.queryByRole('button', { name: 'Management kilépés' })).toBeNull()
})

it('the next sign-in opens the popup, not a full-page leave', async () => {
  await afterTheGrantRanOut(true)
  fireEvent.click(screen.getByRole('link', { name: 'Megnyitás' }))
  await pass(1_000)
  expect(assign).not.toHaveBeenCalled()
  expect(open).toHaveBeenCalledTimes(1)
})

it('in a visible tab the lapsed grant leaves the menu', async () => {
  await afterTheGrantRanOut(false)
  expect(screen.queryByRole('button', { name: 'Management kilépés' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Megnyitás' }))
  await pass(1_000)
  expect(assign).not.toHaveBeenCalled()
  expect(open).toHaveBeenCalledTimes(1)
})
