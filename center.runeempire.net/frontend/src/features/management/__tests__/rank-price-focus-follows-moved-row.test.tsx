/**
 * Regression test (review 2026-12-18, second round, A17-1). The bug it guards against:
 * the backend sorts the durations, so a saved row can move; the focus is put back by the row's old place
 * and lands in another duration's price, where the next typed digit goes.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: null,
  prefix_url: null,
  prices: [
    { days: 30, runes: 500 },
    { days: 90, runes: 1300 },
  ],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
}
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })

/** A key typed where the focus is, as a browser does it: nothing happens outside a field. */
function key(digit: string) {
  const at = document.activeElement
  if (at instanceof HTMLInputElement) fireEvent.change(at, { target: { value: at.value + digit } })
}

/**
 * Adds a `days` row with the mistyped price 15, saves with Enter from that price field, types the missing 0 and saves
 * again; answers the stored prices by days.
 */
async function pricesAfterTheMissingZero(days: number) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    // Like Rank::normalizePrices: the durations are stored and answered shortest first.
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'prices'>
      stored = { ...stored, prices: [...body.prices].sort((a, b) => a.days - b.days) }
      return { status: 200, data: { data: stored } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByLabelText('Név')
  fireEvent.click(screen.getByRole('button', { name: 'Időtartam' }))
  type('3. időtartam napja', String(days))
  act(() => input('3. időtartam ára rúnában').focus())
  type('3. időtartam ára rúnában', '15')

  // Enter in the price field: the browser submits the form and the focus stays where it is.
  const save = async (time: number) => {
    fireEvent.submit(document.activeElement!.closest('form') ?? document.querySelector('form')!)
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledTimes(time))
    await screen.findByRole('button', { name: 'Mentés' })
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  }
  await save(1)
  key('0')
  await save(2)
  return Object.fromEntries(stored.prices.map((price) => [price.days, price.runes]))
}

it('after a save that moves the row, the next digit goes into the same duration', async () => {
  expect(await pricesAfterTheMissingZero(7)).toEqual({ 7: 150, 30: 500, 90: 1300 })
})

it('after a save that keeps the row in place, it does too', async () => {
  expect(await pricesAfterTheMissingZero(180)).toEqual({ 30: 500, 90: 1300, 180: 150 })
})
