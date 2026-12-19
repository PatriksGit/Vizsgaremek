/**
 * Regression test (review 2026-12-18, second round, A17-1, second path). The bug it guards against:
 * the % field has no name, so after the save's answer it does not get the focus back and the
 * second typed digit goes nowhere: the price is filled from 1 %, not from 15 %.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: null,
  prefix_url: null,
  prices: [
    { days: 30, runes: 500 },
    { days: 90, runes: 1300 },
  ],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
}
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const PERCENT = '2. időtartam kedvezménye'

/** A key typed where the focus is, as a browser does it: nothing happens outside a field. */
function key(digit: string) {
  const at = document.activeElement
  if (at instanceof HTMLInputElement) fireEvent.change(at, { target: { value: at.value + digit } })
}

/** Saves and types 15 % on the 90-day row, the answer landing between the digits or after both; answers its price. */
async function priceFor15Percent(betweenTheDigits: boolean) {
  let release: () => void = () => {}
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'PUT /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => (release = () => resolve({ status: 200, data: { data: RANK } }))),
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
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
  const answerLands = async () => {
    await act(async () => release())
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
    await screen.findByRole('button', { name: 'Mentés' })
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  }

  act(() => input(PERCENT).focus())
  fireEvent.change(input(PERCENT), { target: { value: '' } })
  key('1')
  if (betweenTheDigits) await answerLands()
  key('5')
  if (!betweenTheDigits) await answerLands()
  return input('2. időtartam ára rúnában').value
}

it("a % typed while the save's answer arrives keeps its second digit", async () => {
  expect(await priceFor15Percent(true)).toBe('1275')
})

it('a % typed before the answer fills the same price', async () => {
  expect(await priceFor15Percent(false)).toBe('1275')
})
