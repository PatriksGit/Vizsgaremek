/**
 * The Management menu's Google sign-in popup (spec 2026-12-03): the click opens the popup at once, the
 * popup's message (or the tab's focus) only makes the tab ask /management/me again, and only that answer
 * opens Management. window.open returns a fake window or null; BroadcastChannel is a fake that delivers
 * the popup's message with the id the click put in the popup's address.
 */
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import type { Account } from '@/features/auth/api'
import { accountQueryKey } from '@/features/auth/queries'
import { POPUP_START_PATH, stopSignInWatch, type PopupResult } from '@/features/management/popupSignIn'
import { ManagementPage } from '@/features/management/ManagementPage'
import { RequireManager } from '@/features/management/RequireManager'
import { errorText } from '@/features/management/signInErrors'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'steve@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}
const SIGNED_IN: Reply = { status: 200, data: { data: { signed_in: true, email: 'admin@example.com', expires_at: '2026-11-23T12:30:00Z' } } }
const SIGNED_OUT: Reply = { status: 200, data: { data: { signed_in: false } } }
const FAILED: Reply = { status: 500, data: { message: 'Szerverhiba' } }

class FakeChannel {
  static all: FakeChannel[] = []
  private listeners = new Set<(event: MessageEvent) => void>()
  constructor() {
    FakeChannel.all.push(this)
  }
  postMessage() {}
  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }
  removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.delete(listener)
  }
  close() {
    this.listeners.clear()
  }
  deliver(data: unknown) {
    for (const listener of [...this.listeners]) listener({ data } as MessageEvent)
  }
}
const deliver = (data: unknown) => act(async () => FakeChannel.all.forEach((channel) => channel.deliver(data)))
const message = (id: string, extra: Partial<PopupResult> = {}): PopupResult => ({ id, path: '/management', error: null, email: null, ...extra })
const focusTab = () => act(async () => void window.dispatchEvent(new Event('focus')))

