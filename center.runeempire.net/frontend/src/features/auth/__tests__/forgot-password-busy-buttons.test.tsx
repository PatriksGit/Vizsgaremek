/**
 * Regression test. The bug it guards against: the forgotten password panel's buttons did not say what they were doing
 * like the rest of the login card. "Kód küldése" turned into "Küldés…" (at the registration "Kód küldése…"), and
 * "Kód ellenőrzése" only faded.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
const SENT: Reply = { status: 202, data: { data: { email: 'steve@example.com', expires_at: inMinutes(15), resend_at: inMinutes(10) } } }

/** The panel with an address sent; the code goes out when `sent` resolves, and its check is never answered. */
function sendAddress(sent: Promise<Reply>) {
  installFakeBackend({ 'POST /auth/password/forgot': () => sent, 'POST /auth/password/forgot/verify': () => new Promise(() => {}) })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('E-mail-cím'), { target: { value: 'steve@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
}

it('"Kód küldése" says so while the code is being sent, like at the registration', async () => {
  sendAddress(new Promise(() => {}))
  expect((await screen.findByRole('button', { name: /…$/ })).textContent).toBe('Kód küldése…')
})

it('"Kód ellenőrzése" says so while the code is being checked', async () => {
  sendAddress(Promise.resolve(SENT))
  fireEvent.change(await screen.findByLabelText('Kód az e-mailből'), { target: { value: '123456' } })
  expect((await screen.findByRole('button', { name: /…$/ })).textContent).toBe('Kód ellenőrzése…')
})

it('control: at rest the buttons name what they do', async () => {
  sendAddress(Promise.resolve(SENT))
  expect(await screen.findByRole('button', { name: 'Kód ellenőrzése' })).toBeTruthy()
})
