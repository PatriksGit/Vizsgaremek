/**
 * Regression test (review 2026-12-18, second round, A15-1). The bug it guards against:
 * the server switched 2FA on (or off), but its answer is lost. The player closes the popup and the card keeps the old
 * state: "Kikapcsolva" while every login already asks a code, or "Bekapcsolva" while only the password guards the account.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const LOST: Reply = { status: 504, data: '' }
const DONE: Reply = { status: 204 }
const card = () => within(screen.getByRole('region', { name: 'Kétlépcsős azonosítás', hidden: true }))
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)))

/** Beállítások over a server that keeps the account's real 2FA state; `reply` is what reaches the browser of a switch. */
async function openSettings(enabled: boolean, reply: Reply) {
  // App holds the query client and the router as module singletons: a fresh copy per test.
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  const server = { enabled }
  const me: Handler = () => ({
    status: 200,
    data: { data: { uuid: 'u-1', username: 'steve_01', display_name: 'Steve_01', email: 'x@example.com', two_factor_enabled: server.enabled, can_manage: false, registered_at: '2026-01-01T00:00:00Z' } },
  })
  const switchTo = (next: boolean): Handler => () => {
    server.enabled = next
    return reply
  }
  installFakeBackend({
    'GET /auth/me': me,
    'POST /auth/two-factor/setup': () => ({ status: 200, data: { data: { secret: 'JBSWY3DPEHPK3PXP', otpauth_url: 'otpauth://totp/x' } } }),
    'POST /auth/two-factor/enable': switchTo(true),
    'POST /auth/two-factor/disable': switchTo(false),
  })
  window.history.pushState({}, '', '/beallitasok')
  const { default: App } = await import('@/App')
  render(<App />)
  await screen.findByRole('region', { name: 'Kétlépcsős azonosítás' })
  return server
}

async function switchOnAndClose() {
  fireEvent.click(card().getByRole('button', { name: 'Bekapcsolás' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  await within(dialog).findByText('JBSW Y3DP EHPK 3PXP')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  fireEvent.change(within(dialog).getByLabelText('Jelenlegi jelszó'), { target: { value: 'titkos-jelszo' } })
  fireEvent.change(within(dialog).getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  await settle()
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

async function switchOff() {
  fireEvent.click(card().getByRole('button', { name: 'Kikapcsolás' }))
  const dialog = await screen.findByRole('alertdialog')
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: '123456' } })
  await settle()
  const open = screen.queryByRole('alertdialog')
  if (open) fireEvent.keyDown(open, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

const badge = () => card().getByText(/^(Bekapcsolva|Kikapcsolva)$/).textContent

it('a switch-on whose answer was lost shows as on', { timeout: 15_000 }, async () => {
  const server = await openSettings(false, LOST)
  await switchOnAndClose()
  expect(server.enabled).toBe(true)
  expect(badge()).toBe('Bekapcsolva')
})

it('a switch-off whose answer was lost shows as off', { timeout: 15_000 }, async () => {
  const server = await openSettings(true, LOST)
  await switchOff()
  expect(server.enabled).toBe(false)
  expect(badge()).toBe('Kikapcsolva')
})

it('the same switch-on, answered', { timeout: 15_000 }, async () => {
  await openSettings(false, DONE)
  await switchOnAndClose()
  expect(badge()).toBe('Bekapcsolva')
})

it('the same switch-off, answered', { timeout: 15_000 }, async () => {
  await openSettings(true, DONE)
  await switchOff()
  expect(badge()).toBe('Kikapcsolva')
})
