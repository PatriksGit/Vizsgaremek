/**
 * Regression test (review 2026-12-18, second round, A15-3). The bug it guards against:
 * "Az új jelszó nem lehet ugyanaz, mint a jelenlegi." stays red under Új jelszó after the player corrected the
 * current password, which made the new one right. (The other pair, Új jelszó / Új jelszó újra, clears both ways.)
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Handler } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const ACCOUNT = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'x@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)))

async function openForm(routes: Record<string, Handler>) {
  // App holds the query client and the router as module singletons: a fresh copy per test.
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  installFakeBackend({ 'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }), ...routes })
  window.history.pushState({}, '', '/beallitasok')
  const { default: App } = await import('@/App')
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Jelszó módosítása' }))
}

function fillAndSave(current: string, next: string) {
  type('Jelenlegi jelszó', current)
  type('Új jelszó', next)
  type('Új jelszó újra', next)
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
}

const SAME = 'Az új jelszó nem lehet ugyanaz, mint a jelenlegi.'

it('correcting the current password clears "same as the current one"', { timeout: 15_000 }, async () => {
  await openForm({})
  fillAndSave('Uj-Jelszo-2026', 'Uj-Jelszo-2026')
  await settle()
  expect(screen.queryByText(SAME)).not.toBeNull()

  type('Jelenlegi jelszó', 'Regi-Jelszo-1')
  await settle()
  expect(screen.queryByText(SAME)).toBeNull()
})

it('correcting the new password clears it', { timeout: 15_000 }, async () => {
  await openForm({})
  fillAndSave('Regi-Jelszo-1', 'Regi-Jelszo-1')
  await settle()
  expect(screen.queryByText(SAME)).not.toBeNull()

  type('Új jelszó', 'Uj-Jelszo-2026')
  await settle()
  expect(screen.queryByText(SAME)).toBeNull()
})

it('nothing is red before the first Mentés', { timeout: 15_000 }, async () => {
  await openForm({})
  type('Jelenlegi jelszó', 'a')
  await settle()
  expect(screen.queryAllByRole('alert')).toEqual([])
})
