/**
 * Review 2026-12-20 B1-1: when the first session check runs into the 15 s timeout (a backend that hangs, e.g. a frozen
 * database), the error page told every player to check their own internet connection ("Nem sikerült csatlakozni"),
 * although their connection was fine and the server was the one that did not answer.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { stubBrowserApis, type Reply } from '@/test/fakeBackend'

/** The whole app on a backend whose session check answers `me`, a fresh copy per test. */
async function renderAppWithMe(me: () => Reply) {
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  installFakeBackend({ 'GET /auth/me': me })
  window.history.pushState({}, '', '/')
  const { default: App } = await import('@/App')
  render(<App />)
}

beforeEach(stubBrowserApis)
afterEach(cleanup)

describe('the error page after a session check that timed out', { timeout: 15_000 }, () => {
  it('repro: blames the server, not the player connection', async () => {
    await renderAppWithMe(() => {
      // What axios throws when `timeout` passes (clarifyTimeoutError): no response at all.
      throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ETIMEDOUT)
    })

    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('A szerver nem válaszolt időben')
    expect(screen.queryByText(/internetkapcsolatod/)).toBeNull()
  })

  it('control: a dropped connection still points at the connection', async () => {
    await renderAppWithMe(() => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK)
    })

    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('Nem sikerült csatlakozni')
    expect(screen.getByText(/internetkapcsolatod/)).toBeTruthy()
  })
})
