/**
 * Regression test (review 2026-12-18, A1-1). The bug it guards against:
 * the answer of a purchase is lost, the player presses Mégse and buys the same rank again from its card. The server knows
 * a purchase by its id only, so a second id is a second charge.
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
let purchase: (body: { price: number; purchase_id: string }) => Reply

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 5000
  price = 2000
  onSale = true
  mine = []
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
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: mine } }),
    'POST /ranks/dragon/purchase': (config) => purchase(JSON.parse(config.data as string)),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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
const made = new Set<string>()
function buy(id: string) {
  if (made.has(id)) return
  made.add(id)
  runes -= price
}

/** The first request times out at the proxy while the server still works on it: it lands after the page asked for news. */
function loseTheFirstAnswer() {
  made.clear()
  let late: string | null = null
  purchase = ({ purchase_id }) => {
    if (late === null && made.size === 0) {
      late = purchase_id
      return LOST
    }
    buy(purchase_id)
    return { status: 201, data: { data: {} } }
  }
  return () => buy(late!)
}

it('Mégse and the same purchase again takes the price once', async () => {
  const land = loseTheFirstAnswer()
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
  await openPopup()
  press('Igen')
  expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  await settled()
  land()

  press('Mégse')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await openPopup()
  press('Igen')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  expect(runes).toBe(3000)
})

it('Igen again in the same popup takes the price once', async () => {
  const land = loseTheFirstAnswer()
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
  await openPopup()
  press('Igen')
  expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  await settled()
  land()

  press('Igen')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  expect(runes).toBe(3000)
})
