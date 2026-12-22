/**
 * After "Management kilépés", the browser's Back to an earlier /management entry within
 * 5 s of the last check showed the ended dashboard again, with no new check.
 * The cached signed_in: true answer was still fresh, so freshOnArrival trusted it.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { leaveManagement } from '@/test/managementMenu'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'

import { HomeWithBack } from './HomeWithBack'
import { frame, renderWebsite } from './signInPages'

const frameNav = () => screen.findByRole('navigation', { name: 'Management' })

const replace = vi.fn()
beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace, assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderApp() {
  let granted = true
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => (granted ? signedIn() : SIGNED_OUT),
    // The account menu's peek stays unanswered: these tests are about the frame's and the menu's own asks.
    'GET /management/me?peek=1': () => new Promise<never>(() => {}),
    'POST /management/logout': () => {
      granted = false
      return { status: 204 }
    },
  })
  renderWebsite('/', { home: <HomeWithBack /> })
  return calls
}

async function openFromMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Management' }))
  await screen.findByText('Áttekintés oldal')
}

/**
 * Home -> Management (menu) -> Játékosok (frame link) -> the Áttekintés again (frame link: a second entry) -> Kilépés
 * -> home. (The second entry comes from the frame's own links; the frame stays mounted there, so it asks /me once,
 * not twice.)
 */
async function openTwiceThenLogOut() {
  await openFromMenu()
  fireEvent.click(within(await frameNav()).getByRole('link', { name: 'Játékosok' }))
  await screen.findByText('Játékosok oldal')
  fireEvent.click(within(await frameNav()).getByRole('link', { name: 'Áttekintés' }))
  await screen.findByText('Áttekintés oldal')
  await leaveManagement()
  await screen.findByRole('heading', { name: 'Főoldal' })
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

it('Back right after Kilépés does not show the ended management dashboard', async () => {
  const calls = renderApp()
  await openTwiceThenLogOut()

  fireEvent.click(screen.getByRole('button', { name: 'Vissza (böngésző)' }))
  // Time for the old dashboard to show.
  await wait(300)

  // The grant was dropped at the server: the page must ask again (and go to Google), not show the old answer.
  expect(frame()).toBeNull()
  expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(2)
})

it('control: Back after the 5 s fresh window asks again and goes to Google', { timeout: 15_000 }, async () => {
  const calls = renderApp()
  await openTwiceThenLogOut()
  await wait(5_500)

  fireEvent.click(screen.getByRole('button', { name: 'Vissza (böngésző)' }))

  await waitFor(() => expect(replace).toHaveBeenCalledWith('/api/management/google/redirect'))
  expect(frame()).toBeNull()
  expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(2)
})
