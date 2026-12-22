/**
 * Regression test. The bug it guards against:
 * after "Új kódot kérek" mailed a new registration code, nothing has the keyboard: the pressed button was disabled
 * meanwhile. The forgotten password's resend puts it into the code field.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { RegisterForm } from '@/features/auth/RegisterForm'
import { fillRegistration, registrationSent } from '@/test/authForms'
import { installFakeBackend } from '@/test/fakeBackend'

async function sendDetails() {
  installFakeBackend({ 'POST /auth/register': () => registrationSent() })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/register']}>
        <RegisterForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fillRegistration()
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
}

/** A browser drops the focus of a control that gets disabled (Chrome: activeElement is BODY); jsdom keeps it. */
async function losesFocus(control: HTMLButtonElement) {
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
