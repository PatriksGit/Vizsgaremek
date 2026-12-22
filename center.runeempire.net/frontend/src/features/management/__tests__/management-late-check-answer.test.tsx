/**
 * Regression test.
 * useOpenManagement acts on its answer wherever the player is by then. Tap "Megnyitás",
 * then (the check is slow, nothing shows it is working) go to another page: the late answer still
 * pulls the player to /management, or, without a grant, off the site to Google.
 * A late FAILURE (a 15 s timeout, a 5xx) still toasted on whatever page the
 * player was on by then.
 * Uses a data router (createMemoryRouter) like the app's createBrowserRouter.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { toastMock } from '@/test/toastMock'

import { renderSettings } from './signInPages'

const SERVER_ERROR: Reply = { status: 500, data: { message: 'Szerverhiba.' } }

const assign = vi.fn()
beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openSettings(me: Reply) {
  let release: (() => void) | null = null
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    // A slow server: the test decides when the check answers.
    'GET /management/me': () => new Promise<Reply>((resolve) => (release = () => resolve(me))),
    // The account menu's peek stays unanswered: these tests are about the frame's and the menu's own asks.
    'GET /management/me?peek=1': () => new Promise<never>(() => {}),
  })
  const { router } = renderSettings(<h1>Főoldal</h1>)
  return {
    router,
    answer: async () => {
      await waitFor(() => expect(release).not.toBeNull())
      await act(async () => release?.())
    },
  }
}

async function tapThenLeave(me: Reply, leave: boolean) {
  const { router, answer } = openSettings(me)
  fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
  // The player changes their mind and opens the overview from the menu.
  if (leave) await act(() => router.navigate('/'))
  await answer()
  await new Promise((resolve) => setTimeout(resolve, 100))
  return router
}

it('repro: a late "signed in" answer does not pull the player back from the page they went to', async () => {
  const router = await tapThenLeave(signedIn(), true)
  expect(router.state.location.pathname).toBe('/')
})

it('repro: a late "signed out" answer does not send the player off to Google from another page', async () => {
  await tapThenLeave(SIGNED_OUT, true)
  expect(assign).not.toHaveBeenCalled()
})

it('control: staying on the page, the answer opens /management', async () => {
  const router = await tapThenLeave(signedIn(), false)
  expect(router.state.location.pathname).toBe('/management')
})

it('control: staying on the page, no grant goes to Google', async () => {
  await tapThenLeave(SIGNED_OUT, false)
  expect(assign).toHaveBeenCalledTimes(1)
})

it('repro: a late failure does not toast on the page the player went to', async () => {
  await tapThenLeave(SERVER_ERROR, true)
  expect(toastMock.error).not.toHaveBeenCalled()
})

it('control: staying on the page, a failure toasts', async () => {
  await tapThenLeave(SERVER_ERROR, false)
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})
