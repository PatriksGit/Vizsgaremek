/**
 * What the popup does after a purchase whose answer was lost, while the server goes on:
 * - the same rank asked for again takes the price once: the server knows a purchase by its id only, so a second id is a
 *   second charge. The first one lands late, or at once while the refetches of the balance and the ranks fail too;
 * - a price that went up meanwhile is not held against the new balance ("Nincs elég rúnád" about a rank just bought);
 * - a rank that went off sale meanwhile does not close the popup before the player has read how the purchase ended.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import type { MyRank } from '@/features/ranks/api'
import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { account } from '@/test/shopper'

const UNKNOWN = /^Nem biztos, hogy a vásárlás sikerült/
const LOST: Reply = { status: 504 }

let runes: number
let price: number
let onSale: boolean
let mine: MyRank[]
/** The proxy is down for a moment: the refetches fail too. */
let down: boolean
/** The ids of the purchases the server has made. */
let made: Set<string>
let purchase: (body: { purchase_id: string }) => Reply

beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=x'
  runes = 5000
  price = 2000
  onSale = true
  mine = []
  down = false
  made = new Set()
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

async function openPopup() {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  return screen.findByRole('alertdialog')
}
const press = (name: string) => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }))

/** The backend's BuyRank: a known id answers the purchase already made, a new one takes the runes. */
function buy(id: string) {
  if (made.has(id)) return
  made.add(id)
  runes -= price
  mine = [{ group: 'dragon', expires_at: null, permanent: false, pending: true, pending_permanent: false }]
}

async function buyWithTheAnswer(answer: typeof purchase) {
  purchase = answer
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })
  await openPopup()
  press('Igen')
  await screen.findByRole('alert')
  await settle(100)
}

describe.each(['late', 'at once, and the refetches fail too'])('a purchase whose answer is lost and that lands %s', (when) => {
  beforeEach(async () => {
    let first = ''
    await buyWithTheAnswer(({ purchase_id }) => {
      first = purchase_id
      if (when !== 'late') {
        buy(first)
        down = true
      }
      return LOST
    })
    if (when === 'late') buy(first)
    expect(screen.getByRole('alert').textContent).toMatch(UNKNOWN)
    purchase = ({ purchase_id }) => {
      buy(purchase_id)
      down = false
      return { status: 201, data: { data: {} } }
    }
  })

  it('takes the price once when it is asked for again after Mégse', async () => {
    press('Mégse')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    // Nothing tells the player that the first one went through.
    expect(screen.queryByText('Megvetted, hamarosan megkapod')).toBeNull()
    await openPopup()
    press('Igen')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    expect(runes).toBe(3000)
  })

  it('takes the price once when Igen is pressed again in the same popup', async () => {
    press('Igen')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    expect(runes).toBe(3000)
  })
})

it('a price that went up meanwhile does not say that the runes are too few', async () => {
  await buyWithTheAnswer(({ purchase_id }) => {
    buy(purchase_id)
    price = 6000
    return LOST
  })

  expect(screen.queryByText(/^Nincs elég rúnád/)).toBeNull()
  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})

it('a rank that went off sale meanwhile keeps the popup, which says that the outcome is not known', async () => {
  await buyWithTheAnswer(({ purchase_id }) => {
    buy(purchase_id)
    onSale = false
    return LOST
  })

  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})

it('a rank that went off sale meanwhile keeps the popup, which says why the purchase was refused', async () => {
  await buyWithTheAnswer(() => {
    onSale = false
    return { status: 409, data: { code: 'ranks.not_for_sale', message: 'Most nem vásárolható meg.' } }
  })

  expect(screen.queryByText('Most nem vásárolható meg.')).not.toBeNull()
})
