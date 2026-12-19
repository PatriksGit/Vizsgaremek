/**
 * Regression test (review 2026-12-18, second round, A17-3). The bug it guards against:
 * the save is stored but its answer is lost (a 504). The page never asks what is stored, so Elvetés shows
 * the old price as the saved one while the shop sells for the mistyped one.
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
  prices: [{ days: 30, runes: 500 }],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
}
const price = () => screen.getByLabelText('1. időtartam ára rúnában') as HTMLInputElement

/** The mistyped 5 is saved, the answer is a 504, then Elvetés: the price the page calls saved, and the stored one. */
async function shownAndStored(reachesTheServer: boolean) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'prices'>
      if (reachesTheServer) stored = { ...stored, prices: body.prices }
      return { status: 504 }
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
  fireEvent.change(price(), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  fireEvent.click(screen.getByRole('button', { name: 'Elvetés' }))
  await waitFor(() => expect(screen.queryByText('Nem mentett változások')).toBeNull())
  return { shown: Number(price().value), stored: stored.prices[0].runes }
}

it('after a lost answer Elvetés shows the price that is stored', async () => {
  const { shown, stored } = await shownAndStored(true)
  expect(shown).toBe(stored)
})

it('a save that never reached the server: Elvetés shows the old price', async () => {
  const { shown, stored } = await shownAndStored(false)
  expect(shown).toBe(stored)
})
