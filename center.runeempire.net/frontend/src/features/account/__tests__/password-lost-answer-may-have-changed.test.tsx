/**
 * Regression test. The bug it guards against:
 * the password changed at the server, but its answer is lost. The page says to try again; the change also ended
 * this browser's old session (ChangePasswordController: regenerate(destroy: true)), so the second try lands on the login
 * page, where the old password no longer works. Nothing ever says that the password may have changed.
 */
import { fireEvent, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import type { Handler } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

import { fillAndSave, openPasswordFormInApp } from './settingsPage'

/** A server that changes the password; `lost`: its answer, the new session cookie with it, never reaches the browser. */
function server(lost: boolean): Record<string, Handler> {
  let sessionEnded = false
  return {
    'GET /auth/me': () => ({ status: 200, data: { data: sessionEnded ? null : ACCOUNT } }),
    'PUT /auth/password': () => {
      if (sessionEnded) return { status: 401, data: { message: 'Ehhez be kell jelentkezned.', code: 'unauthenticated' } }
      sessionEnded = lost
      return lost ? { status: 504, data: '' } : { status: 204 }
    },
  }
}

/** Every toast so far, as the player read them. */
const told = () => [...toastMock.success.mock.calls, ...toastMock.error.mock.calls].map(([message]) => message as string).join(' | ')

it('after a lost answer the player is told that the password may have changed', { timeout: 15_000 }, async () => {
  await openPasswordFormInApp(server(true))
  fillAndSave('Regi-Jelszo-1', 'Uj-Jelszo-2026')
  await settle(200)
  // As the toast asks: once more.
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await settle(200)

  expect(window.location.pathname).toBe('/login')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})

it('the same change, answered', { timeout: 15_000 }, async () => {
  await openPasswordFormInApp(server(false))
  fillAndSave('Regi-Jelszo-1', 'Uj-Jelszo-2026')
  await settle(200)

  expect(window.location.pathname).toBe('/beallitasok')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})
