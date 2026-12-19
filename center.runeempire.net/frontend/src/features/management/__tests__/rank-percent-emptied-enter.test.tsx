/**
 * Regression test (review 2026-12-18, second round, A17-6). The bug it guards against:
 * the % field emptied with Backspace passes through "1", which fills the 1 % price; Enter there saves that
 * price, because the stored one only comes back when the field is left.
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

/** Two Backspaces in the 90-day row's % field (13), then the save: with Enter in the field, or after leaving it. */
async function savedPrice(leaveFirst: boolean) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      stored = { ...stored, prices: (JSON.parse(config.data as string) as Pick<typeof RANK, 'prices'>).prices }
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
  const percent = (await screen.findByLabelText('2. időtartam kedvezménye')) as HTMLInputElement
  expect(percent.value).toBe('13')
  act(() => percent.focus())
  fireEvent.change(percent, { target: { value: '1' } })
  fireEvent.change(percent, { target: { value: '' } })
  if (leaveFirst) act(() => percent.blur())
  fireEvent.submit(percent.closest('form')!)
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  return stored.prices[1].runes
}

it('Enter in an emptied % field saves the stored price', async () => {
  expect(await savedPrice(false)).toBe(1300)
})

it('leaving the emptied field first saves it too', async () => {
  expect(await savedPrice(true)).toBe(1300)
})
