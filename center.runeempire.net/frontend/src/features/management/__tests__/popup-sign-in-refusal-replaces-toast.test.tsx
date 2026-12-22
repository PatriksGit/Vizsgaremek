/**
 * Regression test. The bug it guards against:
 * a refused Google sign-in is an error about no field, so it follows the site's one error toast (owner, 2026-12-18):
 * one at a time, eight seconds. It went to sonner by itself: it stood beside the error toast already there, and went
 * after sonner's own four seconds.
 */
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { AccountPage } from '@/features/account/AccountPage'
import { accountQueryKey } from '@/features/auth/queries'
import { stopSignInWatch } from '@/features/management/signIn/popupSignIn'
import { dismissError } from '@/lib/toastError'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER } from '@/test/manager'

import { FakeChannel } from './fakeChannel'

const DOWN: Reply = { status: 503, data: {} }
const DOWN_TEXT = 'A szerver most nem érhető el, próbáld újra később.'

const open = vi.fn()
beforeEach(() => {
  FakeChannel.all = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  open.mockReturnValue({ focus: vi.fn() })
})
afterEach(() => {
  stopSignInWatch()
  dismissError()
  cleanup()
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function clickManagement() {
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => DOWN,
    'GET /management/me?peek=1': () => ({ status: 200, data: { data: { signed_in: false } } }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(accountQueryKey, MANAGER)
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
  const refused = { id, path: '/', error: 'management.not_allowed', email: 'stranger@example.com' }
  return { popupRefused: () => act(async () => FakeChannel.deliver(refused)) }
}

const REFUSED = 'Ez az e-mail-cím nem jogosult a belépésre.'
const toasts = () => document.querySelectorAll('[data-sonner-toast]')
const focusTab = () => act(async () => void window.dispatchEvent(new Event('focus')))

it('repro: the refusal takes the place of the error toast already there', async () => {
  const { popupRefused } = await clickManagement()
  await focusTab()
  expect(await screen.findByText(DOWN_TEXT)).toBeTruthy()

  await popupRefused()

  expect(await screen.findByText(REFUSED)).toBeTruthy()
  expect(screen.getByText('Ezzel a címmel próbáltad: stranger@example.com')).toBeTruthy()
  expect(toasts()).toHaveLength(1)
})

it('repro: the refusal can be read for eight seconds', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const { popupRefused } = await clickManagement()
  await popupRefused()
  expect(await screen.findByText(REFUSED)).toBeTruthy()

  await act(() => vi.advanceTimersByTimeAsync(6_000))
  expect(toasts()).toHaveLength(1)
})

it('control: the failed check says its error for eight seconds', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await clickManagement()
  await focusTab()
  expect(await screen.findByText(DOWN_TEXT)).toBeTruthy()

  await act(() => vi.advanceTimersByTimeAsync(6_000))
  expect(toasts()).toHaveLength(1)
})
