/**
 * Regression test (review 2026-12-18, second round, A11-1). The bug it guards against:
 * the answer of a purchase is lost (504 at the proxy) while the server still works on it. The player looks at
 * another page, comes back and asks for the same rank and days again. The page that held the purchase's id is gone, so
 * the second request carries a new id, and the price is taken twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { toast, Toaster } from 'sonner'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const UNKNOWN = /^Nem biztos, hogy a vásárlás sikerült/
const PRICE = 2000

let runes: number
let ids: string[]
/** Lets the first request, whose answer was lost, finish on the server. */
let land: () => void
let router: ReturnType<typeof createMemoryRouter>

beforeEach(() => {
  stubBrowserApis()
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 5000
  ids = []
  // The backend's BuyRank: a known id answers the purchase already made, a new one takes the runes.
  const made = new Set<string>()
  const buy = (id: string) => {
    if (made.has(id)) return
    made.add(id)
    runes -= PRICE
  }
  land = () => buy(ids[0])
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: PRICE }] }],
      },
    }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({
      status: 200,
      data: { data: [{ group: 'dragon', expires_at: new Date(Date.now() + 10 * 86_400_000).toISOString(), permanent: false, pending: false, pending_permanent: false }] },
    }),
    'POST /ranks/dragon/purchase': (config): Reply => {
      ids.push((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id)
      if (ids.length === 1) return { status: 504 }
      buy(ids.at(-1)!)
      return { status: 201, data: { data: {} } }
    },
  })
  openShop()
})

/** The shop in a tab that has just loaded: nothing is in memory. */
function openShop() {
  router = createMemoryRouter(
    [
      { path: '/rangok', element: <RanksPage /> },
      { path: '/runak/naplo', element: <p>Napló</p> },
    ],
    { initialEntries: ['/rangok'] },
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  // sonner keeps its toasts outside React: one test's must not show in the next.
  act(() => void toast.dismiss())
  cleanup()
})

async function openPopup() {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  return screen.findByRole('alertdialog')
}
const press = (name: string) => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }))
/** The refetches the answer started are in. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

async function buyWithALostAnswer() {
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
  await openPopup()
  press('Igen')
  expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  await settled()
  press('Mégse')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

async function buyAgain() {
  land()
  await openPopup()
  press('Igen')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(ids).toHaveLength(2)
}

it('asked for again after a look at another page, the price is taken once', async () => {
  await buyWithALostAnswer()
  await act(() => router.navigate('/runak/naplo'))
  await screen.findByText('Napló')
  await act(() => router.navigate('/rangok'))
  await buyAgain()

  expect(runes).toBe(5000 - PRICE)
})

it('refreshed (F5) and asked for again, the price is taken once', async () => {
  await buyWithALostAnswer()
  cleanup()
  openShop()
  await buyAgain()

  expect(runes).toBe(5000 - PRICE)
})

it('asked for again on the same page, the price is taken once, and the shop says once', async () => {
  await buyWithALostAnswer()
  await buyAgain()

  expect(runes).toBe(5000 - PRICE)
  expect(await screen.findByText('Megvetted: Dragon, 30 nap. Hamarosan megkapod a szerveren. Összesen egyszer vontuk le az árát.')).toBeTruthy()
})
