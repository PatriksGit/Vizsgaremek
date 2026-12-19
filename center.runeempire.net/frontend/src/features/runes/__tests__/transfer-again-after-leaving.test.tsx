/**
 * Regression test (review 2026-12-18, second round, A11-1, the transfer's path). The bug it guards against:
 * the answer of a transfer is lost while the server still works on it. The form itself sends
 * the player to the Napló ("Megnyitom a Naplót"), which does not show it yet. Back on Átutalás the same transfer asked
 * for again carries a new id, and the runes go twice. The same when the player leaves with Back while the request runs,
 * and when they refresh the page (F5).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

let runes: number
let ids: string[]
/** The first request is never answered, instead of a 504. */
let silent: boolean
/** Lets the first request, whose answer was lost, finish on the server. */
let land: () => void
let router: ReturnType<typeof createMemoryRouter>

beforeEach(() => {
  stubBrowserApis()
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 1000
  ids = []
  silent = false
  // The backend's SendRunes: a known id answers the transfer already made, a new one moves the runes.
  const made = new Set<string>()
  const move = (id: string) => {
    if (made.has(id)) return
    made.add(id)
    runes -= 300
  }
  land = () => move(ids[0])
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': (config): Reply | Promise<Reply> => {
      ids.push((JSON.parse(config.data as string) as { transfer_id: string }).transfer_id)
      if (ids.length === 1) return silent ? new Promise<Reply>(() => {}) : { status: 504 }
      move(ids.at(-1)!)
      return { status: 201, data: { data: {} } }
    },
  })
  openPage()
})

/** The page in a tab that has just loaded: nothing is in memory. */
function openPage() {
  router = createMemoryRouter(
    [
      { path: '/runak/atutalas', element: <TransferPage /> },
      { path: '/runak/naplo', element: <p>A napló oldala</p> },
    ],
    { initialEntries: ['/runak/atutalas'] },
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

/** F5: the app starts over in the same tab. */
function refresh() {
  cleanup()
  openPage()
}

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
})

/** The player's clock later on; only Date, so the page's own timers still run. */
function later(minutes: number) {
  const then = Date.now() + minutes * 60_000
  vi.spyOn(Date, 'now').mockImplementation(() => then)
}

const yes = () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Igen' }))

async function fillIn() {
  const box = await screen.findByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  await screen.findByRole('button', { name: /^Steve a címzett/ })
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
}

async function ask() {
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await screen.findByRole('alertdialog')
}

async function sendWithALostAnswer() {
  await screen.findByText(/^1000 rúna$/)
  await fillIn()
  await ask()
  yes()
  await screen.findByText(/^Nem kaptunk biztos választ/)
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await screen.findByText(/^Lehet, hogy elment/)
}

async function sendAgain() {
  land()
  await ask()
  yes()
  await screen.findByText(/^Elküldtél/)
  expect(ids).toHaveLength(2)
}

it('asked for again after the look at the Napló the form asks for, the runes go once', async () => {
  await sendWithALostAnswer()
  fireEvent.click(screen.getByRole('link', { name: 'Megnyitom a Naplót' }))
  await screen.findByText('A napló oldala')
  await act(() => router.navigate(-1))
  await fillIn()
  await sendAgain()

  expect(runes).toBe(700)
})

it('left while the request runs and asked for again, the runes go once', async () => {
  silent = true
  await screen.findByText(/^1000 rúna$/)
  await fillIn()
  await ask()
  yes()
  await waitFor(() => expect(ids).toHaveLength(1))
  await act(() => router.navigate('/runak/naplo'))
  await screen.findByText('A napló oldala')
  await act(() => router.navigate(-1))
  await fillIn()
  await sendAgain()

  expect(runes).toBe(700)
})

it('refreshed after a lost answer, the form still says so, and asked for again the runes go once', async () => {
  await sendWithALostAnswer()
  refresh()
  await screen.findByText(/^Lehet, hogy elment: 300 rúna neki: Steve/)
  await fillIn()
  await sendAgain()
  expect(runes).toBe(700)

  // It has its answer now, so a later refresh has nothing to say.
  refresh()
  await screen.findByText(/^700 rúna$/)
  expect(screen.queryByText(/^Lehet, hogy elment/)).toBeNull()
})

it('refreshed while the request runs and asked for again, the runes go once', async () => {
  silent = true
  await screen.findByText(/^1000 rúna$/)
  await fillIn()
  await ask()
  yes()
  await waitFor(() => expect(ids).toHaveLength(1))
  refresh()
  await fillIn()
  await sendAgain()

  expect(runes).toBe(700)
})

it('half an hour later it is still the same transfer', async () => {
  await sendWithALostAnswer()
  later(30)
  refresh()
  await screen.findByText(/^Lehet, hogy elment/)
  await fillIn()
  await sendAgain()

  expect(runes).toBe(700)
})

it.each(['after a refresh', 'in a tab that was never refreshed'])('hours later it is a new transfer: %s', async (where) => {
  await sendWithALostAnswer()
  land()
  later(120)
  if (where === 'after a refresh') {
    refresh()
    await screen.findByText(/^700 rúna$/)
    await fillIn()
  } else {
    fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '30' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  }
  expect(screen.queryByText(/^Lehet, hogy elment/)).toBeNull()
  await ask()
  expect(screen.getByText('Biztosan elküldöd?')).toBeTruthy()
  yes()

  expect((await screen.findByText(/^Elküldtél/)).textContent).toBe('Elküldtél 300\u00a0rúnát neki: Steve.')
  expect(runes).toBe(400)
})

it('asked for again on the same page, the runes go once, and the form says once', async () => {
  await sendWithALostAnswer()
  await sendAgain()

  expect(runes).toBe(700)
  expect(screen.getByText(/^Elküldtél/).textContent).toBe('Elküldtél 300\u00a0rúnát neki: Steve. Összesen egyszer küldtük el.')
})
