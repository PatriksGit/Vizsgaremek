/**
 * Regression test. The bug it guards against: a Management sign-in popup closed by hand leaves its watch listening for
 * 15 minutes. A password change in that time pauses the queries (the session gets a new id), but coming back to the
 * window ended that pause too and asked /management/me at once: a request with the ended session, answered 401, and the
 * player whose password had just been changed was logged out.
 */
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { RequireAccount } from '@/features/auth/guards'
import { stopSignInWatch } from '@/features/management/signIn/popupSignIn'
import { signInWithPopup } from '@/features/management/signIn/signInWithPopup'
import { queryClient } from '@/queryClient'
import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

afterEach(() => {
  stopSignInWatch()
  onlineManager.setOnline(true)
  queryClient.clear()
  vi.restoreAllMocks()
})

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
const windowEvent = (name: string) => act(async () => void window.dispatchEvent(new Event(name)))

/** Changes the password; while it is on its way the player leaves the window and comes back. */
async function changePasswordWithLookAway({ popupBefore }: { popupBefore: boolean }) {
  let changing = false
  let sentMeanwhile = 0
  let finish = () => {}
  const finished = new Promise<Reply>((resolve) => (finish = () => resolve({ status: 204 })))
  // A request sent while the change is on its way carries the session the change ends.
  const behindLogin = (reply: Reply) => async () => {
    if (!changing) return reply
    sentMeanwhile += 1
    await finished
    return { status: 401, data: { message: 'Ehhez be kell jelentkezned.', code: 'auth.unauthenticated' } }
  }
  installFakeBackend({
    'GET /auth/me': behindLogin({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': behindLogin({ status: 200, data: { data: { signed_in: false } } }),
    'PUT /auth/password': async () => {
      changing = true
      const reply = await finished
      changing = false
      return reply
    },
  })
  queryClient.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/beallitasok']}>
        <Routes>
          <Route path="beallitasok" element={<RequireAccount><AccountPage /></RequireAccount>} />
          <Route path="login" element={<p>Bejelentkezés</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  if (popupBefore) {
    vi.spyOn(window, 'open').mockReturnValue({ focus() {} } as Window)
    signInWithPopup(queryClient, ACCOUNT.uuid, () => {})
    // Closed by hand: the player is back in the window.
    await windowEvent('focus')
  }

  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(changing).toBe(true))
  await windowEvent('blur')
  await windowEvent('focus')
  await act(async () => finish())
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())
  await settle(50)
  return sentMeanwhile
}

it('a look away during the password change does not log the player out, with a sign-in popup closed before it', async () => {
  // Counted too: a 401 that reaches the page together with the account's next answer leaves no trace on it.
  expect(await changePasswordWithLookAway({ popupBefore: true })).toBe(0)
  expect(screen.queryByText('Bejelentkezés')).toBeNull()
  expect(onlineManager.isOnline()).toBe(true)
})

it('nor without a popup', async () => {
  expect(await changePasswordWithLookAway({ popupBefore: false })).toBe(0)
  expect(screen.queryByText('Bejelentkezés')).toBeNull()
  expect(onlineManager.isOnline()).toBe(true)
})
