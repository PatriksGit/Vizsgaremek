/**
 * Review 2026-12-20 B1-4: Igen pressed while the device is offline (a phone in a lift, a train). The browser cannot send
 * anything, yet the popup said "Nem tudjuk, sikerült-e" and the form "Lehet, hogy elment: 300 rúna neki: Steve." for up to
 * an hour, as if the runes might have gone. Proven in Chromium too: tmp/b1/offline-transfer.mjs.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { TransferPage } from '@/features/runes/TransferPage'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

let online: boolean
let posts: number

beforeEach(() => {
  stubBrowserApis()
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  online = true
  posts = 0
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': (): Reply => {
      posts += 1
      // What an offline browser's request ends in; online, the control's lost answer (a proxy's 504).
      if (!online) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK)
      return { status: 504 }
    },
  })
  const router = createMemoryRouter([{ path: '/runak/atutalas', element: <TransferPage /> }], { initialEntries: ['/runak/atutalas'] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
})

async function askAndPressYes() {
  await screen.findByText(/^1000 rúna$/)
  const box = await screen.findByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  await screen.findByRole('button', { name: /^Steve a címzett/ })
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Igen' }))
}

it('repro: offline before sending, it says nothing went', async () => {
  const errorToast = watchErrorToast()
  online = false
  await askAndPressYes()

  // The press has ended once the popup says the outcome is unknown, or once it has closed.
  const ended = () => screen.queryByText(/^Nem kaptunk biztos választ/) !== null || screen.queryByRole('alertdialog') === null
  await waitFor(() => expect(ended()).toBe(true))
  expect(screen.queryByText('Nem tudjuk, sikerült-e')).toBeNull()
  expect(await errorToast()).toBe('Nincs internetkapcsolat, így semmi nem ment el. Próbáld újra, ha visszajött.')
  expect(screen.queryByText(/Lehet, hogy elment/)).toBeNull()
  expect(posts).toBe(0)
})

it('control: a lost answer while online still says the runes may have gone', async () => {
  await askAndPressYes()

  expect(await screen.findByText(/^Nem kaptunk biztos választ/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  expect(await screen.findByText(/^Lehet, hogy elment/)).toBeTruthy()
  expect(posts).toBe(1)
})
