/**
 * The right code reached the server but its answer got lost: the server used the code up and allows a new one at once
 * (VerifyPasswordReset clears the cooldown). The panel kept counting the old cooldown down, so for up to ten minutes the
 * dead code was all the player had.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const WRONG = 'A kód érvénytelen vagy lejárt.'
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

/** Sends the e-mail step, then types a code the server answers with `verify`. */
async function typeCode(verify: Reply) {
  const calls = installFakeBackend({
    'POST /auth/password/forgot': () => ({
      status: 202,
      data: { data: { email: 'steve@example.com', expires_at: inMinutes(15), resend_at: inMinutes(10) } },
    }),
    'POST /auth/password/forgot/verify': () => verify,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('E-mail-cím'), { target: { value: 'steve@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  fireEvent.change(await screen.findByLabelText('Kód az e-mailből'), { target: { value: '123456' } })
  await waitFor(() => expect(calls).toContain('POST /auth/password/forgot/verify'))
  await waitFor(() => expect((screen.getByLabelText('Kód az e-mailből') as HTMLInputElement).disabled).toBe(false))
  return calls
}

it('after a lost answer a new code can be asked at once', async () => {
  const calls = await typeCode({ status: 504, data: '' })
  fireEvent.click(screen.getByRole('button', { name: /^Új kód/ }))
  await waitFor(() => expect(calls.filter((call) => call === 'POST /auth/password/forgot')).toHaveLength(2))
})

it('after a wrong code the cooldown goes on', async () => {
  await typeCode({ status: 422, data: { message: WRONG, code: 'validation_failed', errors: { code: [WRONG] } } })
  const resend = screen.getByRole('button', { name: /^Új kód \d+ mp múlva$/ }) as HTMLButtonElement
  expect(resend.disabled).toBe(true)
})
