/**
 * "Új kódot kérek" is disabled while it sends, so the browser takes the focus from it. After a refusal nothing gave the
 * keyboard back; the code field gets it, as after a code that went out.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const sent = (): Reply => ({
  status: 202,
  data: { data: { email: 'steve@example.com', expires_at: new Date(Date.now() + 900_000).toISOString(), resend_at: new Date().toISOString() } },
})

/** Opens the code step, presses "Új kódot kérek" and waits for the answer. */
async function resend(answer: Reply) {
  let asked = 0
  installFakeBackend({ 'POST /auth/password/forgot': () => (asked++ === 0 ? sent() : answer) })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('E-mail-cím'), { target: { value: 'steve@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  const button = (await screen.findByRole('button', { name: 'Új kódot kérek' })) as HTMLButtonElement
  button.focus()
  fireEvent.click(button)
  // A browser drops the focus of a control that gets disabled; jsdom keeps it.
  await waitFor(() => expect(button.disabled).toBe(true))
  button.blur()
  await waitFor(() => expect(asked).toBe(2))
}

const codeFieldHasFocus = () => waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Kód az e-mailből')))

it('a refused resend puts the keyboard in the code field', async () => {
  await resend({ status: 429, data: { message: 'Túl sok kérés.', code: 'too_many_requests' } })
  await codeFieldHasFocus()
})

it('a new code that went out does the same', async () => {
  await resend(sent())
  await codeFieldHasFocus()
})
