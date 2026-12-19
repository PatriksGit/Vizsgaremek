/**
 * Regression test (review 2026-12-18, A3-3). The bug it guards against:
 * the new password saved without the 2FA code: the error is shown, but its field does not get the keyboard,
 * unlike every other refused field of the form.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ForgotNewPasswordStep } from '@/features/auth/ForgotNewPasswordStep'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const WRONG = 'Hibás kód. Írd be az app mostani kódját.'

beforeAll(stubBrowserApis)
afterEach(cleanup)

const codeField = () => screen.getByLabelText('Kód a hitelesítő alkalmazásból')

async function save(code: string) {
  installFakeBackend({
    'POST /auth/password/reset': () => ({
      status: 422,
      data: { message: WRONG, code: 'validation_failed', errors: { two_factor_code: [WRONG] } },
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ForgotNewPasswordStep twoFactorRequired onDone={() => {}} onExpired={() => {}} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // The step takes the keyboard when it opens (react-hook-form does it on a timer): only then does the player type.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Új jelszó')))
  fireEvent.change(screen.getByLabelText('Új jelszó'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.change(screen.getByLabelText('Új jelszó újra'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.change(codeField(), { target: { value: code } })
  const button = screen.getByRole('button', { name: 'Jelszó mentése' })
  button.focus()
  fireEvent.click(button)
}

it('a missing code: its field has the keyboard', async () => {
  await save('')
  await screen.findByText('Írd be a hitelesítő alkalmazásban látható 6 jegyű kódot.')
  expect(document.activeElement).toBe(codeField())
})

it('a wrong code: its field has the keyboard', async () => {
  await save('111111')
  await screen.findByText(WRONG)
  expect(document.activeElement).toBe(codeField())
})
