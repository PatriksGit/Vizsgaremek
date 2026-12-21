/**
 * Review 2026-12-20 B1-3: with Cloudflare's Under Attack mode on (the owner's answer to a bot wave), a request whose
 * clearance has run out gets Cloudflare's challenge page instead of an answer (403, HTML, `cf-mitigated: challenge`). A
 * request from the page's own script cannot pass that check, only a page load can, yet the player read "Váratlan hiba
 * történt, próbáld újra később.": trying again later fails the same way until the page is refreshed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { LoginForm } from '@/features/auth/LoginForm'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

function renderLogin() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
  fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Belépés' }))
}

describe('a request stopped by Cloudflare challenge', () => {
  beforeAll(stubBrowserApis)
  afterEach(cleanup)

  it('repro: tells the player to refresh the page', async () => {
    const errorToast = watchErrorToast()
    installFakeBackend({
      'POST /auth/login': () => ({ status: 403, data: '<!DOCTYPE html><title>Just a moment...</title>', headers: { 'cf-mitigated': 'challenge' } }),
    })
    renderLogin()
    expect(await errorToast()).toBe('A biztonsági ellenőrzés lejárt. Frissítsd az oldalt, aztán próbáld újra.')
  })

  it('control: a 403 of our backend keeps its own text', async () => {
    const errorToast = watchErrorToast()
    const ONLY_WEB = 'A bejelentkezés csak a weboldalról lehetséges.'
    installFakeBackend({ 'POST /auth/login': () => ({ status: 403, data: { message: ONLY_WEB } }) })
    renderLogin()
    expect(await errorToast()).toBe(ONLY_WEB)
  })
})
