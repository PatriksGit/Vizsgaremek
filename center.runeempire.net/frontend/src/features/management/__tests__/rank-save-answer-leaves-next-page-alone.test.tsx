/**
 * Regression test. The bug it guards against:
 * a rank is saved, another rank's page is opened before the answer: the late answer takes the focus of the page now open
 * (it goes to another duration's price, where the next digits land), or says that the save failed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { toastMock } from '@/test/toastMock'

const rank = (group: string, days: number[]) => ({
  group,
  name: group,
  details: 'Repülés',
  gif_url: null,
  prefix_url: null,
  prices: days.map((count) => ({ days: count, runes: count * 10 })),
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
})

/**
 * Saves the first rank with a 7-day row typed last (the backend sorts it to the front), opens the second one, where
 * `field` has the focus when the answer lands; gives back the name of the field that has it after that.
 */
async function focusAfterLateAnswer(field: string) {
  let release: () => void = () => {}
  installFakeBackend({
    'GET /management/ranks/sage': () => ({ status: 200, data: { data: rank('sage', [30, 90]) } }),
    'GET /management/ranks/rune': () => ({ status: 200, data: { data: rank('rune', [30, 60, 90, 120]) } }),
    'PUT /management/ranks/sage': (config) => {
      const { prices } = JSON.parse(config.data as string) as { prices: { days: number; runes: number }[] }
      const saved = { ...rank('sage', []), prices: prices.sort((a, b) => a.days - b.days) }
      return new Promise<Reply>((resolve) => (release = () => resolve({ status: 200, data: { data: saved } })))
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/sage']}>
        <Link to="/management/gazdasag/rangok/rune">Másik rang</Link>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'sage' })
  await screen.findByLabelText('Név')
  fireEvent.click(screen.getByRole('button', { name: 'Időtartam' }))
  fireEvent.change(screen.getByLabelText('3. időtartam napja'), { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText('3. időtartam ára rúnában'), { target: { value: '100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })

  fireEvent.click(screen.getByRole('link', { name: 'Másik rang' }))
  await screen.findByRole('heading', { name: 'rune' })
  const typing = await screen.findByLabelText(field)
  act(() => typing.focus())
  await act(async () => release())
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  return document.activeElement?.getAttribute('aria-label')
}

it('a late answer leaves the focus in the price being typed on the page now open', async () => {
  expect(await focusAfterLateAnswer('1. időtartam ára rúnában')).toBe('1. időtartam ára rúnában')
})

it('a late answer of a save that worked is not said to have failed', async () => {
  await focusAfterLateAnswer('4. időtartam ára rúnában')
  expect(toastMock.error).not.toHaveBeenCalled()
})

it('a late answer while no price has the focus only says that the save worked', async () => {
  expect(await focusAfterLateAnswer('1. időtartam törlése')).toBe('1. időtartam törlése')
  expect(toastMock.error).not.toHaveBeenCalled()
})
