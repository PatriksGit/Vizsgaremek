import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { LoginForm } from '@/features/auth/LoginForm'
import { RegisterForm } from '@/features/auth/RegisterForm'

import { fillRegistration, registrationSent, resetCodeSent } from '@/test/authForms'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'

/** Holds the answer back, so the second click comes while the first request is on its way. */
function slow(reply: Reply) {
  return () => new Promise<Reply>((resolve) => setTimeout(() => resolve(reply), 100))
}

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('double submits', () => {

  it('login: two clicks, one POST', async () => {
    const calls = installFakeBackend({ 'POST /auth/login': slow({ status: 422, data: { message: 'Hibás játékosnév vagy jelszó.' } }) })
    render(wrap(<LoginForm />))
    fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
    fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
    const button = screen.getByRole('button', { name: 'Belépés' })
    fireEvent.click(button)
    await settle(10)
    fireEvent.click(button)
    await settle(300)
    expect(calls.filter((call) => call === 'POST /auth/login')).toHaveLength(1)
  })

  // A second request would be refused by the address's own wait, and the player would read that instead of the code step.
  it('registration details: two clicks, one POST', async () => {
    const calls = installFakeBackend({ 'POST /auth/register': slow(registrationSent()) })
    render(wrap(<RegisterForm />))
    fillRegistration()
    const button = screen.getByRole('button', { name: 'Kód küldése' })
    fireEvent.click(button)
    await settle(10)
    fireEvent.click(button)
    await screen.findByLabelText('Megerősítő kód')
    expect(calls.filter((call) => call === 'POST /auth/register')).toHaveLength(1)
  })

  it('forgotten password address: two clicks, one POST', async () => {
    const calls = installFakeBackend({ 'POST /auth/password/forgot': slow(resetCodeSent()) })
    render(wrap(<ForgotPasswordForm />))
    fireEvent.change(screen.getByLabelText('E-mail-cím'), { target: { value: 'steve@example.com' } })
    const button = screen.getByRole('button', { name: 'Kód küldése' })
    fireEvent.click(button)
    await settle(10)
    fireEvent.click(button)
    await screen.findByLabelText('Kód az e-mailből')
    expect(calls.filter((call) => call === 'POST /auth/password/forgot')).toHaveLength(1)
  })

  it('registration code: the last digit sends it, two clicks on "Fiók létrehozása" add nothing: one verify', async () => {
    const calls = installFakeBackend({
      'POST /auth/register': () => registrationSent(),
      'POST /auth/register/verify': slow({ status: 422, data: { message: 'A kód érvénytelen vagy lejárt.', errors: { code: ['A kód érvénytelen vagy lejárt.'] } } }),
    })
    render(wrap(<RegisterForm />))
    fillRegistration()
    fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
    await screen.findByRole('heading', { name: 'Nézd meg az e-mailed' })

    fireEvent.change(screen.getByLabelText('Megerősítő kód'), { target: { value: '123456' } })
    // The last digit already sent the code, before any click: the button reads "Fiók létrehozása…" now.
    const verifies = () => calls.filter((call) => call === 'POST /auth/register/verify')
    await waitFor(() => expect(verifies()).toHaveLength(1))
    const create = screen.getByRole('button', { name: /^Fiók létrehozása/ })
    fireEvent.click(create)
    await settle(10)
    // The code field waits too while the code is checked.
    expect((screen.getByLabelText('Megerősítő kód') as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(create)
    fireEvent.click(screen.getByRole('button', { name: 'Új kódot kérek' }))
    await settle(300)
    expect(verifies()).toHaveLength(1)
    expect(calls.filter((call) => call === 'POST /auth/register')).toHaveLength(1)
    expect(await screen.findByText('A kód érvénytelen vagy lejárt.')).toBeTruthy()
  })
})
