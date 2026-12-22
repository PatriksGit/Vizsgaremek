import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import { LoginForm } from '@/features/auth/LoginForm'
import { http } from '@/lib/api'

import { watchErrorToast } from '@/test/errorToast'
import { answer, installFakeBackend, type Reply } from '@/test/fakeBackend'

/** The login form with a name and a password sent; each test says what the backend answers. */
function renderLogin() {
  const queryClient = new QueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
  fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Belépés' }))
  return queryClient
}

const alertText = async () => (await screen.findByRole('alert')).textContent

describe('login failures as the player reads them', () => {

  const cases: [string, Reply, string][] = [
    ['429 throttled', { status: 429, data: { message: 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.', code: 'too_many_requests' } }, 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.'],
    ['403 no session', { status: 403, data: { message: 'A bejelentkezés csak a weboldalról lehetséges.', code: 'auth.website_only' } }, 'A bejelentkezés csak a weboldalról lehetséges.'],
    ['500 debug exception text', { status: 500, data: { message: 'SQLSTATE[HY000] [2002] Connection refused' } }, 'Váratlan hiba történt, próbáld újra később.'],
    ['503 with a backend message', { status: 503, data: { message: 'A szolgáltatás most nem érhető el, próbáld újra később.', code: 'service_unavailable' } }, 'A szolgáltatás most nem érhető el, próbáld újra később.'],
    ['502 proxy HTML page', { status: 502, data: '<html>Bad gateway</html>' }, 'A szerver most nem érhető el, próbáld újra később.'],
    ['504 proxy empty body', { status: 504, data: '' }, 'A szerver most nem érhető el, próbáld újra később.'],
    ['530 Cloudflare origin down', { status: 530, data: '<html>1033</html>' }, 'A szerver most nem érhető el, próbáld újra később.'],
    ['401 (cannot happen on login)', { status: 401, data: { message: 'Ehhez be kell jelentkezned.' } }, 'Váratlan hiba történt, próbáld újra később.'],
  ]

  it.each(cases)('%s', async (_name, reply, shown) => {
    const errorToast = watchErrorToast()
    installFakeBackend({ 'POST /auth/login': () => reply })
    renderLogin()
    expect(await errorToast()).toBe(shown)
    // Nothing in the form: it would push the fields down.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('422 wrong credentials: under the password, no toast', async () => {
    const WRONG = 'Hibás játékosnév vagy jelszó.'
    const toasted = vi.spyOn(toast, 'error').mockClear()
    installFakeBackend({ 'POST /auth/login': () => ({ status: 422, data: { message: WRONG, errors: { username: [WRONG] } } }) })
    renderLogin()
    expect(await alertText()).toBe(WRONG)
    expect(screen.getByLabelText('Jelszó').getAttribute('aria-invalid')).toBe('true')
    expect(toasted).not.toHaveBeenCalled()
  })

  it('419 twice: the session-expired text after one retry', async () => {
    const errorToast = watchErrorToast()
    const calls = installFakeBackend({ 'POST /auth/login': () => ({ status: 419, data: { message: 'CSRF token mismatch.' } }) })
    renderLogin()
    expect(await errorToast()).toBe('A munkamenet lejárt. Frissítsd az oldalt, és ellenőrizd, hogy a sütik engedélyezve vannak.')
    expect(calls.filter((call) => call === 'POST /auth/login')).toHaveLength(2)
    expect(calls.filter((call) => call === 'GET /sanctum/csrf-cookie').length).toBeGreaterThanOrEqual(1)
  })

  it('419 once: a fresh CSRF cookie and the same login again succeeds, with the same body', async () => {
    let attempts = 0
    const bodies: unknown[] = []
    installFakeBackend({
      'POST /auth/login': (config) => {
        bodies.push(config.data)
        return attempts++ === 0
          ? { status: 419, data: { message: 'CSRF token mismatch.' } }
          : { status: 200, data: { data: { uuid: 'u', username: 'steve_01', display_name: 'Steve_01', registered_at: null } } }
      },
    })
    const queryClient = renderLogin()
    await waitFor(() => expect(queryClient.getQueryData(['account'])).toMatchObject({ display_name: 'Steve_01' }))
    expect(bodies).toHaveLength(2)
    expect(bodies[1]).toBe(bodies[0])
  })

  it('no answer at all (network down)', async () => {
    const errorToast = watchErrorToast()
    installFakeBackend({})
    http.defaults.adapter = (config) =>
      config.url === '/sanctum/csrf-cookie'
        ? answer(config, { status: 204 })
        : Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {}))
    renderLogin()
    expect(await errorToast()).toBe('Nem sikerült elérni a szervert. Ellenőrizd az internetkapcsolatod.')
  })
})
