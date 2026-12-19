/**
 * Regression test (review 2026-12-19, A27-2). The bug it guards against:
 * "Rang törlése" stands in two places (the bar from md, its own block on a phone), each with its own confirm. A phone
 * turned on its side crosses md: the open confirm vanished, and a delete on its way left the manager on the deleted
 * rank's page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
const listeners = new Set<() => void>()
let phone = true

beforeAll(stubBrowserApis)
beforeEach(() => {
  phone = true
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return phone && query.startsWith('(width <')
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  listeners.clear()
  http.defaults.adapter = originalAdapter
})

/** The phone turned on its side: wider than md. */
function turn() {
  act(() => {
    phone = false
    for (const listener of [...listeners]) listener()
  })
}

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

async function openConfirm() {
  let release: () => void = () => {}
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve({ status: 204 })
      }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Rang törlése' }))
  await screen.findByRole('alertdialog')
  return { calls, release: () => act(async () => release()) }
}

async function deleteRank(turned: boolean) {
  const { calls, release } = await openConfirm()
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Törlés' }))
  await waitFor(() => expect(calls).toContain('DELETE /management/ranks/archmage'))
  if (turned) turn()
  await release()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang törölve.'))
}

it('repro: a phone turned while the delete is on its way still goes back to the list', async () => {
  await deleteRank(true)
  expect(screen.queryByRole('heading', { name: 'Rangok listája' })).not.toBeNull()
})

it('repro: a phone turned while the confirm is open keeps it open', async () => {
  await openConfirm()
  turn()
  expect(screen.queryByRole('alertdialog')).not.toBeNull()
})

it('control: a delete without turning the phone goes back to the list', async () => {
  await deleteRank(false)
  expect(screen.queryByRole('heading', { name: 'Rangok listája' })).not.toBeNull()
})
