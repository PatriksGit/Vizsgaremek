/**
 * Regression test (review 2026-12-18, second round, A15-4). The bug it guards against:
 * Mentés, then another page before the answer. The server refuses the change (a wrong current password); the form
 * the message belongs to is gone, so nothing says that the old password is still the valid one.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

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

const WRONG = 'A jelenlegi jelszó hibás.'

async function saveWithAWrongPassword() {
  let answer: ((reply: Reply) => void) | undefined
  await openForm({ 'PUT /auth/password': () => new Promise<Reply>((resolve) => (answer = resolve)) })
  fillAndSave('elirt-jelszo', 'Uj-Jelszo-2026')
  await waitFor(() => expect(answer).toBeDefined())
  return async () => {
    answer!({ status: 422, data: { message: WRONG, code: 'validation_failed', errors: { current_password: [WRONG] } } })
    await settle()
  }
}

/** What the player can read anywhere: the toasts and the page. */
const told = () => [...toastMock.error.mock.calls.map(([message]) => message as string), document.body.textContent].join(' | ')

it('a refusal after leaving the page is still said', { timeout: 15_000 }, async () => {
  const answerRefused = await saveWithAWrongPassword()
  fireEvent.click(screen.getAllByRole('link', { name: 'Rangok' })[0])
  await settle()
  expect(window.location.pathname).toBe('/rangok')

  await answerRefused()
  expect(told()).toContain(WRONG)
})

it('the same refusal on the page is said on its field', { timeout: 15_000 }, async () => {
  const answerRefused = await saveWithAWrongPassword()
  await answerRefused()
  expect(told()).toContain(WRONG)
})
