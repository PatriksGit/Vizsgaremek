/**
 * Regression test (review 2026-12-18, A7-1). The bug it guards against:
 * a rank request that left before a write must not put the old rank back over the write's answer (the removed GIF
 * would stand in its tile again under "GIF eltávolítva.").
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: '/ranks/archmage.gif' as string | null,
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
const ok = (rank: typeof RANK): Reply => ({ status: 200, data: { data: rank } })

/** The manager comes back to the tab (the rank is asked again), then removes the GIF; `late`: the old answer lands last. */
async function removeGifAfterReturning(late: boolean) {
  let stored = RANK
  let gets = 0
  let release: () => void = () => {}
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('no backup needed here')
  })
  installFakeBackend({
    'GET /management/ranks/archmage': () => {
      gets += 1
      // Read by the server now, answered when released.
      const read = ok(stored)
      return gets === 2 ? new Promise<Reply>((resolve) => (release = () => resolve(read))) : read
    },
    'DELETE /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: null }
      return ok(stored)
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

  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(gets).toBe(2))
  if (!late) await act(async () => release())
  fireEvent.click(screen.getByRole('button', { name: 'Eltávolítás: GIF' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.'))
  if (late) await act(async () => release())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  return screen.queryByRole('img', { name: 'Archmage GIF' }) ? 'the removed GIF' : 'empty tile'
}

it('a rank asked before the removal does not bring the removed GIF back', async () => {
  const shown: string[] = []
  for (let round = 0; round < 10; round += 1) {
    shown.push(await removeGifAfterReturning(true))
    cleanup()
    vi.clearAllMocks()
  }
  expect(shown).toEqual(Array(10).fill('empty tile'))
})

it('the same rank request answered before the removal', async () => {
  expect(await removeGifAfterReturning(false)).toBe('empty tile')
})
