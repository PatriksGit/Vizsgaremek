/**
 * Regression test (review 2026-12-20, B2-3). The bug it guards against: the Gazdaság list decided "Lejárt" by the
 * manager's own device clock. A clock two days ahead showed a rank still on sale as ended (and one behind showed an ended
 * rank's last day), while the shop and the server go by the server's clock (A1-4).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRanksPage } from '@/features/management/ManagementRanksPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  http.defaults.adapter = originalAdapter
})

/** The server's moment: 20 December 2026, noon in Budapest. The season ends the next Budapest midnight but one. */
const SERVER_NOW = Date.parse('2026-12-20T11:00:00Z')
const season = {
  group: 'winter',
  name: 'Winter',
  details: '',
  gif_url: null,
  prefix_url: null,
  prices: [{ days: 30, runes: 1000 }],
  season_ends_at: '2026-12-21T23:00:00Z',
  color: '#5FBF7A',
  weight: 10,
  season_ends_on: '2026-12-21',
  own_color: '#5FBF7A',
  luckperms_color: null,
  holders: 3,
}

async function saleCell(deviceOffsetMs: number) {
  vi.useFakeTimers({ now: SERVER_NOW + deviceOffsetMs, toFake: ['Date'] })
  installFakeBackend({
    'GET /management/ranks': () => ({ status: 200, data: { data: [season] }, headers: { date: new Date(SERVER_NOW).toUTCString() } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag']}>
        <Routes>
          <Route path="management/gazdasag" element={<ManagementRanksPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('table')
  await waitFor(() => expect(screen.getAllByRole('row').length).toBe(2))
  return within(screen.getAllByRole('row')[1]).getAllByRole('cell')[3].textContent
}

it('a device clock two days ahead still shows the season the server is selling', async () => {
  expect(await saleCell(2 * 86_400_000)).toBe('2026. dec. 21-ig')
})

it('a device clock that is right shows the season', async () => {
  expect(await saleCell(0)).toBe('2026. dec. 21-ig')
})
