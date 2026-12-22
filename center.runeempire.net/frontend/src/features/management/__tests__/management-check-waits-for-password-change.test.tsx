/**
 * Regression test. The bug it guards against: the password change pauses the queries, because it gives the session a new
 * id, but the Management check goes out offline too, so it went out during the pause as well: when the Google popup
 * reported its end, or when Management was clicked. It carried the ending session, was answered 401, and logged the
 * manager out right after their password had been changed.
 */
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { RequireAccount } from '@/features/auth/guards'
import { stopSignInWatch } from '@/features/management/signIn/popupSignIn'
import { queryClient } from '@/queryClient'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

import { FakeChannel } from './fakeChannel'

const open = vi.fn()

beforeEach(() => {
  FakeChannel.all = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  open.mockReturnValue({ focus() {} })
})

afterEach(() => {
  stopSignInWatch()
  onlineManager.setOnline(true)
  queryClient.clear()
  vi.unstubAllGlobals()
})

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

/** Beállítások, with or without a live grant; a password change stays on its way until `finish`. */
async function openSettings(granted: boolean) {
  const session = { granted, changing: false }
  let finish = () => {}
  const finished = new Promise<Reply>((resolve) => (finish = () => resolve({ status: 204 })))
  const me = () => (session.granted ? signedIn() : SIGNED_OUT)
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me?peek=1': me,
    // A request sent while the change is on its way carries the session the change ends.
    'GET /management/me': async () => {
      if (!session.changing) return me()
      await finished
      return { status: 401, data: { message: 'Ehhez be kell jelentkezned.', code: 'auth.unauthenticated' } }
    },
    'PUT /auth/password': async () => {
      session.changing = true
      const reply = await finished
      session.changing = false
      return reply
    },
  })
  queryClient.setQueryData(['account'], MANAGER)
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <Routes>
          <Route path="beallitasok" element={<RequireAccount><AccountPage /></RequireAccount>} />
          <Route path="login" element={<p>Bejelentkezés</p>} />
          <Route path="management" element={<p>Áttekintés oldal</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(calls).toContain('GET /management/me?peek=1'))
  await settle(50)

  return {
    session,
    openManagement: () => fireEvent.click(screen.getByRole('link', { name: 'Megnyitás' })),
    popupSignedIn: async () => {
      session.granted = true
      const id = String(open.mock.calls[0][0]).split('#')[1]
      await act(async () => FakeChannel.deliver({ id, path: '/management', error: null, email: null }))
    },
    startPasswordChange: async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
      type('Jelenlegi jelszó', 'regi-jelszo')
      type('Új jelszó', 'uj-jelszo-1')
      type('Új jelszó újra', 'uj-jelszo-1')
      fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
      await waitFor(() => expect(session.changing).toBe(true))
    },
    finishPasswordChange: async () => {
      await act(async () => finish())
      await waitFor(() => expect(toastMock.success).toHaveBeenCalled())
      await settle(50)
    },
  }
}

it("the popup's end during a password change opens Management after it, and does not log the manager out", async () => {
  const page = await openSettings(false)
  page.openManagement()
  await page.startPasswordChange()
  await page.popupSignedIn()
  await page.finishPasswordChange()
  expect(screen.queryByText('Bejelentkezés')).toBeNull()
  expect(screen.getByText('Áttekintés oldal')).toBeTruthy()
})

it('a Management click during a password change opens Management after it, and does not log the manager out', async () => {
  const page = await openSettings(true)
  await page.startPasswordChange()
  page.openManagement()
  await settle(50)
  await page.finishPasswordChange()
  expect(screen.queryByText('Bejelentkezés')).toBeNull()
  expect(screen.getByText('Áttekintés oldal')).toBeTruthy()
})

it('without a password change both open Management at once', async () => {
  const page = await openSettings(false)
  page.openManagement()
  await page.popupSignedIn()
  expect(await screen.findByText('Áttekintés oldal')).toBeTruthy()
})
