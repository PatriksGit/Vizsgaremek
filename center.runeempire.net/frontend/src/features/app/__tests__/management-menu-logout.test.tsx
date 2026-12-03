/**
 * "Management kilépés" (owner, 2026-11-26; 2026-12-01 the Management frame): in the account menu right under the
 * Management row, and on phones on Beállítások, only while the grant is live; on the management pages the frame has
 * its own. Whether the grant is live is asked with /management/me?peek=1, which never slides the 30-minute grant
 * (useManagementPresence; these cases came from the removed sidebar group's test). Rendered with the real
 * management frame, so "home, not Google" is really checked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { AppLayout } from '@/features/app/AppLayout'
import type { Account } from '@/features/auth/api'
import { ManagementPage } from '@/features/management/ManagementPage'
import { RequireManager } from '@/features/management/RequireManager'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}

const GRANT = { signed_in: true, email: 'boss@example.com', expires_at: '2026-11-26T12:30:00Z' }

const signedIn = (minutes = 30): Reply => ({
  status: 200,
  data: { data: { signed_in: true, email: 'boss@example.com', expires_at: new Date(Date.now() + minutes * 60_000).toISOString() } },
})
const SIGNED_OUT: Reply = { status: 200, data: { data: { signed_in: false } } }

const replace = vi.fn()
const assign = vi.fn()
const originalAdapter = http.defaults.adapter

beforeAll(stubBrowserApis)
beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace, assign })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  http.defaults.adapter = originalAdapter
})

let meAnswer: Reply = { status: 200, data: { data: GRANT } }

/** The peek stays unanswered unless a case gives one: most cases are about the frame's cached answer. */
const unanswered = () => new Promise<Reply>(() => {})

function renderAt(path: string, me: unknown = undefined, peek: () => Reply | Promise<Reply> = unanswered) {
  meAnswer = { status: 200, data: { data: GRANT } }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': () => meAnswer,
    'GET /management/me?peek=1': () => peek(),
    'POST /management/logout': () => ({ status: 204 }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  if (me !== undefined) client.setQueryData(['management', 'me', ACCOUNT.uuid], me)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<h1>Főoldal</h1>} />
            <Route path="beallitasok" element={<AccountPage />} />
          </Route>
          {/* Management beside the app's layout, as in App.tsx: its own frame. */}
          <Route
            path="management"
            element={
              <RequireManager>
                <ManagementPage />
              </RequireManager>
            }
          >
            <Route index element={<p>Áttekintés oldal</p>} />
            <Route path="naplo" element={<p>Napló oldal</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { calls, client }
}

const peeks = (calls: string[]) => calls.filter((call) => call === 'GET /management/me?peek=1').length
const slidingAsks = (calls: string[]) => calls.filter((call) => call === 'GET /management/me').length

async function openMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Beállítások' })
}

const logoutRow = () => screen.queryByRole('menuitem', { name: 'Management kilépés' })

/** The menu is still open: a missing Kilépés row means the presence said no, not that the menu closed. */
function expectMenuOpen() {
  expect(screen.getByRole('menuitem', { name: 'Management' })).toBeTruthy()
  expect(screen.getByRole('menuitem', { name: 'Beállítások' })).toBeTruthy()
}

/** Signed in: the Management frame with its own menu. */
async function frameShown() {
  const nav = await screen.findByRole('navigation', { name: 'Management' })
  expect(within(nav).getByRole('link', { name: 'Áttekintés' })).toBeTruthy()
}

it('the menu row shows only with a cached signed-in answer', async () => {
  renderAt('/', { signed_in: false })
  await openMenu()
  expect(logoutRow()).toBeNull()
  cleanup()

  renderAt('/', GRANT)
  await openMenu()
  expect(logoutRow()).toBeTruthy()
})

it('the account menu keeps Management beside Management kilépés while signed in', async () => {
  renderAt('/', GRANT)
  await openMenu()

  const rows = screen.getAllByRole('menuitem').map((row) => row.textContent)
  expect(rows.indexOf('Management')).toBeGreaterThanOrEqual(0)
  // The way out sits right under the way in.
  expect(rows.indexOf('Management kilépés')).toBe(rows.indexOf('Management') + 1)
  expect(screen.getByRole('menuitem', { name: 'Management' }).getAttribute('href')).toBe('/management')
})

it('the menu row reads the cache only', async () => {
  const { calls } = renderAt('/')
  await openMenu()

  expect(logoutRow()).toBeNull()
  expect(calls).not.toContain('GET /management/me')
})

