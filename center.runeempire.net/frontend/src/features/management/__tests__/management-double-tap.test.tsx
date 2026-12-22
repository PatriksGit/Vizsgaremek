/**
 * Regression test.
 * useOpenManagement has no "already checking" state. A second tap on the phone row's
 * "Megnyitás" while /management/me is on its way (a slow server: nothing on screen shows that
 * the first tap is working) shares the same fetch, and both handlers act on its answer:
 * signed in, navigate('/management') runs twice, so the Back button stays on /management;
 * signed out, window.location.assign() to the Google redirect runs twice.
 * Uses a data router (createMemoryRouter) like the app's createBrowserRouter.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'

import { frameShown, renderSettings } from './signInPages'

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
  const { router } = renderSettings()
  return {
    router,
    answer: async () => {
      await waitFor(() => expect(release).not.toBeNull())
      await act(async () => release?.())
    },
  }
}

async function tap(times: number, me: Reply) {
  const { router, answer } = openSettings(me)
  const link = await screen.findByRole('link', { name: 'Megnyitás' })
  for (let i = 0; i < times; i++) fireEvent.click(link)
  await answer()
  return router
}

it('repro: two taps while the check runs still leave one /management entry: Back returns to the settings', async () => {
  const router = await tap(2, signedIn())
  await frameShown()

  await act(() => router.navigate(-1))

  await waitFor(() => expect(router.state.location.pathname).toBe('/beallitasok'))
})

it('repro: two taps while the check runs start one navigation to Google, not two', async () => {
  await tap(2, SIGNED_OUT)
  await waitFor(() => expect(assign).toHaveBeenCalled())
  expect(assign).toHaveBeenCalledTimes(1)
})

it('control: one tap, then Back returns to the settings', async () => {
  const router = await tap(1, signedIn())
  await frameShown()

  await act(() => router.navigate(-1))

  await waitFor(() => expect(router.state.location.pathname).toBe('/beallitasok'))
})

it('control: one tap starts one navigation to Google', async () => {
  await tap(1, SIGNED_OUT)
  await waitFor(() => expect(assign).toHaveBeenCalled())
  expect(assign).toHaveBeenCalledTimes(1)
})
