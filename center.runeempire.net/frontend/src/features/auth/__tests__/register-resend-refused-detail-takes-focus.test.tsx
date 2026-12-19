/**
 * Regression test (review 2026-12-18, A3-5). The bug it guards against:
 * "Új kódot kérek" refused because of a detail (the name was taken meanwhile) takes the player back to fix it, but
 * the field to fix does not get the keyboard: it is focused before the details step is on the page again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { RegisterForm } from '@/features/auth/RegisterForm'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const NAME_HELD = 'Ez a név már regisztráció alatt áll.'
const nameHeld: Reply = { status: 422, data: { message: NAME_HELD, code: 'validation_failed', errors: { display_name: [NAME_HELD] } } }

beforeAll(stubBrowserApis)
afterEach(cleanup)

const codeSent = (): Reply => ({
  status: 202,
  headers: { date: new Date().toUTCString() },
  data: { data: { email: 'steve@example.com', expires_at: new Date(Date.now() + 15 * 60_000).toISOString() } },
})

/** Opens the form and sends the details; the replies answer the first send, then the resend. */
async function sendDetails(...replies: Reply[]) {
  installFakeBackend({ 'POST /auth/register': () => replies.shift() ?? codeSent() })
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

async function resend() {
  const button = (await screen.findByRole('button', { name: 'Új kódot kérek' })) as HTMLButtonElement
  button.focus()
  fireEvent.click(button)
  // A browser drops the focus of a button that gets disabled (Chrome: activeElement is BODY); jsdom keeps it.
  await waitFor(() => expect(button.disabled).toBe(true))
  button.blur()
}

it('a detail refused at the resend: the field to fix has the keyboard', async () => {
  await sendDetails(codeSent(), nameHeld)
  await resend()

  await screen.findByText(NAME_HELD)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Játékosnév')), { timeout: 1000 })
})

it('the same detail refused at the first send: the field to fix has the keyboard', async () => {
  await sendDetails(nameHeld)

  await screen.findByText(NAME_HELD)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Játékosnév')), { timeout: 1000 })
})
