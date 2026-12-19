/**
 * Regression test (review 2026-12-18, A5-2). The bug it guards against:
 * the player leaves Beállítások (the browser's Back) while the 2FA setup's code is being checked, and the late
 * answer says the setup expired. useCodeForm ends an opening only when `active` changes, not when the page goes, so the
 * dialog that is gone asks for another secret and tells the player on another page to scan a QR code that is nowhere.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))
vi.mock('@/features/app/AppLayout', async () => {
  const { Outlet } = await import('react-router')
  return { AppLayout: () => <Outlet /> }
})
vi.mock('@/features/home/HomePage', async () => {
  const { Link } = await import('react-router')
  return { HomePage: () => <Link to="/beallitasok">Beállítások</Link> }
})
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
const ACCOUNT = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'x@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}
const SETUP = 'POST /auth/two-factor/setup'
const EXPIRED: Reply = { status: 422, data: { message: 'A bekapcsolás lejárt.', code: 'auth.two_factor_expired' } }

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

async function sendACode() {
  // App holds the query client and the router as module singletons: a fresh copy per test.
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  let release: (reply: Reply) => void = () => {}
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    [SETUP]: () => ({ status: 200, data: { data: { secret: SECRET, otpauth_url: 'otpauth://totp/x' } } }),
    'POST /auth/two-factor/enable': () => new Promise<Reply>((resolve) => (release = resolve)),
  })
  window.history.pushState({}, '', '/')
  const { default: App } = await import('@/App')
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: 'Beállítások' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Bekapcsolás' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  await within(dialog).findByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  fireEvent.change(within(dialog).getByLabelText('Jelenlegi jelszó'), { target: { value: 'titkos-jelszo' } })
  fireEvent.change(within(dialog).getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  await within(dialog).findByRole('button', { name: 'Bekapcsolás…' })
  const answerExpired = () =>
    act(async () => {
      release(EXPIRED)
      await new Promise((resolve) => setTimeout(resolve, 100))
    })
  return { calls, answerExpired }
}

const setups = (calls: string[]) => calls.filter((call) => call === SETUP).length

it('an expiry that arrives after the player left the page says nothing and asks no new secret', { timeout: 15_000 }, async () => {
  const { calls, answerExpired } = await sendACode()
  act(() => window.history.back())
  await screen.findByRole('link', { name: 'Beállítások' })
  expect(screen.queryByRole('dialog')).toBeNull()

  await answerExpired()

  expect({ toasts: toastMock.error.mock.calls.map(([message]) => message as string), setups: setups(calls) }).toEqual({ toasts: [], setups: 1 })
})

it('with the dialog open the expiry asks a new secret and says so', { timeout: 15_000 }, async () => {
  const { calls, answerExpired } = await sendACode()

  await answerExpired()

  expect(toastMock.error).toHaveBeenCalledWith('A bekapcsolás lejárt. Olvasd be az új QR-kódot.', expect.anything())
  expect(setups(calls)).toBe(2)
})
