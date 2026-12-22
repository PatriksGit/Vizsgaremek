import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, describe, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { RegisterForm } from '@/features/auth/RegisterForm'

import { fillRegistration, registrationSent } from '@/test/authForms'
import { installFakeBackend } from '@/test/fakeBackend'

const NAME_HELD = 'Ez a név már regisztráció alatt áll.'
const RESENT = 'Új kódot küldtünk. A korábbi kód már nem érvényes.'

function renderRegisterForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/register']}>
        <RegisterForm />
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
}

async function sendDetails() {
  fillRegistration()
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  await screen.findByRole('heading', { name: 'Nézd meg az e-mailed' })
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 300))

describe('resend a registration code', () => {
  // Sonner keeps active toasts globally and replays them to the next Toaster.
  afterEach(() => {
    toast.dismiss()
    cleanup()
  })

  it('a resend the backend accepts says a new code was sent', async () => {
    let registerCalls = 0
    installFakeBackend({ 'POST /auth/register': () => (registerCalls++, registrationSent()) })
    renderRegisterForm()
    await sendDetails()

    fireEvent.click(screen.getByRole('button', { name: 'Új kódot kérek' }))

    expect(await screen.findByText(RESENT)).toBeTruthy()
    expect(registerCalls).toBe(2)
  })

  it('a resend the backend refuses with a field error does not claim a new code was sent', async () => {
    let registerCalls = 0
    installFakeBackend({
      'POST /auth/register': () =>
        registerCalls++ === 0
          ? registrationSent()
          : // StartRegistration::nameHeld(): the name was taken while the first code waited.
            { status: 422, data: { message: NAME_HELD, errors: { display_name: [NAME_HELD] } } },
    })
    renderRegisterForm()
    await sendDetails()

    fireEvent.click(screen.getByRole('button', { name: 'Új kódot kérek' }))

    // The player is back on the details step with the backend's reason...
    expect(await screen.findByText(NAME_HELD)).toBeTruthy()
    await settle()
    // ...and no code went out, so nothing may say one did.
    expect(screen.queryByText(RESENT)).toBeNull()
  })
})
