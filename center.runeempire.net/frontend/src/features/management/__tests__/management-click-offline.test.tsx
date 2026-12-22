/**
 * Regression test. The bug it guards against:
 * offline, the Management click neither opens anything nor says why.
 */
import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { AxiosError } from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, signedIn } from '@/test/manager'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

import { renderWebsite } from './signInPages'

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
  const server = {
    account: MANAGER,
    me: signedIn as () => Reply | Promise<Reply>,
    logout: (() => ({ status: 204 })) as () => Reply | Promise<Reply>,
  }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: server.account } }),
    'GET /management/me': () => server.me(),
    'GET /management/me?peek=1': signedIn,
    'POST /management/logout': () => server.logout(),
  })
  renderWebsite(path)
  return { server, calls }
}

async function openWithoutNetwork(offline: boolean) {
  const { server } = renderAt('/')
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  await screen.findByRole('menuitem', { name: 'Management kilépés' })
  // What axios makes of a dropped connection.
  server.me = () => Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK))
  if (offline) {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => onlineManager.setOnline(false))
  }
  fireEvent.click(screen.getByRole('menuitem', { name: 'Management' }))
  await settle(200)
}

it('offline, the Management click says why nothing opens', async () => {
  await openWithoutNetwork(true)
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})

it('the same failure with the browser online is said', async () => {
  await openWithoutNetwork(false)
  expect(toastMock.error).toHaveBeenCalledTimes(1)
})
