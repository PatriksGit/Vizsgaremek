/**
 * Regression test (review 2026-12-18, A1-4). The bug it guards against:
 * the shop judges a season by the visitor's clock. A device clock that runs ahead shows a rank still on sale as
 * "Már nem vásárolható", so it cannot be bought at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const DAY = 86_400_000
const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

/** The server's clock is this far behind the device's; the season ends in five days by the server's. */
function openShop(deviceAheadMs: number) {
  stubBrowserApis()
  const server = Date.now() - deviceAheadMs
  const headers = { date: new Date(server).toUTCString() }
  const dragon = {
    group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, color: null,
    season_ends_at: new Date(server + 5 * DAY).toISOString(), prices: [{ days: 30, runes: 2000 }],
  }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, headers, data: { data: account } }),
    'GET /ranks': () => ({ status: 200, headers, data: { data: [dragon] } }),
    'GET /me/stats': () => ({ status: 200, headers, data: { data: { runes: 5000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, headers, data: { data: [] } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RanksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(cleanup)

it('a rank on sale can be bought when the device clock is ten days ahead', async () => {
  openShop(10 * DAY)
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })

  expect(screen.queryByText('Már nem vásárolható')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Megveszem: Dragon, 30 nap' })).not.toBeNull()
})

it('with the right device clock it can be bought', async () => {
  openShop(0)
  await screen.findByText(/^5000 rúna$/, { selector: 'section span' })

  expect(screen.queryByText('Már nem vásárolható')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Megveszem: Dragon, 30 nap' })).not.toBeNull()
})
