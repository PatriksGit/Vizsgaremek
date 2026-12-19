/**
 * Regression test (review 2026-12-18, A5-1). The bug it guards against:
 * back from the authenticator app, the tab asks /auth/me again; the player types the code before that answer
 * arrives. The answer, read before the switch, then overwrites the new 2FA state in the cached account: the card says
 * "Kikapcsolva" right after the success screen said it is on (useSetTwoFactorEnabled leaves the running check alone).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Reply } from '@/test/fakeBackend'

vi.mock('@/features/app/AppLayout', async () => {
  const { Outlet } = await import('react-router')
  return { AppLayout: () => <Outlet /> }
})
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
const OFF = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'x@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const card = () => within(screen.getByRole('region', { name: 'Kétlépcsős azonosítás', hidden: true }))
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

async function openCodeStep() {
  // App holds the query client and the router as module singletons: a fresh copy per test.
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  const checks: ((reply: Reply) => void)[] = []
  installFakeBackend({
    // The page's first check answers at once, the later ones when the test says.
    'GET /auth/me': () =>
      screen.queryByRole('region', { name: 'Kétlépcsős azonosítás', hidden: true })
        ? new Promise<Reply>((resolve) => checks.push(resolve))
        : { status: 200, data: { data: OFF } },
    'POST /auth/two-factor/setup': () => ({ status: 200, data: { data: { secret: SECRET, otpauth_url: 'otpauth://totp/x' } } }),
    'POST /auth/two-factor/enable': () => ({ status: 204 }),
  })
  window.history.pushState({}, '', '/beallitasok')
  const { default: App } = await import('@/App')
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Bekapcsolás' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  await within(dialog).findByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  fireEvent.change(within(dialog).getByLabelText('Jelenlegi jelszó'), { target: { value: 'titkos-jelszo' } })
  return { dialog, checks }
}

/** More than a minute in the authenticator app, then back to the tab: the session check goes out. */
async function comeBackFromTheApp(checks: unknown[]) {
  const now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + 61_000)
  window.dispatchEvent(new Event('visibilitychange'))
  await waitFor(() => expect(checks).toHaveLength(1))
}

async function typeCodeAndFinish(dialog: HTMLElement) {
  fireEvent.change(within(dialog).getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Kész' }))
}

it('a session check asked before the switch does not turn the card back off', { timeout: 15_000 }, async () => {
  const { dialog, checks } = await openCodeStep()
  await comeBackFromTheApp(checks)
  await typeCodeAndFinish(dialog)

  checks[0]({ status: 200, data: { data: OFF } })
  await settle()

  expect(card().queryByText('Bekapcsolva')).not.toBeNull()
})

it('the same check answered before the code leaves the card on', { timeout: 15_000 }, async () => {
  const { dialog, checks } = await openCodeStep()
  await comeBackFromTheApp(checks)
  checks[0]({ status: 200, data: { data: OFF } })
  await settle()
  await typeCodeAndFinish(dialog)
  await settle()

  expect(card().queryByText('Bekapcsolva')).not.toBeNull()
})
