/**
 * Regression test. The bug it guards against: the player presses Igen, leaves the shop with Back while the request runs,
 * comes back and asks for the same rank again. The popup says that the first one's end is not known; once that answer
 * came it turned into a plain question under the player's hand, and its Igen said "Megvetted" for a second time,
 * although the server had only answered the first purchase again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const MADE: Reply = { status: 201, data: { data: {} } }

let ids: string[]
let answerTheFirst: (reply: Reply) => void
let router: ReturnType<typeof createMemoryRouter>

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  ids = []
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
    'POST /ranks/dragon/purchase': (config) => {
      ids.push((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id)
      return ids.length === 1 ? new Promise<Reply>((resolve) => (answerTheFirst = resolve)) : MADE
    },
  })
  router = createMemoryRouter([{ path: '/', element: <p>Főoldal</p> }, { path: '/rangok', element: <RanksPage /> }], { initialEntries: ['/rangok'] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
})

afterEach(() => {
  act(() => void toast.dismiss())
  cleanup()
})

const popup = () => screen.findByRole('alertdialog')
const ask = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  await popup()
}
const yes = async () => fireEvent.click(within(await popup()).getByRole('button', { name: 'Igen' }))

async function buyLeaveAndAskAgain() {
  await ask()
  await yes()
  await waitFor(() => expect(ids).toHaveLength(1))
  await act(() => router.navigate('/'))
  await act(() => router.navigate('/rangok'))
  await ask()
  expect(within(await popup()).getByText('Nem tudjuk, sikerült-e')).toBeTruthy()
}

async function sayYesAgain() {
  await yes()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(ids).toEqual([ids[0], ids[0]])
  expect(screen.getAllByText('Megvetted: Dragon, 30 nap. Hamarosan megkapod a szerveren. Összesen egyszer vontuk le az árát.')).toHaveLength(1)
}

it('the first answer comes while the popup is open again: Igen still says that it was charged once', async () => {
  await buyLeaveAndAskAgain()
  await act(async () => answerTheFirst(MADE))
  await screen.findByText('Megvetted: Dragon, 30 nap. Hamarosan megkapod a szerveren.')
  await sayYesAgain()
})

it('the first answer never comes: Igen says that it was charged once', async () => {
  await buyLeaveAndAskAgain()
  await sayYesAgain()
})
