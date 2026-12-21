/**
 * Regression test. The bug it guards against:
 * Mentés and Elvetés got the `disabled` attribute under the keyboard focus (while the save runs, and once nothing is
 * left to take back), and the browser dropped the focus onto the page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'
import { installFakeBackend } from '@/test/fakeBackend'

const RANK = {
  group: 'sage', name: 'Sage', details: 'Repülés', gif_url: null, prefix_url: null, prices: [{ days: 30, runes: 500 }],
  season_ends_at: null, color: null, weight: 20, season_ends_on: null, own_color: null, luckperms_color: null, holders: 3,
}

/** The edit page with a changed name, its save never answered; gives back the requests made. */
async function renderChanged() {
  const calls = installFakeBackend({
    'GET /management/ranks/sage': () => ({ status: 200, data: { data: RANK } }),
    'PUT /management/ranks/sage': () => new Promise(() => {}),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/sage']}>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(await screen.findByLabelText('Név'), { target: { value: 'Sage II' } })
  return calls
}

const button = (name: RegExp) => screen.getByRole('button', { name })

/** A browser takes the focus from a button that gets the `disabled` attribute (jsdom does not, so the attribute is asked). */
const losesFocus = (name: RegExp) => button(name).hasAttribute('disabled')

it('Mentés keeps the focus while it saves, and pressing it again does nothing', async () => {
  const calls = await renderChanged()
  fireEvent.click(button(/^Mentés/))
  await waitFor(() => expect(button(/^Mentés/).textContent).toBe('Mentés…'))

  expect(losesFocus(/^Mentés/)).toBe(false)
  expect(button(/^Mentés/).getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(button(/^Mentés/))
  expect(calls.filter((call) => call.startsWith('PUT'))).toHaveLength(1)
})

it('Elvetés keeps the focus once nothing is left to take back', async () => {
  await renderChanged()
  fireEvent.click(button(/^Elvetés/))
  await waitFor(() => expect((screen.getByLabelText('Név') as HTMLInputElement).value).toBe('Sage'))

  expect(losesFocus(/^Elvetés/)).toBe(false)
  expect(button(/^Elvetés/).getAttribute('aria-disabled')).toBe('true')
})

it('neither is off while it can be pressed', async () => {
  await renderChanged()
  for (const name of [/^Mentés/, /^Elvetés/]) {
    expect(losesFocus(name)).toBe(false)
    expect(button(name).getAttribute('aria-disabled')).not.toBe('true')
  }
})
