/**
 * Regression test. The bug it guards against:
 * a /management/me answer that was on its way during "Management kilépés" brings the ended grant back into the menu.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { settle } from '@/test/settle'

import { renderSettings } from './signInPages'

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The server decides at once (the session's grant when the request came), the answer travels until it is let through. */
function setup(grantAtLoad: boolean) {
  const server = { grant: grantAtLoad, slow: false, arrive: [] as (() => void)[] }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => {
      const reply = server.grant ? signedIn() : SIGNED_OUT
      return server.slow ? new Promise<Reply>((resolve) => server.arrive.push(() => resolve(reply))) : reply
    },
    'GET /management/me?peek=1': () => (server.grant ? signedIn() : SIGNED_OUT),
    'POST /management/logout': () => {
      server.grant = false
      return { status: 204 }
    },
  })
  const { router } = renderSettings()
  const meCalls = () => calls.filter((call) => call === 'GET /management/me').length
  return { server, router, calls, meCalls, arrive: () => act(async () => server.arrive.splice(0).forEach((let_) => let_())) }
}

const openRow = async () => fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
const logoutRow = () => screen.queryByRole('button', { name: 'Management kilépés' })

async function logoutWith(checkOnItsWay: boolean) {
  const { server, router, meCalls, arrive } = setup(true)
  await waitFor(() => expect(logoutRow()).not.toBeNull())
  if (checkOnItsWay) {
    server.slow = true
    await openRow()
    await waitFor(() => expect(meCalls()).toBe(1))
  }
  fireEvent.click(logoutRow()!)
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  await waitFor(() => expect(logoutRow()).toBeNull())
  await arrive()
  await settle(50)
  expect(server.grant).toBe(false)
  return logoutRow()
}

it('a late check does not bring the Kilépés row back after the logout', async () => {
  const rows: (HTMLElement | null)[] = []
  for (let round = 0; round < 10; round++) {
    rows.push(await logoutWith(true))
    cleanup()
  }
  expect(rows.filter(Boolean)).toHaveLength(0)
})

it('without a late check the row stays away after the logout', async () => {
  expect(await logoutWith(false)).toBeNull()
})
