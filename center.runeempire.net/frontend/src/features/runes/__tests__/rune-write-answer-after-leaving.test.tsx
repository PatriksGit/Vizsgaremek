/**
 * Regression test (review 2026-12-18, second round, A11-2). The bug it guards against:
 * the player presses Igen and leaves with the browser's Back while the request runs (the popup locks its own
 * buttons, not the browser's). However the server then answers (a refusal, a 504, a transfer made), nothing tells the player:
 * mutate()'s own callbacks do not run once the page is gone.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { RanksPage } from '@/features/ranks/RanksPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const REFUSED: Reply = { status: 409, data: { code: 'runes.not_enough', message: 'Nincs ennyi rúnád.' } }

let answer: ((reply: Reply) => void) | undefined
let router: ReturnType<typeof createMemoryRouter>

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  answer = undefined
  const held = () => new Promise<Reply>((resolve) => (answer = resolve))
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 5000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: 2000 }] }],
      },
    }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': held,
    'POST /ranks/dragon/purchase': held,
  })
})

afterEach(() => {
  // sonner keeps its toasts outside React: one test's must not show in the next.
  act(() => void toast.dismiss())
  cleanup()
})

async function openOn(path: string) {
  router = createMemoryRouter(
    [
      { path: '/', element: <p>Főoldal</p> },
      { path: '/rangok', element: <RanksPage /> },
      { path: '/runak/atutalas', element: <TransferPage /> },
    ],
    { initialEntries: ['/', path], initialIndex: 1 },
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
}

const yes = async () => {
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Igen' }))
  await waitFor(() => expect(answer).toBeDefined())
}

async function sendRunes() {
  await openOn('/runak/atutalas')
  const box = screen.getByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await yes()
}

async function buyARank() {
  await openOn('/rangok')
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  await yes()
}

async function goBack() {
  await act(() => router.navigate(-1))
  await screen.findByText('Főoldal')
}

const LOST: Reply = { status: 504 }
const MADE: Reply = { status: 201, data: { data: {} } }

const cases: [string, () => Promise<void>, Reply, RegExp][] = [
  ['a refused transfer', sendRunes, REFUSED, /^Nincs ennyi rúnád\.$/],
  ['a refused purchase', buyARank, REFUSED, /^Nincs ennyi rúnád\.$/],
  ['a transfer with a lost answer', sendRunes, LOST, /Nem tudjuk|Nem biztos/],
  ['a purchase with a lost answer', buyARank, LOST, /Nem tudjuk|Nem biztos/],
  ['a transfer that was made', sendRunes, MADE, /^Elküldtél 300 rúnát/],
  ['a purchase that was made', buyARank, MADE, /^Megvetted: Dragon/],
]

it.each(cases)('%s is told after the player left', async (_, start, reply, text) => {
  await start()
  await goBack()
  await act(async () => answer!(reply))

  expect(await screen.findAllByText(text, {}, { timeout: 1000 })).not.toHaveLength(0)
})

it.each(cases)('%s is told while the player waits for it', async (_, start, reply, text) => {
  await start()
  await act(async () => answer!(reply))

  expect(await screen.findAllByText(text, {}, { timeout: 1000 })).not.toHaveLength(0)
})
