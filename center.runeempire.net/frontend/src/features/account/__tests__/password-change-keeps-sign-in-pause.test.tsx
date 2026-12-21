/**
 * Regression test (review 2026-12-20, CodeRabbit on B2-2). The bug it guards against: the password change paused the
 * queries and, when it ended, let them go on, also when a Management sign-in popup had been opened meanwhile.
 * The popup's pause guards the session the Google callback renews: a request answered with
 * the old id writes it back into the cookie and logs the player out of the website. On a desktop the rail's account menu
 * opens the popup while the Beállítások page is open.
 * Uses the app's own queryClient.
 */
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { RequireAccount } from '@/features/auth/guards'
import { stopSignInWatch, watchSignInPopup } from '@/features/management/popupSignIn'
import { queryClient } from '@/queryClient'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

import { ACCOUNT } from './settingsPage'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  stopSignInWatch()
  onlineManager.setOnline(true)
  cleanup()
  queryClient.clear()
  vi.clearAllMocks()
})

function renderPage() {
  let finishChange = () => {}
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'PUT /auth/password': () => new Promise((resolve) => (finishChange = () => resolve({ status: 204 }))),
  })
  queryClient.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <Routes>
          <Route path="beallitasok" element={<RequireAccount><AccountPage /></RequireAccount>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { finishChange: () => act(() => finishChange()) }
}

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

it('a sign-in popup opened during Mentés keeps its pause after the change', async () => {
  const backend = renderPage()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })

  // On a desktop the account menu's Management opens the popup and starts its watch (useOpenManagement).
  watchSignInPopup('watch-1', { onMessage() {}, onFocus() {} })
  await backend.finishChange()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Megváltozott a jelszavad. A többi eszközödről kijelentkeztettünk.'))

  expect(onlineManager.isOnline()).toBe(false)
})

it('without a popup the queries go on after the change', async () => {
  const backend = renderPage()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
  expect(onlineManager.isOnline()).toBe(false)

  await backend.finishChange()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  expect(onlineManager.isOnline()).toBe(true)
})

it('a popup closed by hand before Mentés does not keep the queries paused after the change', async () => {
  const backend = renderPage()
  // Opened, closed by hand, back on the tab: the watch lives on, but its focus backstop let the queries go on.
  watchSignInPopup('watch-1', { onMessage() {}, onFocus() {} })
  await act(async () => void window.dispatchEvent(new Event('focus')))
  expect(onlineManager.isOnline()).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
  await backend.finishChange()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  expect(onlineManager.isOnline()).toBe(true)
})
