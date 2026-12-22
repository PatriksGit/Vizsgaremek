/**
 * Regression test. The bug it guards against:
 * the manager signs in through the popup, leaves Management and stays on the website. The presence's own answer is
 * still the page load's "no", so nothing asks again when the grant runs out: "Management kilépés" stays in the menu.
 */
import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { stopSignInWatch } from '@/features/management/signIn/popupSignIn'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { openManagerMenu } from '@/test/managementMenu'
import { MANAGER } from '@/test/manager'

import { FakeChannel } from './fakeChannel'
import { renderWebsite } from './signInPages'

const GRANT_MS = 30 * 60_000

const open = vi.fn()
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  FakeChannel.all = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
  open.mockReturnValue({ focus: vi.fn() })
})
afterEach(() => {
  cleanup()
  stopSignInWatch()
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The backend's 30-minute grant: live until `until`, slid by a plain /me, never by a peek. */
function renderHome(signedInAtLoad: boolean) {
  const grant = { until: signedInAtLoad ? Date.now() + GRANT_MS : 0 }
  const reply = (): Reply => ({
    status: 200,
    data: {
      data:
        grant.until > Date.now()
          ? { signed_in: true, email: 'boss@example.com', expires_at: new Date(grant.until).toISOString() }
          : { signed_in: false },
    },
  })
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => {
      if (grant.until > Date.now()) grant.until = Date.now() + GRANT_MS
      return reply()
    },
    'GET /management/me?peek=1': reply,
  })
  renderWebsite('/')
  return { calls, grant }
}

const peeks = (calls: string[]) => calls.filter((call) => call === 'GET /management/me?peek=1').length
const logoutRow = () => screen.queryByRole('menuitem', { name: 'Management kilépés' })

async function openMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Beállítások' })
}

async function backToTheWebsite() {
  await openManagerMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Vissza a Centerbe' }))
  await screen.findByRole('heading', { name: 'Főoldal' })
}

/** The grant runs out, then five more minutes pass on the website. */
const lapse = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(GRANT_MS + 5 * 60_000)
  })

it('after a popup sign-in the Kilépés row goes when the grant runs out', { timeout: 20_000 }, async () => {
  const { calls, grant } = renderHome(false)
  await waitFor(() => expect(peeks(calls)).toBe(1))
  await openMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Management' }))
  expect(open).toHaveBeenCalledTimes(1)
  // Google said yes: the popup reports, the tab asks /me.
  grant.until = Date.now() + GRANT_MS
  const id = String(open.mock.calls[0][0]).split('#')[1]
  await act(async () => FakeChannel.deliver({ id, path: '/management', error: null, email: null }))
  await backToTheWebsite()
  await openMenu()
  expect(logoutRow()).not.toBeNull()

  await lapse()

  expect(grant.until).toBeLessThan(Date.now())
  expect(screen.getByRole('menuitem', { name: 'Beállítások' })).toBeTruthy()
  expect(logoutRow()).toBeNull()
})

it('signed in before the page loaded, the row goes when the grant runs out', { timeout: 20_000 }, async () => {
  const { calls, grant } = renderHome(true)
  await waitFor(() => expect(peeks(calls)).toBe(1))
  await openMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Management' }))
  await backToTheWebsite()
  await openMenu()
  expect(logoutRow()).not.toBeNull()

  await lapse()

  expect(grant.until).toBeLessThan(Date.now())
  expect(screen.getByRole('menuitem', { name: 'Beállítások' })).toBeTruthy()
  expect(logoutRow()).toBeNull()
})
