/**
 * Regression test (review 2026-12-18, A7-5). The bug it guards against:
 * the manager confirms the delete and goes Back before the answer: a delete that failed says nothing (Mentés, an
 * upload and Létrehozás all still toast after leaving).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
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

/** Stands for the browser's own Back button, which the open dialog cannot lock. */
function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>Böngésző: vissza</button>
}

async function failedDelete(back: boolean) {
  let release: () => void = () => {}
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'luckperms' } })
      }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag', '/management/gazdasag/rangok/archmage']}>
        <BrowserBack />
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Rang törlése' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Törlés' }))
  await waitFor(() => expect(calls).toContain('DELETE /management/ranks/archmage'))
  if (back) {
    fireEvent.click(screen.getByText('Böngésző: vissza'))
    await screen.findByRole('heading', { name: 'Rangok listája' })
  }
  await act(async () => release())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  return toastMock.error.mock.calls.map(([text]) => text as string)
}

it('a delete that failed after Back still says so', async () => {
  expect(await failedDelete(true)).toEqual(['A LuckPerms most nem érhető el.'])
})

it('staying on the page shows the failure', async () => {
  expect(await failedDelete(false)).toEqual(['A LuckPerms most nem érhető el.'])
})
