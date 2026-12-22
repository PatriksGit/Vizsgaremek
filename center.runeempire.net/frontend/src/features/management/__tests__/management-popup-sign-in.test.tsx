/**
 * The Management menu's Google sign-in popup (spec 2026-12-03): the click opens the popup at once, the
 * popup's message (or the tab's focus) only makes the tab ask /management/me again, and only that answer
 * opens Management. window.open returns a fake window or null; BroadcastChannel is a fake that delivers
 * the popup's message with the id the click put in the popup's address.
 */
import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { accountQueryKey } from '@/features/auth/queries'
import { POPUP_START_PATH, stopSignInWatch, type PopupResult } from '@/features/management/signIn/popupSignIn'
import { errorText } from '@/features/management/signIn/signInErrors'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, SIGNED_OUT, signedIn } from '@/test/manager'
import { matchOnly, PHONE } from '@/test/media'
import { toastMock } from '@/test/toastMock'

import { FakeChannel } from './fakeChannel'
import { frameShown, renderSettings } from './signInPages'

const FAILED: Reply = { status: 500, data: { message: 'Szerverhiba' } }

const deliver = (data: unknown) => act(async () => FakeChannel.deliver(data))
const message = (id: string, extra: Partial<PopupResult> = {}): PopupResult => ({ id, path: '/management', error: null, email: null, ...extra })
const focusTab = () => act(async () => void window.dispatchEvent(new Event('focus')))

const assign = vi.fn()
const open = vi.fn()
const popupWindow = { focus: vi.fn() }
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
  vi.unstubAllGlobals()
})

/** The watch id the click put after the hash of the popup's address. */
const idOf = (call: number) => String(open.mock.calls[call][0]).split('#')[1]

type Setup = { me?: Reply; presence?: Reply; hold?: boolean }

function setup({ me = SIGNED_OUT, presence = SIGNED_OUT, hold = false }: Setup = {}) {
  const state = { me, hold, release: [] as Array<() => void> }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () =>
      state.hold ? new Promise<Reply>((resolve) => state.release.push(() => resolve(state.me))) : state.me,
    'GET /management/me?peek=1': () => presence,
    'POST /management/logout': () => ({ status: 204 }),
  })
  const { client, router } = renderSettings()
  return { router, client, calls, state, releaseAll: () => act(async () => state.release.splice(0).forEach((release) => release())) }
}

const meCalls = (calls: string[]) => calls.filter((call) => call === 'GET /management/me').length
const click = async () => fireEvent.click(await screen.findByRole('link', { name: 'Megnyitás' }))
const frameNav = () => screen.findByRole('navigation', { name: 'Management' })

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
  const restore = matchOnly(PHONE)
  try {
    setup()

    await click()

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/api/management/google/redirect'))
    expect(open).not.toHaveBeenCalled()
  } finally {
    restore()
  }
})

it('a click for a new tab (Ctrl, Cmd, Shift, Alt) is left to the browser', async () => {
  const { calls } = setup()
  const link = await screen.findByRole('link', { name: 'Megnyitás' })
  // Past the page's own handlers: whether they kept the browser from following the link (jsdom cannot follow it).
  const kept: boolean[] = []
  const follow = (event: Event) => {
    kept.push(event.defaultPrevented)
    event.preventDefault()
  }
  window.addEventListener('click', follow)

  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) fireEvent.click(link, { [key]: true })
  await act(async () => {})
  window.removeEventListener('click', follow)

  expect(kept).toEqual([false, false, false, false])
  expect(open).not.toHaveBeenCalled()
  expect(meCalls(calls)).toBe(0)
})

it('already signed in by the presence: no popup', async () => {
  const { router } = setup({ me: signedIn(), presence: signedIn() })
  await screen.findByRole('button', { name: 'Management kilépés' })

  await click()

  await frameShown()
  expect(router.state.location.pathname).toBe('/management')
  expect(open).not.toHaveBeenCalled()
})

it('after Management kilépés the next click opens the popup', async () => {
  const { client, router } = setup({ me: signedIn(), presence: signedIn() })
  // The sign-in landed earlier: a signed-in frame answer sits in the cache.
  client.setQueryData(['management', 'me', MANAGER.uuid], signedIn().data && (signedIn().data as { data: unknown }).data)
  fireEvent.click(await screen.findByRole('button', { name: 'Management kilépés' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  await waitFor(() => expect(client.getQueryState(['management', 'me', MANAGER.uuid])?.isInvalidated).toBe(true))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Management kilépés' })).toBeNull())

  await click()

  expect(open).toHaveBeenCalledTimes(1)
  expect(assign).not.toHaveBeenCalled()
})

it('the popup\'s success opens Management only after /management/me says so', async () => {
  const { router, state } = setup()
  await click()
  state.me = signedIn()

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

  state.me = signedIn()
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
  state.me = signedIn()

  await deliver(message(idOf(0)))
  await act(async () => {})
  expect(router.state.location.pathname).toBe('/beallitasok')

  await deliver(message(idOf(1)))
  await frameShown()
  expect(router.state.location.pathname).toBe('/management')
})

it('focus and the message finish the sign-in once', async () => {
  const { router, state, releaseAll } = setup({ me: signedIn(), hold: true })
  await click()

  await focusTab()
  await deliver(message(idOf(0)))
  await waitFor(() => expect(state.release).not.toHaveLength(0))
  await releaseAll()

  await frameShown()
  await act(() => router.navigate(-1))
  await waitFor(() => expect(router.state.location.pathname).toBe('/beallitasok'))
})

it('coming back to the tab (focus and visibilitychange together) finishes the sign-in once', async () => {
  const { router, state } = setup()
  await click()
  state.me = signedIn()

  await act(async () => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })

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
  await act(async () => client.setQueryData(accountQueryKey, { ...MANAGER, uuid: 'u-2' }))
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
  state.me = signedIn()

  await focusTab()

  const nav = await frameNav()
  expect(within(nav).getByRole('link', { name: 'Áttekintés' })).toBeTruthy()
})
