/**
 * Regression test. The bug it guards against: the player presses Igen, leaves with Back while the request runs, comes
 * back and sends the same purchase or transfer again. The first try is made, and the second one ends without a definite
 * answer. The first answer took the write out of the unanswered ones while the popup still said that nobody knows how it
 * ended: closed and asked for again, as after any lost answer, it went with a new id, and the runes were taken twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { account } from '@/test/shopper'
import '@/test/toastMock'

const MADE: Reply = { status: 201, data: { data: {} } }
const LOST: Reply = { status: 504 }
/** The first try, still being written, holds the balance. */
const busy = (code: string): Reply => ({ status: 409, data: { code, message: 'Most foglalt.' } })

let runes: number
let ids: string[]
/** Answers of the first two requests, given by the test. */
let answers: ((reply: Reply) => void)[]

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 1000
  ids = []
  answers = []
  // The backend: a known id answers the write already made, a new one takes 100 runes.
  const made = new Set<string>()
  const take = (id: string): Reply | Promise<Reply> => {
    ids.push(id)
    if (!made.has(id)) runes -= 100
    made.add(id)
    return answers.length < 2 ? new Promise((resolve) => answers.push(resolve)) : MADE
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
const popupGone = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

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

/** Sends, leaves, comes back and sends the same again: two requests are on their way. */
async function sendLeaveAndSendAgain(page: ReactNode, ask: () => Promise<void>) {
  const router = createMemoryRouter([{ path: '/', element: <p>Főoldal</p> }, { path: '/oldal', element: page }], { initialEntries: ['/oldal'] })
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
}

const pages: [string, ReactNode, () => Promise<void>, Reply][] = [
  ['a purchase', <RanksPage />, askForTheRank, busy('ranks.purchase_busy')],
  ['a transfer', <TransferPage />, askForTheTransfer, busy('runes.transfer_busy')],
]

type FirstAnswer = 'before the second' | 'after the second' | 'never'

describe.each(pages)('%s sent again takes the runes once', (_, page, ask, held) => {
  it.each<[FirstAnswer, string, Reply]>([
    ['before the second', 'lost', LOST],
    ['after the second', 'lost', LOST],
    ['after the second', 'busy', held],
    ['never', 'lost', LOST],
  ])('the first try is made, answered %s, which is %s', async (first, _, second) => {
    await sendLeaveAndSendAgain(page, ask)
    if (first === 'before the second') await act(async () => answers[0](MADE))
    await act(async () => answers[1](second))
    await screen.findByText(/kétszer (nem vonjuk|biztosan nem küldjük)/)
    if (first === 'after the second') await act(async () => answers[0](MADE))

    // As after any lost answer: Mégse, then the same thing asked for again.
    await press('Mégse')
    await popupGone()
    await ask()
    await press('Igen')
    await waitFor(() => expect(ids).toHaveLength(3))

    expect(runes).toBe(900)
    expect(new Set(ids).size).toBe(1)
  })
})
