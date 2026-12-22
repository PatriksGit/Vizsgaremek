/**
 * Regression test.
 * A first load of /management whose /me fails (5xx, timeout) shows the FailedCard.
 * Leaving and coming back with the Back button mounts the page on an errored query without data;
 * useManagementMe's retryOnMount: false then skips the fetch (query-core shouldLoadOnMount), so
 * isFetchedAfterMount never turns true and the page stays on the sr-only "Betöltés…": blank, nothing
 * asks again, although the server answers now.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, signedIn } from '@/test/manager'

import { HomeWithBack } from './HomeWithBack'
import { frameShown, renderWebsite } from './signInPages'

const DOWN: Reply = { status: 500, data: { message: 'Server Error' } }

const replace = vi.fn()
beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace, assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderManagementThenHome(second: Reply) {
  let answer = DOWN
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => answer,
    // The account menu's peek stays unanswered: these tests are about the frame's and the menu's own asks.
    'GET /management/me?peek=1': () => new Promise<never>(() => {}),
  })
  renderWebsite('/management', { home: <HomeWithBack /> })
  return {
    next: () => {
      answer = second
    },
  }
}

async function failThenHomeAndBack(next: () => void) {
  expect(await screen.findByRole('alert')).toBeTruthy()
  // The failed page stands alone (no app menu, no frame): its one link leads back to the Center.
  fireEvent.click(screen.getByRole('link', { name: 'Vissza a Centerbe' }))
  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  next()
  fireEvent.click(screen.getByRole('button', { name: 'Vissza (böngésző)' }))
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Főoldal' })).toBeNull())
}

it('repro: coming back after a failed first load asks again and shows the answer', async () => {
  const { next } = renderManagementThenHome(signedIn())
  await failThenHomeAndBack(next)

  await frameShown()
})

it('control: a failed first load shows the reason, not a blank page', async () => {
  renderManagementThenHome(signedIn())

  // A 5xx without a management code: the app's usual message, not the sign-in text.
  expect((await screen.findByRole('alert')).textContent).toBe('Váratlan hiba történt, próbáld újra később.')
})
