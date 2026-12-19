/**
 * Regression test (review 2026-12-18, A4-2). The bug it guards against:
 * the 2FA setup's 15 minutes run out; the popup asks a new secret and says "... Olvasd be az új QR-kódot."
 * The new secret's own success dismisses every error toast (src/queryClient.ts), so that line leaves the screen as soon
 * as the new QR code arrives, and the player only sees the popup jump back a step.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { AccountPage } from '@/features/account/AccountPage'
import { queryClient } from '@/queryClient'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
const OTPAUTH = `otpauth://totp/RuneEmpire:Steve_01?secret=${SECRET}&issuer=RuneEmpire`
const EXPIRED = 'A bekapcsolás lejárt, kezdd újra.'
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
  toast.dismiss()
  queryClient.clear()
})

/** In short steps: React shows nothing new inside one act(). */
async function wait(ms: number) {
  for (let passed = 0; passed < ms; passed += 50) await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
}

/** The code is refused as expired; the new secret answers only when `releaseSecret` is called. */
async function letTheSetupExpire(client: QueryClient) {
  let setups = 0
  let releaseSecret!: (reply: Reply) => void
  const secret: Reply = { status: 200, data: { data: { secret: SECRET, otpauth_url: OTPAUTH } } }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'POST /auth/two-factor/setup': () =>
      setups++ === 0 ? secret : new Promise<Reply>((resolve) => (releaseSecret = resolve)),
    'POST /auth/two-factor/enable': () => ({ status: 422, data: { message: EXPIRED, code: 'auth.two_factor_expired' } }),
  })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AccountPage />
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
  const card = within(screen.getByRole('region', { name: 'Kétlépcsős azonosítás' }))
  fireEvent.click(card.getByRole('button', { name: 'Bekapcsolás' }))
  const dialog = await screen.findByRole('dialog', { name: 'Kétlépcsős azonosítás bekapcsolása' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  await within(dialog).findByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')
  // Reading the QR code takes the player longer than the first secret's own dismissal takes to pass.
  await wait(400)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  fireEvent.change(within(dialog).getByLabelText('Jelenlegi jelszó'), { target: { value: 'titkos-jelszo' } })
  fireEvent.change(within(dialog).getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  await waitFor(() => expect(setups).toBe(2))
  return { answerSecret: () => act(async () => releaseSecret(secret)) }
}

const told = () => screen.queryByText(/Olvasd be az új QR-kódot/)

it('the line about the new QR code is still on screen after the new code has arrived', async () => {
  const { answerSecret } = await letTheSetupExpire(queryClient)
  await wait(300)
  await answerSecret()
  // Far less than its eight seconds.
  await wait(700)
  expect(told()).not.toBeNull()
})

it('the same expiry on a client whose successes dismiss no error toast', async () => {
  const { answerSecret } = await letTheSetupExpire(new QueryClient())
  await wait(300)
  await answerSecret()
  await wait(700)
  expect(told()).not.toBeNull()
})
