/**
 * Regression test (review 2026-12-18, second round, A13-2). The bug it guards against:
 * the name or the address got an account while the registration was pending. The backend drops the pending
 * registration and says "regisztrálj újra", but sending the same details again opens the dead code's step without asking
 * the backend, so the player never learns which detail is taken.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { RegisterForm } from '@/features/auth/RegisterForm'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

// VerifyRegistration::takenMeanwhile() and RegisterRequest's unique name.
const TAKEN_MEANWHILE = 'Ez a név vagy e-mail cím időközben foglalt lett. Ha most regisztráltál, próbálj belépni, különben regisztrálj újra.'
const NAME_TAKEN = 'Ez a név már foglalt.'

beforeAll(stubBrowserApis)
afterEach(cleanup)

const refusal = (key: string, message: string): Reply => ({
  status: 422,
  data: { message, code: 'validation_failed', errors: { [key]: [message] } },
})

/** Registers Steve_01, whose name gets an account before the code is typed, and goes back to the details. */
async function refusedAndBack() {
  let taken = false
  const calls = installFakeBackend({
    'POST /auth/register': (config) => {
      const { display_name, email } = JSON.parse(config.data as string) as { display_name: string; email: string }
      if (taken && display_name === 'Steve_01') return refusal('display_name', NAME_TAKEN)
      return {
        status: 202,
        headers: { date: new Date().toUTCString() },
        data: { data: { email, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() } },
      }
    },
    'POST /auth/register/verify': () => {
      taken = true
      return refusal('email', TAKEN_MEANWHILE)
    },
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/register']}>
        <RegisterForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
  fireEvent.change(screen.getByLabelText('E-mail cím'), { target: { value: 'steve@example.com' } })
  fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.change(screen.getByLabelText('Jelszó újra'), { target: { value: 'jelszo-2026' } })
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))

  const errorToast = watchErrorToast()
  fireEvent.change(await screen.findByLabelText('Megerősítő kód'), { target: { value: '123456' } })
  expect(await errorToast()).toBe(TAKEN_MEANWHILE)
  const back = screen.getByRole('button', { name: 'Javítsd ki' }) as HTMLButtonElement
  await waitFor(() => expect(back.disabled).toBe(false))
  fireEvent.click(back)
  return calls
}

const sends = (calls: string[]) => calls.filter((call) => call === 'POST /auth/register').length

it('registering again with the same details says the name is taken', async () => {
  const calls = await refusedAndBack()
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))

  await waitFor(() => expect(screen.queryByText(NAME_TAKEN)).not.toBeNull(), { timeout: 1000 })
  expect(sends(calls)).toBe(2)
})

it('registering again with another name gets a code', async () => {
  const calls = await refusedAndBack()
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_02' } })
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))

  await screen.findByLabelText('Megerősítő kód')
  expect(sends(calls)).toBe(2)
})
