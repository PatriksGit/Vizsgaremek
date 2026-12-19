/**
 * Regression test (review 2026-12-19, A23-1). The bug it guards against:
 * the right code creates the account, but the answer is lost. The registration is gone from the server by then
 * (VerifyRegistration deletes it), so the second try the toast asks for is answered "A kód érvénytelen vagy lejárt.".
 * Nothing ever says that the account may be there.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { RegisterForm } from '@/features/auth/RegisterForm'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const INVALID = 'A kód érvénytelen vagy lejárt.'
const ACCOUNT = { uuid: 'u-1', username: 'steve_01', display_name: 'Steve_01', email: 'steve@example.com', two_factor_enabled: false, can_manage: false, registered_at: null }
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)))

/** A server that makes the account on the first right code; `lost`: its answer never reaches the browser. */
function server(lost: boolean) {
  const state = { accounts: 0 }
  installFakeBackend({
    'POST /auth/register': (): Reply => ({
      status: 202,
      data: { data: { email: 'steve@example.com', expires_at: new Date(Date.now() + 900_000).toISOString() } },
    }),
    'POST /auth/register/verify': (): Reply => {
      if (state.accounts > 0) return { status: 422, data: { message: INVALID, code: 'validation_failed', errors: { code: [INVALID] } } }
      state.accounts += 1
      return lost ? { status: 504, data: '' } : { status: 201, data: { data: ACCOUNT } }
    },
  })
  return state
}

async function register() {
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/register']}>
        <RegisterForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  type('Játékosnév', 'Steve_01')
  type('E-mail cím', 'steve@example.com')
  type('Jelszó', 'jelszo-2026')
  type('Jelszó újra', 'jelszo-2026')
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  await screen.findByLabelText('Megerősítő kód')
  type('Megerősítő kód', '123456')
  await settle()
  return client
}

it('repro: after a lost answer the player is told that the account may be there', { timeout: 15_000 }, async () => {
  const made = server(true)
  await register()
  // As the toast asks: once more.
  type('Megerősítő kód', '123456')
  await settle()

  expect(made.accounts).toBe(1)
  expect(toastMock.error.mock.calls.map(([message]) => message as string).join(' | ')).toMatch(/nem biztos, hogy létrejött a fiókod/i)
})

it('control: the same registration, answered', { timeout: 15_000 }, async () => {
  const made = server(false)
  const client = await register()

  expect(made.accounts).toBe(1)
  expect(client.getQueryData(['account'])).toEqual(ACCOUNT)
  expect(toastMock.error).not.toHaveBeenCalled()
})
