/**
 * Leaving the login's 2FA code step ("Vissza a jelszóhoz", or the five minutes ran out) gives the password field the
 * keyboard; coming to the step gives it to the code field.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

import { LoginForm } from '@/features/auth/LoginForm'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

beforeEach(async () => {
  installFakeBackend({
    'POST /auth/login': () => ({ status: 202, data: { data: { two_factor_required: true } } }),
    'POST /auth/login/two-factor': () => ({ status: 422, data: { message: 'A belépés lejárt.', code: 'auth.two_factor_expired' } }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
  fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Belépés' }))
  const code = await screen.findByLabelText('Kód az alkalmazásból')
  await waitFor(() => expect(document.activeElement).toBe(code))
})

const passwordHasFocus = async () => {
  const password = await screen.findByLabelText('Jelszó')
  await waitFor(() => expect(document.activeElement).toBe(password))
}

it('"Vissza a jelszóhoz": the password field has the keyboard', async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Vissza a jelszóhoz' }))
  await passwordHasFocus()
})

it('the five minutes ran out: the password field has the keyboard', async () => {
  fireEvent.change(screen.getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  await passwordHasFocus()
})
