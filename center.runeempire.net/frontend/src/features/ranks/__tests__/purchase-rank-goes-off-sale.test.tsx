/**
 * Regression test (review 2026-12-18, A1-2). The bug it guards against:
 * the rank goes off sale while its purchase runs. The refetch after the answer closes the popup by itself, so the player
 * never reads that the runes may be gone (or why the purchase was refused).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

it('the popup still says that the purchase may have gone through', async () => {
  purchase = () => {
    runes -= price
    onSale = false
    return LOST
  }
  await openPopup()
  press('Igen')
  await settled()

  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})

it('the popup still says why the purchase was refused', async () => {
  purchase = () => {
    onSale = false
    return { status: 409, data: { code: 'ranks.not_for_sale', message: 'Most nem vásárolható meg.' } }
  }
  await openPopup()
  press('Igen')
  await settled()

  expect(screen.queryByText('Most nem vásárolható meg.')).not.toBeNull()
})

it('a rank still on sale keeps its popup and the message', async () => {
  purchase = () => {
    runes -= price
    return LOST
  }
  await openPopup()
  press('Igen')
  await settled()

  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})
