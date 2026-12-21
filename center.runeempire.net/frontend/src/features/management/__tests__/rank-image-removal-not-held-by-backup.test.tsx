/**
 * Regression test. The bug it guards against:
 * the stored image is read back before its removal, without a time limit: on a connection that hangs the tile stayed
 * locked and the removal never left, without a word.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'
import { installFakeBackend } from '@/test/fakeBackend'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: '/old.gif' as string | null,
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

/** Presses the GIF's "Eltávolítás" while its re-read answers as `fetchImage` does; gives back the requests sent. */
async function requestsOfRemoval(fetchImage: typeof fetch) {
  vi.stubGlobal('fetch', fetchImage)
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage/gif': () => ({ status: 200, data: { data: { ...RANK, gif_url: null } } }),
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
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  return calls
}

it('a re-read that never answers gives up when its time is over, and the removal goes', async () => {
  // The time limit is over at once.
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
  const hanging: typeof fetch = (_url, options) =>
    new Promise((_resolve, reject) => {
      if (options?.signal?.aborted) reject(options.signal.reason)
    })
  expect(await requestsOfRemoval(hanging)).toContain('DELETE /management/ranks/archmage/gif')
})

it('a re-read that fails at once does not hold the removal either', async () => {
  expect(await requestsOfRemoval(() => Promise.reject(new TypeError('network down')))).toContain('DELETE /management/ranks/archmage/gif')
})
