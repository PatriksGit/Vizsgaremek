/**
 * Regression test (review 2026-12-19, A27-3). The bug it guards against:
 * an image upload or removal that failed for a reason that is not about the image (a 503, a 429, a lost answer) wrote
 * its long sentence under the half-width tile and grew the card; Mentés and Létrehozás say the same failure in the
 * toast (owner, 2026-12-18: an error about no field is a toast, it must not distort the form).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

/** Uploads a GIF that the backend answers with `reply`; what stands under the tile, and what the toast said. */
async function failedUpload(reply: Reply) {
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'POST /management/ranks/archmage/gif': () => reply,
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
  const file = new File([new Uint8Array(1024)], 'banner.gif', { type: 'image/gif' })
  fireEvent.change(await screen.findByLabelText('GIF fájl'), { target: { files: [file] } })
  await waitFor(() => expect(calls).toContain('POST /management/ranks/archmage/gif'))
  const tile = screen.getByRole('region', { name: 'GIF' })
  const pick = () => within(tile).getByRole('button', { name: 'GIF kiválasztása' }) as HTMLButtonElement
  await waitFor(() => expect(pick().disabled).toBe(false))
  return { under: within(tile).queryByRole('alert')?.textContent ?? null, toasts: toastMock.error.mock.calls.map(([text]) => text as string) }
}

it('repro: a failure that is not about the image is a toast, not a line under the tile', async () => {
  const said = await failedUpload({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'luckperms' } })
  expect(said).toEqual({ under: null, toasts: ['A LuckPerms most nem érhető el.'] })
})

it("control: the backend's line about the image stands under its tile", async () => {
  const said = await failedUpload({
    status: 422,
    data: { message: 'x', code: 'validation_failed', errors: { gif: ['A GIF mérete nem megfelelő.'] } },
  })
  expect(said).toEqual({ under: 'A GIF mérete nem megfelelő.', toasts: [] })
})
