/**
 * An unanswered purchase or transfer lends its id only to the very same wish of the same player. Another rank, another
 * length, another recipient or another account with that id would get the answer of the old write: the page would say
 * that it was made, and nothing would have happened.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { account } from '@/test/shopper'
import '@/test/toastMock'

const other = { ...account, uuid: '00000000-0000-0000-0000-000000000010', username: 'other', display_name: 'Other' }
const rank = (group: string, name: string) => ({
  group,
  name,
  details: 'Szöveg.',
  gif_url: null,
  prefix_url: null,
  season_ends_at: null,
  color: null,
  prices: [
    { days: 30, runes: 100 },
    { days: 90, runes: 100 },
  ],
})

let me: typeof account
let ids: string[]

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  me = account
  ids = []
  // Only the first answer is lost.
  const answer = (id: string): Reply => (ids.push(id) === 1 ? { status: 504 } : { status: 201, data: { data: {} } })
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: me } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /ranks': () => ({ status: 200, data: { data: [rank('dragon', 'Dragon'), rank('sage', 'Sage')] } }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }, { name: 'Stella' }], meta: { more: 0 } } }),
    'POST /ranks/dragon/purchase': (config) => answer((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id),
    'POST /ranks/sage/purchase': (config) => answer((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id),
    'POST /me/rune-transfers': (config) => answer((JSON.parse(config.data as string) as { transfer_id: string }).transfer_id),
  })
})

/** The page in a tab that has just loaded; the tab's sessionStorage stays. */
async function open(page: ReactNode) {
  cleanup()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText(/^1000 rúna$/, { selector: 'section span' })
}

async function sayYes() {
  const sent = ids.length
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Igen' }))
  await waitFor(() => expect(ids).toHaveLength(sent + 1))
}

async function buy(name: string, days: number) {
  const card = (await screen.findByRole('heading', { name })).closest('article')!
  fireEvent.click(within(card).getByRole('radio', { name: new RegExp(`^${days} nap`) }))
  fireEvent.click(within(card).getByRole('button', { name: `Megveszem: ${name}, ${days} nap` }))
  await sayYes()
}

async function sendTo(name: string) {
  const box = await screen.findByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await sayYes()
}

it.each([
  ['the same purchase keeps its id', 'Dragon', 30, true],
  ['another length is a new purchase', 'Dragon', 90, false],
  ['another rank is a new purchase', 'Sage', 30, false],
])('after a lost answer %s', async (_, name, days, same) => {
  await open(<RanksPage />)
  await buy('Dragon', 30)
  await open(<RanksPage />)
  await buy(name, days)

  expect(ids[1] === ids[0]).toBe(same)
})

it.each([
  ['the same transfer keeps its id', 'Steve', true],
  ['another recipient is a new transfer', 'Stella', false],
])('after a lost answer %s', async (_, name, same) => {
  await open(<TransferPage />)
  await sendTo('Steve')
  await open(<TransferPage />)
  await sendTo(name)

  expect(ids[1] === ids[0]).toBe(same)
})

it('another player who signs in in the same tab gets neither the notice nor the id', async () => {
  await open(<TransferPage />)
  await sendTo('Steve')
  me = other
  await open(<TransferPage />)
  expect(screen.queryByText(/^Lehet, hogy elment/)).toBeNull()
  await sendTo('Steve')

  expect(ids[1]).not.toBe(ids[0])
})
