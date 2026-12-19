/**
 * Regression test (review 2026-12-19, A23-1). The bug it guards against:
 * the new password is saved at the server, but the answer is lost. The reset also used the permission up and replaced
 * the session (ResetPasswordController: regenerate(destroy: true)), so the second try the toast asks for is answered
 * "lejárt, kérj új kódot". Nothing ever says that the password may have changed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const EXPIRED = 'A jelszó-visszaállítás lejárt, kérj új kódot.'
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)))

/** A server that sets the password and uses the permission up; `lost`: its answer never reaches the browser. */
function server(lost: boolean) {
  const state = { password: 'Regi-Jelszo-1', permission: true }
  installFakeBackend({
    'POST /auth/password/forgot': (): Reply => {
      const until = new Date(Date.now() + 900_000).toISOString()
      return { status: 202, data: { data: { email: 'steve@example.com', expires_at: until, resend_at: until } } }
    },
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

async function resetTo(password: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  type('E-mail cím', 'steve@example.com')
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  await screen.findByLabelText('Kód az e-mailből')
  type('Kód az e-mailből', '123456')
  await screen.findByLabelText('Új jelszó')
  type('Új jelszó', password)
  type('Új jelszó újra', password)
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó mentése' }))
  await settle()
}

/** Every toast so far, as the player read them. */
const told = () => [...toastMock.success.mock.calls, ...toastMock.error.mock.calls].map(([message]) => message as string).join(' | ')

it('repro: after a lost answer the player is told that the password may have changed', { timeout: 15_000 }, async () => {
  const account = server(true)
  await resetTo('Uj-Jelszo-2026')
  // As the toast asks: once more.
  const save = screen.queryByRole('button', { name: 'Jelszó mentése' })
  if (save) fireEvent.click(save)
  await settle()

  expect(account.password).toBe('Uj-Jelszo-2026')
  expect(told()).toMatch(/nem biztos, hogy megváltozott a jelszavad/i)
  expect(toastMock.success).not.toHaveBeenCalled()
})

it('control: the same reset, answered', { timeout: 15_000 }, async () => {
  const account = server(false)
  await resetTo('Uj-Jelszo-2026')

  expect(account.password).toBe('Uj-Jelszo-2026')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})
