/**
 * Review 2026-12-20, B3-1: the forgotten password's last step showed the backend's two_factor_code error only when the
 * code field was already there. 2FA switched on after the mailed code was checked (Beállítások in another logged-in browser) made
 * the server ask for the code, and the player saw nothing: the button came back and every press failed silently.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, stubBrowserApis, type Handler } from '@/test/fakeBackend'

const ASKED = 'Add meg a hitelesítő alkalmazásban látható kódot.'

function backend(reset: Handler) {
  const now = Date.now()
  installFakeBackend({
    'POST /auth/password/forgot': () => ({
      status: 202,
      headers: { date: new Date(now).toUTCString() },
      data: { data: { email: 'steve@example.com', expires_at: new Date(now + 900_000).toISOString(), resend_at: new Date(now + 600_000).toISOString() } },
    }),
    // The code checked out while the account had no 2FA yet.
    'POST /auth/password/forgot/verify': () => ({ status: 200, data: { data: { two_factor_required: false } } }),
    'POST /auth/password/reset': reset,
    'GET /auth/me': () => ({ status: 200, data: { data: null } }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordForm />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function saveNewPassword() {
  const panel = within(screen.getByRole('region', { name: 'Elfelejtett jelszó' }))
  fireEvent.change(panel.getByLabelText('E-mail cím'), { target: { value: 'steve@example.com' } })
  fireEvent.click(panel.getByRole('button', { name: 'Kód küldése' }))
  fireEvent.change(await panel.findByLabelText('Kód az e-mailből'), { target: { value: '123456' } })
  fireEvent.change(await screen.findByLabelText('Új jelszó'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.change(screen.getByLabelText('Új jelszó újra'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó mentése' }))
}

describe('the server asks the 2FA code the panel did not expect (B3-1)', { timeout: 15_000 }, () => {
  beforeAll(stubBrowserApis)
  afterEach(cleanup)

  it('repro: says what the server asked and gives the code field', async () => {
    backend(() => ({ status: 422, data: { message: ASKED, code: 'validation_failed', errors: { two_factor_code: [ASKED] } } }))
    await saveNewPassword()

    expect(await screen.findByText(ASKED, {}, { timeout: 1500 })).toBeTruthy()
    const code = screen.getByLabelText('Kód a hitelesítő alkalmazásból')
    await waitFor(() => expect(document.activeElement).toBe(code))
  })

  it('control: a refused new password still shows under its field', async () => {
    const SHORT = 'A jelszó legalább 8 karakter legyen.'
    backend(() => ({ status: 422, data: { message: SHORT, code: 'validation_failed', errors: { password: [SHORT] } } }))
    await saveNewPassword()

    expect(await screen.findByText(SHORT)).toBeTruthy()
  })
})
