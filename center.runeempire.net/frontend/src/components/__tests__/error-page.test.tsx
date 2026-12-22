/**
 * The error page (owner, 2026-11-17, like Pterodactyl's): when the session check only fails,
 * the site shows the status code large on top, one line of what happened, and how to reach
 * us. No retry button: refreshing the page asks again. No answer has no code, and only a
 * dropped connection sends the player to their own connection, a timeout does not.
 */
import { act, screen } from '@testing-library/react'
import { AxiosError } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { openApp } from '@/test/app'
import type { Reply } from '@/test/fakeBackend'

/** The whole app on a backend whose session check answers `me`, a fresh copy per test; returns that copy's focus manager. */
async function renderAppWithMe(me: () => Reply | Promise<Reply>) {
  await openApp({ 'GET /auth/me': me })
  const { focusManager } = await import('@tanstack/react-query')
  return focusManager
}

// The whole app renders here: give it the whole-app timeout (frontend CLAUDE.md, Tests).
describe('the error page', { timeout: 15_000 }, () => {
  it('a server error shows 500 and says something went wrong', async () => {
    await renderAppWithMe(() => ({ status: 500, data: { message: 'Váratlan hiba történt.', code: 'server_error' } }))

    expect(await screen.findByRole('heading', { name: 'Valami hiba történt' })).toBeTruthy()
    expect(screen.getByText('500')).toBeTruthy()
    expect(screen.getByText('Hibakód: 500')).toBeTruthy()
    expect(screen.getByText(/Frissítsd az oldalt/)).toBeTruthy()
  })

  it('an unreachable server shows its code and says it is not available', async () => {
    await renderAppWithMe(() => ({ status: 503 }))

    expect(await screen.findByRole('heading', { name: 'A szerver most nem érhető el' })).toBeTruthy()
    expect(screen.getByText('503')).toBeTruthy()
  })

  it('a dropped connection has no code and points at the connection', async () => {
    await renderAppWithMe(() => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK)
    })

    expect(await screen.findByRole('heading', { name: 'Nem sikerült csatlakozni' })).toBeTruthy()
    expect(screen.getByText(/internetkapcsolatod/)).toBeTruthy()
    expect(screen.queryByText(/Hibakód/)).toBeNull()
  })

  it('a check that timed out blames the server, not the connection', async () => {
    await renderAppWithMe(() => {
      // What axios throws when `timeout` passes (clarifyTimeoutError): no response at all.
      throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ETIMEDOUT)
    })

    expect(await screen.findByRole('heading', { name: 'A szerver nem válaszolt időben' })).toBeTruthy()
    expect(screen.queryByText(/internetkapcsolatod/)).toBeNull()
  })

  // TanStack clears `error` when a query without data asks again: the page then fell back to "Valami hiba történt".
  it('keeps what it says while the check is asked again (the player comes back to the tab)', async () => {
    let calls = 0
    const focusManager = await renderAppWithMe(() => {
      calls += 1
      // The second check never gets an answer: a backend that is down answers slowly.
      return calls === 1 ? { status: 503 } : new Promise<Reply>(() => {})
    })
    await screen.findByRole('heading', { name: 'A szerver most nem érhető el' })

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await vi.waitFor(() => expect(calls).toBe(2))

    expect(screen.getByRole('heading', { name: 'A szerver most nem érhető el' })).toBeTruthy()
    expect(screen.getByText('Hibakód: 503')).toBeTruthy()
  })

  it('offers Discord, and no retry button (a page refresh asks again)', async () => {
    await renderAppWithMe(() => ({ status: 500 }))

    await screen.findByRole('heading', { name: 'Valami hiba történt' })
    expect(screen.getByRole('link', { name: /Discord/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Újrapróbálás/ })).toBeNull()
  })
})
