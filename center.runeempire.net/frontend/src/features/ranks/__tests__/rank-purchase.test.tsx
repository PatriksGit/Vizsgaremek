/**
 * Buying a rank (POST /api/ranks/{group}/purchase): one purchase id per opened popup, so a retry after a lost answer is
 * never a second purchase; the popup tells a refusal from an outcome nobody knows; a success does not claim the rank
 * has arrived (the game gives it a little later).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import type { MyRank } from '@/features/ranks/api'
import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const UNKNOWN = /^Nem biztos, hogy a vásárlás sikerült/

let runes: number
let price: number
let mine: MyRank[]
let sent: { days: number; price: number; purchase_id: string }[]
let calls: string[]
/** The purchase's answers, in order; the last one repeats. */
let replies: (() => Reply | Promise<Reply>)[]

const bought = () => ({ status: 201, data: { data: { group: 'dragon', name: 'Dragon', days: 30 } } })
const refused = (code: string, message: string, status = 409) => () => ({ status, data: { code, message } })

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 2000
  price = 2000
  mine = []
  sent = []
  replies = [bought]
  calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [
          {
            group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null,
            prices: [{ days: 30, runes: price }],
          },
        ],
      },
    }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /me/ranks': () => ({ status: 200, data: { data: mine } }),
    'POST /ranks/dragon/purchase': (config) => {
      sent.push(JSON.parse(config.data as string))
      return (replies.length > 1 ? replies.shift()! : replies[0])()
    },
  })
})

afterEach(cleanup)

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RanksPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function openPopup() {
  await screen.findByText(/^2000 rúna$/, { selector: 'section span' })
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
  return screen.findByRole('alertdialog')
}

const yes = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Igen' })
const times = (call: string) => calls.filter((made) => made === call).length

it('buys what the popup showed, closes, and shows the new balance and the rank on its way', async () => {
  renderPage()
  await openPopup()
  replies = [
    () => {
      runes = 0
      mine = [{ group: 'dragon', expires_at: null, permanent: false, pending: true, pending_permanent: false }]
      return bought()
    },
  ]
  fireEvent.click(yes())

  expect(await screen.findByText('Megvetted: Dragon, 30 nap. Hamarosan megkapod a szerveren.')).toBeTruthy()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(sent).toEqual([{ days: 30, price: 2000, purchase_id: expect.stringMatching(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/) }])
  expect(await screen.findByText('Megvetted, hamarosan megkapod')).toBeTruthy()
  expect(await screen.findByText('0 rúna', { selector: 'section span' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Meghosszabbítom: Dragon, 30 nap' })).toBeTruthy()
})

it('a double click sends one request, and the popup cannot be closed while it runs', async () => {
  let answer!: (reply: Reply) => void
  replies = [() => new Promise<Reply>((resolve) => (answer = resolve))]
  renderPage()
  const popup = await openPopup()
  const button = yes()
  act(() => {
    button.click()
    button.click()
  })

  await waitFor(() => expect(sent).toHaveLength(1))
  expect(within(popup).getByRole('button', { name: 'Vásárlás…' }).getAttribute('aria-disabled')).toBe('true')
  expect(within(popup).getByRole('button', { name: 'Mégse' })).toHaveProperty('disabled', true)
  fireEvent.keyDown(popup, { key: 'Escape' })
  expect(screen.queryByRole('alertdialog')).toBeTruthy()

  await act(async () => answer(bought()))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(sent).toHaveLength(1)
})

/** The runes were taken but the answer was lost: the fresh balance (0) must not turn the popup into "Nincs elég rúnád". */
it('after a lost answer it says so, and Igen again sends the same purchase', async () => {
  replies = [
    () => {
      runes = 0
      mine = [{ group: 'dragon', expires_at: null, permanent: false, pending: true, pending_permanent: false }]
      return { status: 502 }
    },
    refused('too_many_requests', 'Túl sok próbálkozás.', 429),
    refused('ranks.purchase_busy', 'Most foglalt.'),
    bought,
  ]
  renderPage()
  await openPopup()
  fireEvent.click(yes())

  expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  // The fresh answers are in (the rank on its way shows on its card); the bar waits with the new balance for the popup to go.
  await screen.findByText('Megvetted, hamarosan megkapod')
  await waitFor(() => expect(times('GET /me/stats')).toBe(2))
  expect(screen.getByText(/^2000 rúna$/, { selector: 'section span' })).toBeTruthy()
  expect(screen.getByRole('alertdialog', { name: 'Biztosan szeretnéd megvásárolni a rangot?' })).toBeTruthy()

  // What is left cannot be told any more, not while it asks again either.
  expect(screen.queryByText(/^Utána/)).toBeNull()

  // A 429 says nothing about the first try, and a busy balance may be that try, still being written: still unknown.
  for (const tries of [2, 3]) {
    fireEvent.click(yes())
    expect(screen.queryByText(/^Utána/)).toBeNull()
    await waitFor(() => expect(sent).toHaveLength(tries))
    expect((await screen.findByRole('alert')).textContent).toMatch(UNKNOWN)
  }

  fireEvent.click(yes())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(await screen.findByText('0 rúna', { selector: 'section span' })).toBeTruthy()
  expect(new Set(sent.map((body) => body.purchase_id)).size).toBe(1)
})

it('a newly opened popup is a new purchase', async () => {
  replies = [refused('ranks.purchase_busy', 'Most foglalt.')]
  renderPage()
  await openPopup()
  fireEvent.click(yes())
  expect((await screen.findByRole('alert')).textContent).toBe('Most foglalt.')
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  await openPopup()
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(yes())
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[0].purchase_id).not.toBe(sent[1].purchase_id)
})

it('a changed price is told and loaded, and Igen then agrees to the new one', async () => {
  runes = 2000
  renderPage()
  await openPopup()
  price = 1500
  replies = [refused('ranks.price_changed', 'A rang ára közben megváltozott.'), bought]
  fireEvent.click(yes())

  expect((await screen.findByRole('alert')).textContent).toBe('A rang ára közben megváltozott.')
  await within(screen.getByRole('alertdialog')).findByText(/^1500/)
  fireEvent.click(yes())
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent.map((body) => body.price)).toEqual([2000, 1500])
})

it('runes spent in game meanwhile turn it into "Nincs elég rúnád"', async () => {
  renderPage()
  await openPopup()
  runes = 500
  replies = [refused('ranks.not_enough_runes', 'Nincs elég rúnád ehhez a ranghoz.')]
  fireEvent.click(yes())

  expect(await screen.findByRole('alertdialog', { name: 'Nincs elég rúnád a rang megvásárlásához.' })).toBeTruthy()
})

it('a used-up purchase id shows its own message', async () => {
  replies = [() => ({ status: 422, data: { message: 'x', errors: { purchase_id: ['Kezdd újra.'] } } })]
  renderPage()
  await openPopup()
  fireEvent.click(yes())

  expect((await screen.findByRole('alert')).textContent).toBe('Kezdd újra.')
})

it('a permanent rank has no buy button, and every held rank shows, not only the heaviest', async () => {
  mine = [{ group: 'dragon', expires_at: null, permanent: true, pending: false, pending_permanent: false }]
  renderPage()

  expect(await screen.findByText('Örökre a tiéd')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Dragon, 30 nap$/ })).toBeNull()
  expect(times('GET /me/ranks')).toBe(1)
})
