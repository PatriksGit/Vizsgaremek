/**
 * Regression test (review 2026-12-18, second round, A15-2). The bug it guards against:
 * the password changed at the server, but its answer is lost. The page says to try again; the change also ended
 * this browser's old session (ChangePasswordController: regenerate(destroy: true)), so the second try lands on the login
 * page, where the old password no longer works. Nothing ever says that the password may have changed.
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

/** A server that changes the password; `lost`: its answer, the new session cookie with it, never reaches the browser. */
function server(lost: boolean): Record<string, Handler> {
  let sessionEnded = false
  return {
    'GET /auth/me': () => ({ status: 200, data: { data: sessionEnded ? null : ACCOUNT } }),
    'PUT /auth/password': () => {
      if (sessionEnded) return { status: 401, data: { message: 'Ehhez be kell jelentkezned.', code: 'unauthenticated' } }
      sessionEnded = lost
      return lost ? { status: 504, data: '' } : { status: 204 }
    },
  }
}

/** Every toast so far, as the player read them. */
const told = () => [...toastMock.success.mock.calls, ...toastMock.error.mock.calls].map(([message]) => message as string).join(' | ')

it('after a lost answer the player is told that the password may have changed', { timeout: 15_000 }, async () => {
  await openForm(server(true))
  fillAndSave('Regi-Jelszo-1', 'Uj-Jelszo-2026')
  await settle()
  // As the toast asks: once more.
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await settle()

  expect(window.location.pathname).toBe('/login')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})

it('the same change, answered', { timeout: 15_000 }, async () => {
  await openForm(server(false))
  fillAndSave('Regi-Jelszo-1', 'Uj-Jelszo-2026')
  await settle()

  expect(window.location.pathname).toBe('/beallitasok')
  expect(told()).toMatch(/megváltozott a jelszavad/i)
})
