/**
 * Regression test. The bug it guards against:
 * the new password is saved at the server, but the answer is lost. The reset also used the permission up and replaced
 * the session (ResetPasswordController: regenerate(destroy: true)), so the second try the toast asks for is answered
 * "lejárt, kérj új kódot". Nothing ever says that the password may have changed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { fillNewPassword, reachNewPassword, resetCodeSent } from '@/test/authForms'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const EXPIRED = 'A jelszó-visszaállítás lejárt, kérj új kódot.'

/** A server that sets the password and uses the permission up; `lost`: its answer never reaches the browser. */
function server(lost: boolean) {
  const state = { password: 'Regi-Jelszo-1', permission: true }
  installFakeBackend({
    'POST /auth/password/forgot': () => resetCodeSent(),
    'POST /auth/password/forgot/verify': () => ({ status: 200, data: { data: { two_factor_required: false } } }),
    'POST /auth/password/reset': (config): Reply => {
      if (!state.permission) return { status: 422, data: { message: EXPIRED, code: 'auth.reset_expired', errors: { reset: [EXPIRED] } } }
      state.permission = false
      state.password = (JSON.parse(config.data as string) as { password: string }).password
      return lost ? { status: 504, data: '' } : { status: 200, data: { data: { username: 'Steve_01' } } }
    },
    'GET /auth/me': () => ({ status: 200, data: { data: null } }),
  })
  return state
}

async function saveNewPassword() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await reachNewPassword()
  fillNewPassword()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó mentése' }))
  await settle(200)
}

/** Every toast so far, as the player read them. */
const told = () => [...toastMock.success.mock.calls, ...toastMock.error.mock.calls].map(([message]) => message as string).join(' | ')

it('repro: after a lost answer the player is told that the password may have changed', { timeout: 15_000 }, async () => {
  const account = server(true)
  await saveNewPassword()
  // As the toast asks: once more.
  const save = screen.queryByRole('button', { name: 'Jelszó mentése' })
  if (save) fireEvent.click(save)
  await settle(200)

  expect(account.password).toBe('uj-jelszo-2026')
  expect(told()).toMatch(/nem biztos, hogy megváltozott a jelszavad/i)
  expect(toastMock.success).not.toHaveBeenCalled()
})

it('control: the same reset, answered', { timeout: 15_000 }, async () => {
  const account = server(false)
  await saveNewPassword()

  expect(account.password).toBe('uj-jelszo-2026')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})
