/**
 * Regression test (review 2026-12-18, second round, A17-2). The bug it guards against:
 * another manager's new price reaches the open editor (a refetch on focus), but the form keeps the old one
 * without a word, and the next save of another field writes the old price back over it.
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
  focusManager.setFocused(undefined)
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

/** The other manager sets 900 runes before or after this page opened; here only the description is saved. */
async function priceAfterSavingTheDescription(changedWhileOpen: boolean) {
  const changed = { ...RANK, name: 'Archmage II', prices: [{ days: 30, runes: 900 }] }
  let stored = changedWhileOpen ? RANK : changed
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'name' | 'details' | 'prices'>
      stored = { ...stored, name: body.name, details: body.details, prices: body.prices }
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
  if (changedWhileOpen) {
    stored = changed
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
  }
  // The page has the new rank: its header already shows the new name.
  await screen.findByRole('heading', { name: 'Archmage II' })

  fireEvent.change(screen.getByLabelText('Leírás'), { target: { value: 'Repülés és teleport' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  expect(stored.details).toBe('Repülés és teleport')
  return stored.prices[0].runes
}

it("the next save does not write back over another manager's new price", async () => {
  expect(await priceAfterSavingTheDescription(true)).toBe(900)
})

it('a price that was there when the page opened survives the save', async () => {
  expect(await priceAfterSavingTheDescription(false)).toBe(900)
})
