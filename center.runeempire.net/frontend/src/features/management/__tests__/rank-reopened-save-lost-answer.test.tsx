/**
 * Regression test (review 2026-12-18, second round, A17-3, second path). The bug it guards against:
 * the rank is opened again while its save is on the way, the save is stored but its answer is
 * lost. The form fills from the answer asked before the save, and the next save writes the old price back.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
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
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement

/** 500 -> 900 saved, out to the list and back during the save, then only the name is saved; answers the stored price. */
async function storedPriceAfterTwoSaves(answerLost: boolean) {
  let stored = RANK
  let puts = 0
  let commit: () => void = () => {}
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      puts += 1
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'name' | 'prices'>
      const write = (): Reply => {
        stored = { ...stored, name: body.name, prices: body.prices }
        return { status: 200, data: { data: stored } }
      }
      if (puts > 1) return write()
      return new Promise<Reply>((resolve) => {
        commit = () => {
          const reply = write()
          resolve(answerLost ? { status: 504 } : reply)
        }
      })
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Link to="/management/gazdasag/rangok/archmage">Szerkesztés</Link>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByLabelText('Név')
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '900' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
  fireEvent.click(screen.getByRole('link', { name: 'Gazdaság' }))
  await screen.findByRole('heading', { name: 'Rangok listája' })
  fireEvent.click(screen.getByRole('link', { name: 'Szerkesztés' }))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  await act(async () => commit())
  await waitFor(() => expect(answerLost ? toastMock.error : toastMock.success).toHaveBeenCalled())

  fireEvent.change(await screen.findByLabelText('Név'), { target: { value: 'Archmage II' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(stored.name).toBe('Archmage II'))
  return stored.prices[0].runes
}

it('opened again during a save whose answer is lost, the next save keeps the stored price', async () => {
  expect(await storedPriceAfterTwoSaves(true)).toBe(900)
})

it('with the answer arriving, it does too', async () => {
  expect(await storedPriceAfterTwoSaves(false)).toBe(900)
})
