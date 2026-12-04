/**
 * Regression test from the frontend review of 2026-12-04 (A6-1); the bug it guards against:
 * a password change answered after Mégse closes the NEXT opening of the form and empties what the
 * player typed there. The refusal branch of PasswordRow.onSubmit is gated by the `opening` counter, the success
 * branch (close()) is not.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const ACCOUNT = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'steve@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage() {
  let release: ((reply: Reply) => void) | null = null
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'PUT /auth/password': () => new Promise<Reply>((resolve) => (release = resolve)),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AccountPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return {
    answer: async (reply: Reply) => {
      await waitFor(() => expect(release).not.toBeNull())
      release?.(reply)
    },
  }
}

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement

async function fillAndSave() {
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'uj-jelszo-1')
  type('Új jelszó újra', 'uj-jelszo-1')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
}

it('repro: a change answered after Mégse leaves the next opening of the form open and filled', async () => {
  const { answer } = renderPage()
  await fillAndSave()
  // Changed their mind: Mégse, then the form again, typing a different new password.
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'masik-jelszo-2')

  // The first save's late success.
  await answer({ status: 204 })
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  // Harm: the opening the player is typing in is shut and emptied by an answer that belongs to the earlier one.
  expect({
    formOpen: screen.queryByRole('button', { name: 'Jelszó módosítása' }) === null,
    newPassword: field('Új jelszó').value,
  }).toEqual({ formOpen: true, newPassword: 'masik-jelszo-2' })
})

it('control: the same path without the trigger', async () => {
  const { answer } = renderPage()
  await fillAndSave()

  await answer({ status: 204 })
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  // The opening that asked closes and empties, as designed.
  expect(screen.getByRole('button', { name: 'Jelszó módosítása' })).toBeTruthy()
  expect(field('Új jelszó').value).toBe('')
})
