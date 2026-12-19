/**
 * Regression test (review 2026-12-19, A28-1). The bug it guards against:
 * the popup sign-in's check fails twice in one watch. The first failure (the manager looked at the tab during the
 * sign-in) is said; the second, after the popup reported its end and the watch is over, must be said too: nothing else
 * happens on the page, the popup is gone, and only a new click helps.
 */
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { AccountPage } from '@/features/account/AccountPage'
import type { Account } from '@/features/auth/api'
import { accountQueryKey } from '@/features/auth/queries'
import { stopSignInWatch } from '@/features/management/popupSignIn'
import { dismissError } from '@/lib/toastError'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'steve@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}
const DOWN: Reply = { status: 503, data: {} }
const DOWN_TEXT = 'A szerver most nem érhető el, próbáld újra később.'

let channels: FakeChannel[] = []
class FakeChannel {
  private listeners = new Set<(event: MessageEvent) => void>()
  constructor() {
    channels.push(this)
  }
  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }
  close() {
    this.listeners.clear()
  }
  deliver(data: unknown) {
    for (const listener of [...this.listeners]) listener({ data } as MessageEvent)
  }
}

const open = vi.fn()
beforeAll(stubBrowserApis)
beforeEach(() => {
  channels = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  open.mockReturnValue({ focus: vi.fn() })
})
afterEach(() => {
  stopSignInWatch()
  dismissError()
  cleanup()
  onlineManager.setOnline(true)
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function clickManagement() {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': () => DOWN,
    'GET /management/me?peek=1': () => ({ status: 200, data: { data: { signed_in: false } } }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(accountQueryKey, ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <AccountPage />
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
  const id = String(open.mock.calls[0][0]).split('#')[1]
  const asked = () => calls.filter((call) => call === 'GET /management/me').length
  return {
    asked,
    popupEnds: () =>
      act(async () => channels.forEach((channel) => channel.deliver({ id, path: '/management', error: null, email: null }))),
  }
}

it('repro: the check after the popup ended says its failure, also when an earlier check failed', async () => {
  const { asked, popupEnds } = await clickManagement()

  await act(async () => void window.dispatchEvent(new Event('focus')))
  expect(await screen.findByText(DOWN_TEXT)).toBeTruthy()
  // The first toast has gone by the time the manager is through with Google.
  act(dismissError)
  await waitFor(() => expect(screen.queryByText(DOWN_TEXT)).toBeNull())

  await popupEnds()
  await waitFor(() => expect(asked()).toBe(2))
  expect(await screen.findByText(DOWN_TEXT, {}, { timeout: 1000 })).toBeTruthy()
})

it('control: without an earlier failure the check after the popup ended says its failure', async () => {
  const { asked, popupEnds } = await clickManagement()

  await popupEnds()
  await waitFor(() => expect(asked()).toBe(1))
  expect(await screen.findByText(DOWN_TEXT, {}, { timeout: 1000 })).toBeTruthy()
})
