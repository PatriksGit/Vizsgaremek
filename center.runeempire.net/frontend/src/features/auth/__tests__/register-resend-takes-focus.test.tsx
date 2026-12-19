/**
 * Regression test (review 2026-12-18, A3-2). The bug it guards against:
 * after "Új kódot kérek" mailed a new registration code, nothing has the keyboard: the pressed button was disabled
 * meanwhile. The forgotten password's resend puts it into the code field.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { RegisterForm } from '@/features/auth/RegisterForm'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

const codeSent = (): Reply => ({
  status: 202,
  headers: { date: new Date().toUTCString() },
  data: { data: { email: 'steve@example.com', expires_at: new Date(Date.now() + 15 * 60_000).toISOString() } },
})

const WRONG = 'A kód érvénytelen vagy lejárt.'

async function sendDetails() {
  installFakeBackend({
    'POST /auth/register': codeSent,
    'POST /auth/register/verify': () => ({ status: 422, data: { message: WRONG, code: 'validation_failed', errors: { code: [WRONG] } } }),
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
}

/** A browser drops the focus of a control that gets disabled (Chrome: activeElement is BODY); jsdom keeps it. */
async function losesFocus(control: HTMLButtonElement | HTMLInputElement) {
  await waitFor(() => expect(control.disabled).toBe(true))
  control.blur()
}

const codeField = async () => (await screen.findByLabelText('Megerősítő kód')) as HTMLInputElement

async function codeFieldHasKeyboard() {
  const code = await codeField()
  await waitFor(() => expect(code.disabled).toBe(false))
  await waitFor(() => expect(document.activeElement).toBe(code), { timeout: 1000 })
}

it('after a new code went out the code field has the keyboard', async () => {
  await sendDetails()
  await codeField()
  const button = screen.getByRole('button', { name: 'Új kódot kérek' }) as HTMLButtonElement
  button.focus()
  fireEvent.click(button)
  await losesFocus(button)

  await codeFieldHasKeyboard()
})

it('after a refused code the code field has the keyboard', async () => {
  await sendDetails()
  const code = await codeField()
  fireEvent.change(code, { target: { value: '000001' } })
  await losesFocus(code)

  await codeFieldHasKeyboard()
})
