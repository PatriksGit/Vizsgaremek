/**
 * The Management menu item and the /management page (owner, 2026-11-23): no
 * login card. The menu asks /management/me first (useOpenManagement): a live
 * grant opens /management in the app, none goes to the Google redirect; a
 * signed-out /management forwards there at once, and a failed sign-in (?error=)
 * toasts the reason and goes home.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Account } from '@/features/auth/api'
import { installFakeBackend, type Handler, type Reply } from '@/test/fakeBackend'
import { leaveManagement } from '@/test/managementMenu'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { toastMock } from '@/test/toastMock'

import { frame, frameShown, renderWebsite } from './signInPages'

const GOOGLE = '/api/management/google/redirect'

// The page leaves the SPA with location.replace / assign: jsdom cannot navigate, so every test gets stubs.
const replace = vi.fn()
const assign = vi.fn()

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace, assign })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

let lastCalls: string[] = []
const meCalls = () => lastCalls.filter((call) => call === 'GET /management/me').length

function renderAt(path: string, account: Account, me: Handler = () => SIGNED_OUT, logout: Handler = () => ({ status: 204 })) {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /management/me': me,
    // The account menu's peek stays unanswered: these tests are about the frame's own ask.
    'GET /management/me?peek=1': () => new Promise<Reply>(() => {}),
    'POST /management/logout': logout,
  })
  lastCalls = calls
  renderWebsite(path, { account })
  return calls
}

it('the Management menu item checks first: a live grant opens the dashboard inside the app, only with can_manage', async () => {
  renderAt('/', MANAGER, signedIn)
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  const item = await screen.findByRole('menuitem', { name: 'Management' })
  expect(item.getAttribute('href')).toBe('/management')
  fireEvent.click(item)
  await frameShown()
  expect(assign).not.toHaveBeenCalled()
  expect(replace).not.toHaveBeenCalled()
  cleanup()

  renderAt('/', { ...MANAGER, can_manage: false })
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Beállítások' })
  expect(screen.queryByRole('menuitem', { name: 'Management' })).toBeNull()
})

it('without a live grant the menu item goes straight to Google: the management page never starts loading', async () => {
  const calls = renderAt('/', MANAGER, () => SIGNED_OUT)
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Management' }))
  await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE))
  expect(screen.getByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(screen.queryByText('Átirányítás a Google-belépéshez…')).toBeNull()
  expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(1)
})

it('the settings page has a Management row linking to /management, only with can_manage', async () => {
  renderAt('/beallitasok', MANAGER)
  const link = await screen.findByRole('link', { name: 'Megnyitás' })
  expect(link.getAttribute('href')).toBe('/management')
  fireEvent.click(link)
  await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE))
  cleanup()

  renderAt('/beallitasok', { ...MANAGER, can_manage: false })
  await screen.findByRole('heading', { level: 1, name: 'Beállítások' })
  expect(screen.queryByRole('link', { name: 'Megnyitás' })).toBeNull()
})

it('/management without can_manage goes home', async () => {
  const calls = renderAt('/management', { ...MANAGER, can_manage: false })
  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(calls).not.toContain('GET /management/me')
  expect(document.querySelector('[data-quiet]')).toBeNull()
})

// A failure without a management code shows the app's usual, exact message.
it('a failed check names a management code by its own text, anything else by the app\'s usual message', async () => {
  const failedWith = async (reply: Reply) => {
    renderAt('/management', MANAGER, () => reply)
    const text = (await screen.findByRole('alert')).textContent
    cleanup()
    return text
  }

  expect(await failedWith({ status: 403, data: { message: 'Ehhez nincs jogosultságod.', code: 'management.forbidden' } })).toBe(
    'Ehhez nincs jogosultságod.',
  )
  expect(await failedWith({ status: 503, data: {} })).toBe('A szerver most nem érhető el, próbáld újra később.')
  expect(await failedWith({ status: 500, data: { message: 'Server Error' } })).toBe('Váratlan hiba történt, próbáld újra később.')
})

it('signed out without an error forwards to the Google redirect at once, with no login card', async () => {
  renderAt('/management', MANAGER)
  await waitFor(() => expect(replace).toHaveBeenCalledWith(GOOGLE))
  expect(replace).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('status').textContent).toBe('Átirányítás a Google-belépéshez…')
  expect(screen.queryByText('Management belépés')).toBeNull()
  expect(document.title).toBe('Management | RuneCenter')
})

async function expectToastAndHome(text: string, description?: string) {
  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(toastMock.error).toHaveBeenCalledTimes(1)
  expect(toastMock.error).toHaveBeenCalledWith(text, { id: 'error', duration: 8000, description })
  expect(replace).not.toHaveBeenCalled()
  // Home without the page-load build-up (AppLayout data-quiet), so it does not look like a fresh login.
  expect(document.querySelector('[data-quiet]')).not.toBeNull()
  // The management page itself never loads: no /me request.
  expect(meCalls()).toBe(0)
}

it('a failed sign-in toasts the reason and goes home, with no error page and no redirect', async () => {
  renderAt('/management?error=management.google_failed', MANAGER)
  await expectToastAndHome('A Google-belépés most nem sikerült, próbáld újra.')
  expect(screen.queryByText('Management belépés')).toBeNull()
})

it('an unknown or empty error code toasts the generic text, never the raw parameter', async () => {
  renderAt('/management?error=<script>', MANAGER)
  await expectToastAndHome('A belépés nem sikerült.')
  cleanup()
  vi.clearAllMocks()

  renderAt('/management?error=', MANAGER)
  await expectToastAndHome('A belépés nem sikerült.')
})

it('the throttle error uses the backend text', async () => {
  renderAt('/management?error=too_many_requests', MANAGER)
  await expectToastAndHome('Túl sok próbálkozás, próbáld újra később.')
})

it('not_allowed names the address Google returned, but only when it is an address', async () => {
  renderAt('/management?error=management.not_allowed&email=stranger%40example.com', MANAGER)
  await expectToastAndHome('Ez az e-mail-cím nem jogosult a belépésre.', 'Ezzel a címmel próbáltad: stranger@example.com')
  cleanup()
  vi.clearAllMocks()

  renderAt('/management?error=management.not_allowed&email=Hívj%20fel%20a%20%2B36...', MANAGER)
  await expectToastAndHome('Ez az e-mail-cím nem jogosult a belépésre.')
})

it("signed in shows the Management frame; the frame's Kilépés calls the logout and goes home, not to Google", async () => {
  const calls = renderAt('/management', MANAGER, signedIn)
  await frameShown()

  await leaveManagement()

  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(calls).toContain('POST /management/logout')
  expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(1)
  expect(replace).not.toHaveBeenCalled()
})

it('after Kilépés, opening Management again never shows the old dashboard before going to Google', async () => {
  let granted = true
  renderAt('/management', MANAGER, () => (granted ? signedIn() : SIGNED_OUT), () => {
    granted = false
    return { status: 204 }
  })
  await leaveManagement()
  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()

  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Management' }))
  // The cached signed-in answer is not shown: the menu asks first and goes straight to Google.
  expect(frame()).toBeNull()
  await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE))
  expect(frame()).toBeNull()
  expect(screen.getByRole('heading', { name: 'Főoldal' })).toBeTruthy()
})

it('a failed logout toasts the error and stays signed in', async () => {
  renderAt('/management', MANAGER, signedIn, () => ({ status: 500, data: { message: 'Hiba történt.' } }))
  await leaveManagement()
  await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
  expect(frame()).not.toBeNull()
})