const assign = vi.fn()
const open = vi.fn()
const popupWindow = { focus: vi.fn() }
beforeAll(stubBrowserApis)
beforeEach(() => {
  FakeChannel.all = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('open', open)
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign })
  open.mockReturnValue(popupWindow)
})
afterEach(() => {
  cleanup()
  stopSignInWatch()
  onlineManager.setOnline(true)
  sessionStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

/** The watch id the click put after the hash of the popup's address. */
const idOf = (call: number) => String(open.mock.calls[call][0]).split('#')[1]

type Setup = { me?: Reply; presence?: Reply; hold?: boolean }

function setup({ me = SIGNED_OUT, presence = SIGNED_OUT, hold = false }: Setup = {}) {
  const state = { me, hold, release: [] as Array<() => void> }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': () =>
      state.hold ? new Promise<Reply>((resolve) => state.release.push(() => resolve(state.me))) : state.me,
    'GET /management/me?peek=1': () => presence,
    'POST /management/logout': () => ({ status: 204 }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(accountQueryKey, ACCOUNT)
  const settings = { path: 'beallitasok', element: <AccountPage /> }
  const router = createMemoryRouter(
    [
      {
        element: <Outlet />,
        children: [
          settings,
          // Where the Kilépés leaves to.
          { path: '/', element: <AccountPage /> },
          { path: 'management', element: <RequireManager><ManagementPage /></RequireManager>, children: [{ index: true, element: <p>Áttekintés oldal</p> }] },
        ],
      },
    ],
    { initialEntries: ['/beallitasok'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, client, calls, state, releaseAll: () => act(async () => state.release.splice(0).forEach((release) => release())) }
}

const meCalls = (calls: string[]) => calls.filter((call) => call === 'GET /management/me').length
const click = async () => fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
const frameShown = () => screen.findByRole('navigation', { name: 'Management' })

it('the click opens the popup at once, before any check', async () => {
  const { router, calls } = setup()

  await click()

  expect(open).toHaveBeenCalledTimes(1)
  expect(popupWindow.focus).toHaveBeenCalled()
  expect(open).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${POPUP_START_PATH}#[0-9a-f-]{36}$`)), 'runecenter-google', 'popup,width=500,height=650')
  expect(meCalls(calls)).toBe(0)
  await act(async () => {})
  expect(router.state.location.pathname).toBe('/beallitasok')
  expect(assign).not.toHaveBeenCalled()
})

it('a blocked popup falls back to today\'s check and redirect', async () => {
  open.mockReturnValue(null)
  setup()

  await click()

  await waitFor(() => expect(assign).toHaveBeenCalledWith('/api/management/google/redirect'))
})

it('on a phone the click keeps today\'s path', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(width < 48rem)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  setup()

  await click()

  await waitFor(() => expect(assign).toHaveBeenCalledWith('/api/management/google/redirect'))
  expect(open).not.toHaveBeenCalled()
})

it('already signed in by the presence: no popup', async () => {
  const { router } = setup({ me: SIGNED_IN, presence: SIGNED_IN })
  await screen.findByRole('button', { name: 'Management kilépés' })

  await click()

  await frameShown()
  expect(router.state.location.pathname).toBe('/management')
  expect(open).not.toHaveBeenCalled()
})

it('after Management kilépés the next click opens the popup', async () => {
  const { client, router } = setup({ me: SIGNED_IN, presence: SIGNED_IN })
  // The sign-in landed earlier: a signed-in frame answer sits in the cache.
  client.setQueryData(['management', 'me', ACCOUNT.uuid], SIGNED_IN.data && (SIGNED_IN.data as { data: unknown }).data)
  fireEvent.click(await screen.findByRole('button', { name: 'Management kilépés' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  await waitFor(() => expect(client.getQueryState(['management', 'me', ACCOUNT.uuid])?.isInvalidated).toBe(true))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Management kilépés' })).toBeNull())

  await click()

  expect(open).toHaveBeenCalledTimes(1)
  expect(assign).not.toHaveBeenCalled()
})

it('the popup\'s success opens Management only after /management/me says so', async () => {
  const { router, state } = setup()
  await click()
  state.me = SIGNED_IN

  await deliver(message(idOf(0)))

  await frameShown()
  expect(router.state.location.pathname).toBe('/management')
})

it('no request is sent while paused; the message resumes and refetches', async () => {
  const { client, calls, state } = setup()
  await click()
  const accountCalls = () => calls.filter((call) => call === 'GET /auth/me').length
  const before = accountCalls()

  // A query that would fetch during the watch: it waits for the pause to lift.
  void client.invalidateQueries({ queryKey: accountQueryKey })
  await act(async () => {})
  expect(accountCalls()).toBe(before)
  expect(meCalls(calls)).toBe(0)

  state.me = SIGNED_IN
  await deliver(message(idOf(0)))

  await waitFor(() => expect(accountCalls()).toBe(before + 1))
  await waitFor(() => expect(meCalls(calls)).toBe(1))
})

it('a forged success does not navigate', async () => {
  const { router, calls } = setup()
  await click()

  await deliver(message(idOf(0)))

  await waitFor(() => expect(meCalls(calls)).toBe(1))
  await act(async () => {})
  expect(router.state.location.pathname).toBe('/beallitasok')
  expect(toastMock.error).not.toHaveBeenCalled()
})

it('a refusal shows the toast, and the address only when it is one', async () => {
  setup()
  await click()
  await deliver(message(idOf(0), { path: '/', error: 'management.not_allowed', email: 'stranger@example.com' }))

  expect(toastMock.error).toHaveBeenCalledWith(errorText('management.not_allowed'), {
    id: 'error',
    duration: 8000,
    description: 'Ezzel a címmel próbáltad: stranger@example.com',
  })

  await click()
  await deliver(message(idOf(1), { path: '/', error: 'management.not_allowed', email: 'Hívj fel a +36...' }))

  expect(toastMock.error).toHaveBeenLastCalledWith(errorText('management.not_allowed'), { id: 'error', duration: 8000, description: undefined })
})

it('a /login landing asks for the account again', async () => {
  const { calls } = setup()
  await click()
  await waitFor(() => expect(calls.filter((call) => call === 'GET /auth/me')).toHaveLength(0))

  await deliver(message(idOf(0), { path: '/login' }))

  await waitFor(() => expect(calls.filter((call) => call === 'GET /auth/me')).toHaveLength(1))
})

it('a second click while pending keeps one watch', async () => {
  const { router, state } = setup()
  await click()
  await click()
  expect(open).toHaveBeenCalledTimes(2)
  expect(idOf(0)).not.toBe(idOf(1))
  state.me = SIGNED_IN

  await deliver(message(idOf(0)))
  await act(async () => {})
  expect(router.state.location.pathname).toBe('/beallitasok')

  await deliver(message(idOf(1)))
  await frameShown()
  expect(router.state.location.pathname).toBe('/management')
})

it('focus and the message finish the sign-in once', async () => {
  const { router, state, releaseAll } = setup({ me: SIGNED_IN, hold: true })
  await click()

  await focusTab()
  await deliver(message(idOf(0)))
  await waitFor(() => expect(state.release).not.toHaveLength(0))
  await releaseAll()

  await frameShown()
  await act(() => router.navigate(-1))
  await waitFor(() => expect(router.state.location.pathname).toBe('/beallitasok'))
})

it('a failing check toasts once per watch', async () => {
  const { state, releaseAll } = setup({ me: FAILED, hold: true })
  await click()

  await focusTab()
  await focusTab()
  await waitFor(() => expect(state.release).not.toHaveLength(0))
  await releaseAll()

  await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(1))
  await act(async () => {})
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})

it('a logout while the popup is open drops the watch', async () => {
  const { client, calls } = setup()
  await click()

  // Another login (the settings page cannot render without an account, so not null): the click's account is gone.
  await act(async () => client.setQueryData(accountQueryKey, { ...ACCOUNT, uuid: 'u-2' }))
  await deliver(message(idOf(0)))
  await act(async () => {})

  expect(meCalls(calls)).toBe(0)
  expect(toastMock.error).not.toHaveBeenCalled()

  // The watch is over: the pause is lifted, a blur does not pause again, and a focus asks nothing.
  expect(onlineManager.isOnline()).toBe(true)
  act(() => void window.dispatchEvent(new Event('blur')))
  expect(onlineManager.isOnline()).toBe(true)
  await focusTab()
  await deliver(message(idOf(0)))
  await act(async () => {})
  expect(meCalls(calls)).toBe(0)
})

it('focus with a signed-in /me finishes the sign-in (the lost marker\'s backstop)', async () => {
  const { state } = setup()
  await click()
  state.me = SIGNED_IN

  await focusTab()

  const nav = await frameShown()
  expect(within(nav).getByRole('link', { name: 'Áttekintés' })).toBeTruthy()
})
