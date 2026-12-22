/**
 * Regression test.
 * The dashboard opened from the menu disappears once its 5 s "fresh" window ends.
 * The menu's fetchQuery answers before the page mounts, so isFetchedAfterMount stays false;
 * when the data turns stale TanStack's stale timer re-renders the observer and the page
 * falls back to the sr-only "Betöltés…" with nothing to refetch it.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { MANAGER, signedIn } from '@/test/manager'

import { frame, frameShown, renderWebsite } from './signInPages'

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': signedIn,
    // The account menu's peek stays unanswered: these tests are about the frame's and the menu's own asks.
    'GET /management/me?peek=1': () => new Promise<never>(() => {}),
  })
  renderWebsite(path)
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

it('repro: the dashboard opened from the menu is still there 6 s later', { timeout: 15_000 }, async () => {
  renderAt('/')
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Management' }))
  await frameShown()

  await wait(6_000)

  expect(frame()).not.toBeNull()
})

it('control: the dashboard loaded directly (bookmark, refresh) is still there 6 s later', { timeout: 15_000 }, async () => {
  renderAt('/management')
  await frameShown()

  await wait(6_000)

  expect(frame()).not.toBeNull()
})
