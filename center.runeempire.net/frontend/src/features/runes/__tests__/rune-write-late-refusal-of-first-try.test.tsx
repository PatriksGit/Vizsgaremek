/**
 * Regression test. The bug it guards against: the player presses Igen, leaves with Back while the request runs, comes
 * back and sends the same purchase or transfer again. The second try is made, but its answer is lost; the first one is
 * refused late (another transaction held the balance). That refusal took the write out of the unanswered ones, so asked
 * for once more it went with a new id, and the runes were taken twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const BUSY: Reply = { status: 409, data: { code: 'runes.transfer_busy', message: 'Most foglalt.' } }
const LOST: Reply = { status: 504 }

let runes: number
let requests: number
/** Answers of the first two requests, given by the test. */
let answers: ((reply: Reply) => void)[]
let router: ReturnType<typeof createMemoryRouter>

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 1000
  requests = 0
  answers = []
  // The backend: the first request is refused; after it a known id answers the write already made, a new one takes 100 runes.
  const made = new Set<string>()
  const take = (id: string): Reply | Promise<Reply> => {
    requests += 1
    if (requests > 1 && !made.has(id)) {
      made.add(id)
      runes -= 100
    }
    return requests > 2 ? { status: 201, data: { data: {} } } : new Promise((resolve) => answers.push(resolve))
  }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: 100 }] }],
      },
    }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /ranks/dragon/purchase': (config) => take((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id),
    'POST /me/rune-transfers': (config) => take((JSON.parse(config.data as string) as { transfer_id: string }).transfer_id),
  })
})

const press = async (name: string) => fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }))

async function askForTheRank() {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
}

async function askForTheTransfer() {
  if (!screen.queryByRole('button', { name: /^Steve a címzett/ })) {
    const box = await screen.findByRole('combobox', { name: 'Kinek küldesz?' })
    fireEvent.focus(box)
    fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
    fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '100' } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
}

type Refused = 'before the lost answer' | 'after the lost answer' | 'never'

/** Sends, leaves, comes back, sends again; the second one's answer is lost, and it is asked for a third time. */
async function sendThreeTimes(page: React.ReactNode, ask: () => Promise<void>, refused: Refused) {
  router = createMemoryRouter([{ path: '/', element: <p>Főoldal</p> }, { path: '/oldal', element: page }], { initialEntries: ['/oldal'] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await screen.findByText(/^1000 rúna$/, { selector: 'section span' })
  await ask()
  await press('Igen')
  await waitFor(() => expect(answers).toHaveLength(1))
  await act(() => router.navigate('/'))
  await act(() => router.navigate('/oldal'))
  await ask()
  await press('Igen')
  await waitFor(() => expect(answers).toHaveLength(2))

  if (refused === 'before the lost answer') await act(async () => answers[0](BUSY))
  await act(async () => answers[1](LOST))
  if (refused === 'after the lost answer') await act(async () => answers[0](BUSY))
  await screen.findByText(/kétszer (nem vonjuk|biztosan nem küldjük)/)
  await press('Mégse')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await ask()
  await press('Igen')
  await waitFor(() => expect(requests).toBe(3))
}

const pages: [string, React.ReactNode, () => Promise<void>][] = [
  ['a purchase', <RanksPage />, askForTheRank],
  ['a transfer', <TransferPage />, askForTheTransfer],
]

describe.each(pages)('%s sent again takes the runes once', (_, page, ask) => {
  it.each<Refused>(['before the lost answer', 'after the lost answer', 'never'])('the first try is refused: %s', async (refused) => {
    await sendThreeTimes(page, ask, refused)
    expect(runes).toBe(900)
  })
})
