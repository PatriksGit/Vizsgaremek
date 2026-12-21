/**
 * Review 2026-12-20 B1-2: a 429 that does not come from our backend's own message (Cloudflare's rate limiting rule on
 * /api/*, a launch must; a later backend that answers 429 without a Hungarian text) told the player "Váratlan hiba
 * történt", an unexpected error, and never how long to wait, although the Retry-After header said it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { LoginForm } from '@/features/auth/LoginForm'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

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

/** Cloudflare's own block page: HTML, no JSON, the wait only in the header. */
const cloudflare = (headers: Record<string, string>): Reply => ({ status: 429, data: '<html>Error 1015 You are being rate limited</html>', headers })

describe('a 429 without a message of ours', () => {
  beforeAll(stubBrowserApis)
  afterEach(cleanup)

  it('repro: says it was too many requests and how long to wait', async () => {
    const errorToast = watchErrorToast()
    installFakeBackend({ 'POST /auth/login': () => cloudflare({ 'retry-after': '30' }) })
    renderLogin()
    expect(await errorToast()).toBe('Túl sok kérés érkezett. Próbáld újra 30 másodperc múlva.')
  })

  it('repro: without Retry-After it still says what happened', async () => {
    const errorToast = watchErrorToast()
    installFakeBackend({ 'POST /auth/login': () => cloudflare({}) })
    renderLogin()
    expect(await errorToast()).toBe('Túl sok kérés érkezett. Várj egy kicsit, aztán próbáld újra.')
  })

  it('control: our backend own 429 text is shown as it comes', async () => {
    const errorToast = watchErrorToast()
    const THROTTLED = 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.'
    installFakeBackend({ 'POST /auth/login': () => ({ status: 429, data: { message: THROTTLED, code: 'too_many_requests' }, headers: { 'retry-after': '60' } }) })
    renderLogin()
    expect(await errorToast()).toBe(THROTTLED)
  })
})