it('the frame\'s logout from a tool page goes home, not to Google', async () => {
  const { calls } = renderAt('/management/naplo')
  await frameShown()
  expect(screen.getByText('Napló oldal')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Management kilépés' }))

  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(calls).toContain('POST /management/logout')
  expect(replace).not.toHaveBeenCalled()
  expect(assign).not.toHaveBeenCalled()
})

it('after the logout the menu no longer offers it (final review 2026-11-26, Important 1)', async () => {
  renderAt('/management/naplo')
  await frameShown()
  fireEvent.click(screen.getByRole('button', { name: 'Management kilépés' }))
  await screen.findByRole('heading', { name: 'Főoldal' })

  await openMenu()
  expect(logoutRow()).toBeNull()
})

it("the account menu's Management kilépés logs out and goes home, not to Google", async () => {
  // From Beállítások, so landing home is a real navigation (on / itself the check would pass without one).
  const { calls } = renderAt('/beallitasok', GRANT)
  await screen.findByRole('heading', { level: 1, name: 'Beállítások' })
  await openMenu()

  fireEvent.click(screen.getByRole('menuitem', { name: 'Management kilépés' }))

  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(calls).toContain('POST /management/logout')
  expect(replace).not.toHaveBeenCalled()
  expect(assign).not.toHaveBeenCalled()

  await openMenu()
  expectMenuOpen()
  expect(logoutRow()).toBeNull()
})

it('every /management/me observer carries retry false, so no re-check ever retries (final review, Minor 2)', async () => {
  const { client } = renderAt('/', GRANT)
  // The app's default (src/queryClient.ts) retries 5xx and network errors; this test client's own default would hide it.
  client.setDefaultOptions({ queries: { retry: 2 } })
  // Re-render the menu alone (a new account object), as a mutation's state change would.
  client.setQueryData(['account'], { ...ACCOUNT, email: 'boss2@example.com' })
  await openMenu()

  const query = client.getQueryCache().find({ queryKey: ['management', 'me', ACCOUNT.uuid] })
  expect(query?.options.retry).toBe(false)
})

it('Beállítások shows the logout row on phones only while signed in', async () => {
  renderAt('/beallitasok', { signed_in: false })
  await screen.findByRole('heading', { level: 1, name: 'Beállítások' })
  expect(screen.queryByRole('button', { name: 'Management kilépés' })).toBeNull()
  cleanup()

  renderAt('/beallitasok', GRANT)
  const button = await screen.findByRole('button', { name: 'Management kilépés' })
  expect(button.closest('.md\\:hidden')).not.toBeNull()

  fireEvent.click(button)
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Főoldal' })).toBeTruthy())
})

// Moved from management-nav-group.test.tsx (the sidebar group is gone; the account menu's row shows the same presence).

it('the row only peeks', async () => {
  const { calls } = renderAt('/', undefined, () => signedIn())
  await openMenu()

  await waitFor(() => expect(logoutRow()).not.toBeNull())
  expect(peeks(calls)).toBeGreaterThan(0)
  expect(slidingAsks(calls)).toBe(0)
})

it('asks again (by peek) once the grant runs out, and hides the row when it did', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let peek = () => signedIn(1)
  const { calls } = renderAt('/', undefined, () => peek())
  await openMenu()
  await waitFor(() => expect(logoutRow()).not.toBeNull())

  peek = () => SIGNED_OUT
  await act(async () => {
    await vi.advanceTimersByTimeAsync(62_000)
  })

  await waitFor(() => expect(logoutRow()).toBeNull())
  expectMenuOpen()
  expect(peeks(calls)).toBeGreaterThanOrEqual(2)
  expect(slidingAsks(calls)).toBe(0)
})

it('a lapse hides the row even after the frame answered (the newest answer wins; final review, Important 1)', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let peek = () => signedIn(1)
  const { calls } = renderAt('/', { ...GRANT, expires_at: new Date(Date.now() + 60_000).toISOString() }, () => peek())
  await waitFor(() => expect(peeks(calls)).toBe(1))
  await openMenu()
  expect(logoutRow()).not.toBeNull()

  peek = () => SIGNED_OUT
  await act(async () => {
    await vi.advanceTimersByTimeAsync(62_000)
  })

  await waitFor(() => expect(logoutRow()).toBeNull())
  expectMenuOpen()
  expect(slidingAsks(calls)).toBe(0)
})

it('a failed peek stops asking and hides the row, also over an older frame answer (final review, Important 2a)', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let peek = () => signedIn(1)
  const { calls } = renderAt('/', { ...GRANT, expires_at: new Date(Date.now() + 60_000).toISOString() }, () => peek())
  await openMenu()
  await waitFor(() => expect(logoutRow()).not.toBeNull())

  peek = () => ({ status: 403, data: { message: 'Ehhez nincs jogosultságod.', code: 'management.forbidden' } })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(62_000)
  })
  await waitFor(() => expect(logoutRow()).toBeNull())
  expectMenuOpen()
  const asked = peeks(calls)

  await act(async () => {
    await vi.advanceTimersByTimeAsync(10_000)
  })
  expect(peeks(calls)).toBe(asked)
  // No ask of any kind: a sliding one would keep the grant alive.
  expect(slidingAsks(calls)).toBe(0)
})

it('a client clock ahead of the server never asks every second (final review, Important 2b)', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  // The server says live, but by this clock the grant ran out already.
  const { calls } = renderAt('/', undefined, () => ({
    status: 200,
    data: { data: { signed_in: true, email: 'boss@example.com', expires_at: new Date(Date.now() - 60_000).toISOString() } },
  }))
  await waitFor(() => expect(peeks(calls)).toBe(1))

  await act(async () => {
    await vi.advanceTimersByTimeAsync(10_000)
  })
  expect(peeks(calls)).toBe(1)
  expect(slidingAsks(calls)).toBe(0)
})
