/**
 * Regression test. The bug it guards against: a refetch takes the rank of an open details dialog off sale, and the dialog's
 * buy button still worked while it faded out. The purchase then had no rank of its own and took the one asked about before:
 * the popup offered another rank with this one's price and purchase id, or, with nothing to show, left the balance bar still.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend } from '@/test/fakeBackend'
import '@/test/toastMock'

const account = { uuid: '00000000-0000-0000-0000-000000000012', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const rank = (group: string, name: string) => ({
  group,
  name,
  details: 'Szöveg.',
  gif_url: null,
  prefix_url: null,
  season_ends_at: null,
  color: null,
  prices: [{ days: 30, runes: 1500 }],
})

let ranks: ReturnType<typeof rank>[]
let runes: number
let calls: string[]

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  ranks = [rank('dragon', 'Dragon'), rank('mage', 'Mage')]
  runes = 5000
  calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /ranks': () => ({ status: 200, data: { data: ranks } }),
    // Its answer is lost on the way back.
    'POST /ranks/mage/purchase': () => ({ status: 504 }),
    'POST /ranks/dragon/purchase': () => ({ status: 201, data: { data: {} } }),
  })
})

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'getAnimations')
  cleanup()
  vi.useRealTimers()
})

const popup = () => screen.findByRole('alertdialog')
const press = async (name: string) => fireEvent.click(within(await popup()).getByRole('button', { name }))
const popupGone = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

async function openShop() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RanksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Mage' })
}

/** The player asks about a rank and says no. */
async function askAndCancel(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Megveszem: ${name}, 30 nap` }))
  await press('Mégse')
  await popupGone()
}

const openDetails = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Tudj meg többet a rangról: ${name}` }))
  return screen.findByRole('dialog')
}

/** The player comes back to the tab a minute later: the shop is asked again. */
async function comeBackLater() {
  await act(() => vi.advanceTimersByTimeAsync(61_000))
  await act(async () => void window.dispatchEvent(new Event('visibilitychange')))
  await act(() => vi.advanceTimersByTimeAsync(50))
}

/** Mage goes off sale while its details are open, and its button is pressed as the dialog fades out. */
async function pressMageAsItGoes() {
  const dialog = await openDetails('Mage')
  Element.prototype.getAnimations = () => [{ finished: new Promise(() => {}) } as unknown as Animation]
  ranks = [rank('dragon', 'Dragon')]
  await comeBackLater()
  expect(dialog.hasAttribute('data-closed')).toBe(true)
  fireEvent.click(within(dialog).getByText('Megveszem'))
  await act(() => vi.advanceTimersByTimeAsync(50))
}

it('never offers another rank in its place', async () => {
  await openShop()
  fireEvent.click(screen.getByRole('button', { name: 'Megveszem: Mage, 30 nap' }))
  await press('Igen')
  await within(await popup()).findByRole('alert')
  await press('Mégse')
  await popupGone()
  await askAndCancel('Dragon')

  await pressMageAsItGoes()

  expect(screen.queryByRole('alertdialog')?.textContent ?? '').not.toContain('Dragon')
  expect(calls).not.toContain('POST /ranks/dragon/purchase')
})

it('the balance bar still follows the balance', async () => {
  await openShop()
  await askAndCancel('Dragon')
  await pressMageAsItGoes()

  runes = 7000
  await comeBackLater()
  await act(() => vi.advanceTimersByTimeAsync(1000))

  expect(screen.getByRole('region', { name: 'Egyenleged', hidden: true }).textContent?.replace(/\s/g, ' ')).toContain('7000 rúna')
})

it('the same button of a rank still sold opens its own purchase', async () => {
  await openShop()
  await askAndCancel('Dragon')
  const dialog = await openDetails('Mage')
  fireEvent.click(within(dialog).getByText('Megveszem'))

  expect((await popup()).textContent).toContain('Mage · 30 nap')
})
