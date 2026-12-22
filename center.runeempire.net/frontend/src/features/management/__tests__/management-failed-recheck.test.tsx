/**
 * Regression test.
 * Coming back to /management (the browser's Back button) after the 5 s fresh window,
 * the page refetches /management/me. When that refetch fails (a 5xx, a timeout, a 429, a 403
 * after the permission was taken away), TanStack keeps the old data and isFetchedAfterMount
 * turns true, so the earlier visit's "signed in" dashboard is shown although nothing confirmed it.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { openManagerMenu } from '@/test/managementMenu'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'

import { HomeWithBack } from './HomeWithBack'
import { frame, frameShown, renderWebsite } from './signInPages'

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
  let answer = signedIn()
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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function visitHomeAndComeBack(next: () => void) {
  await frameShown()
  // Away to the overview through the frame's way back (in the manager's menu), then Back after the 5 s fresh window.
  fireEvent.click(within(await openManagerMenu()).getByRole('menuitem', { name: 'Vissza a Centerbe' }))
  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  await wait(5_500)
  next()
  fireEvent.click(screen.getByRole('button', { name: 'Vissza (böngésző)' }))
}

it('repro: a failed re-check never shows the earlier visit\'s dashboard', { timeout: 15_000 }, async () => {
  const { next } = renderManagementThenHome(DOWN)
  await visitHomeAndComeBack(next)

  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Főoldal' })).toBeNull())
  await wait(300)
  expect(frame()).toBeNull()
})

it('control: a re-check that answers "signed out" does not show the old dashboard and goes to Google', { timeout: 15_000 }, async () => {
  const { next } = renderManagementThenHome(SIGNED_OUT)
  await visitHomeAndComeBack(next)

  await waitFor(() => expect(replace).toHaveBeenCalledWith('/api/management/google/redirect'))
  expect(frame()).toBeNull()
})
