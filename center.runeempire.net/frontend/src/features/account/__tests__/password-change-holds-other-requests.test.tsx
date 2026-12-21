/**
 * Regression test (review 2026-12-20, B2-2). The bug it guards against: a request that left while the password change
 * was on its way carried the old session, which the change ends ("every other session is logged out", this browser goes
 * on under a new one). The server answered it as a guest after the change, and the player who had just been told
 * "Megváltozott a jelszavad" landed on the login page. Coming back to the tab during Mentés is enough to send one.
 * Uses the app's own queryClient.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { RequireAccount } from '@/features/auth/guards'
import { queryClient } from '@/queryClient'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

import { ACCOUNT } from './settingsPage'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.clearAllMocks()
})

/**
 * The server: the session the browser had ends with the change. A request that left while the change was on its way
 * went with that session, so it is answered (after the change) as a guest; one sent after it carries the new session.
 */
function renderPage() {
  let changing = false
  let finishChange = () => {}
  const meCalls: string[] = []
  installFakeBackend({
    'GET /auth/me': async () => {
      const withOldSession = changing
      meCalls.push(withOldSession ? 'old session' : 'new session')
      if (withOldSession) await new Promise<void>((resolve) => setTimeout(resolve, 50))
      return { status: 200, data: { data: withOldSession ? null : ACCOUNT } }
    },
    'PUT /auth/password': () =>
      new Promise((resolve) => {
        changing = true
        finishChange = () => {
          changing = false
          resolve({ status: 204 })
        }
      }),
  })
  queryClient.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <Routes>
          <Route path="beallitasok" element={<RequireAccount><AccountPage /></RequireAccount>} />
          <Route path="login" element={<h1>Belépés</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { meCalls, finishChange: () => act(() => finishChange()) }
}

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

async function pressSave() {
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
}

/** After the change, every answer is in. */
async function settle() {
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Megváltozott a jelszavad. A többi eszközödről kijelentkeztettünk.'))
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)))
}

it('a return to the tab during Mentés keeps the player on the page after the change', async () => {
  const backend = renderPage()
  await pressSave()
  // Away and back while the change is on its way: the account is asked again.
  await act(async () => void window.dispatchEvent(new Event('visibilitychange')))
  await backend.finishChange()
  await settle()

  expect(screen.queryByRole('heading', { name: 'Belépés' })).toBeNull()
  expect(screen.getByRole('heading', { level: 1, name: 'Beállítások' })).toBeTruthy()
})

it('nothing asked during Mentés: the player stays on the page', async () => {
  const backend = renderPage()
  await pressSave()
  await backend.finishChange()
  await settle()

  expect(backend.meCalls).not.toContain('old session')
  expect(screen.getByRole('heading', { level: 1, name: 'Beállítások' })).toBeTruthy()
})
