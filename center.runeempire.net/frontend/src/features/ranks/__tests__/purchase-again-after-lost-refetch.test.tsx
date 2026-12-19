/**
 * Regression test (review 2026-12-18, A1-1). The bug it guards against:
 * the first purchase lands at once, only its answer is lost, and the refetches of the balance and the ranks
 * fail too (the proxy is down for a moment). Nothing on the page says that it went through; buying it again is a second charge.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import type { MyRank } from '@/features/ranks/api'
import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const UNKNOWN = /^Nem biztos, hogy a vásárlás sikerült/
const LOST: Reply = { status: 504 }

let runes: number
let price: number
let onSale: boolean
let mine: MyRank[]
let down: boolean
let purchase: (body: { price: number; purchase_id: string }) => Reply

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 5000
  price = 2000
  onSale = true
  mine = []
  down = false
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: onSale
          ? [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: price }] }]
          : [],
      },
    }),
    'GET /me/stats': () => (down ? LOST : { status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => (down ? LOST : { status: 200, data: { data: mine } }),
    'POST /ranks/dragon/purchase': (config) => purchase(JSON.parse(config.data as string)),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}>
      <MemoryRouter>
        <RanksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

async function openPopup() {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  return screen.findByRole('alertdialog')
}
const press = (name: string) => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }))
/** The refetches the answer started are in. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

/** The backend's BuyRank: a known id answers the purchase already made, a new one takes the runes. */
function landAndLoseTheFirstAnswer() {
  const made = new Set<string>()
  purchase = ({ purchase_id }) => {
    const first = made.size === 0
    if (!made.has(purchase_id)) {
      made.add(purchase_id)
      runes -= price
      mine = [{ group: 'dragon', expires_at: null, permanent: false, pending: true, pending_permanent: false }]
    }
    down = first
    return first ? LOST : { status: 201, data: { data: {} } }
  }
}

async function buyOnceWithALostAnswer() {
  landAndLoseTheFirstAnswer()
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
  await openPopup()
  press('Igen')
  expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  await settled()
}

it('Mégse and the same purchase again takes the price once', async () => {
  await buyOnceWithALostAnswer()
  press('Mégse')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  // Nothing tells the player that the first one went through.
  expect(screen.queryByText('Megvetted, hamarosan megkapod')).toBeNull()
  await openPopup()
  press('Igen')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  expect(runes).toBe(3000)
})

it('Igen again in the same popup takes the price once', async () => {
  await buyOnceWithALostAnswer()
  press('Igen')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  expect(runes).toBe(3000)
})
