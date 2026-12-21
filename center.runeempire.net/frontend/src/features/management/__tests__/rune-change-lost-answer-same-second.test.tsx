/**
 * Regression test. The bug it guards against: the popup told a fresh answer from the one before a lost rune change by
 * the answer's Date header, which counts whole seconds. When the page had asked the player in the same second (the
 * manager came back to the tab), the fresh balance, with the change in it, read "A módosítás előtt … rúnája volt".
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { managementPlayerPage } from '@/config/nav'
import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import { installFakeBackend } from '@/test/fakeBackend'

const STEVE = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '192.0.2.1',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '192.0.2.2',
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

afterEach(() => focusManager.setFocused(undefined))

/** The popup's text after a credit of 500 whose answer is lost; `dates`: the Date headers of the player's answers in order. */
async function popupAfterLostCredit(dates: string[]) {
  let balance = 12500
  let asks = 0
  let lose = () => {}
  installFakeBackend({
    'GET /management/players/Steve': () => ({
      status: 200,
      data: { data: { ...STEVE, runes: balance } },
      headers: { date: dates[asks++] },
    }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) =>
      new Promise((_, reject) => {
        lose = () => {
          balance += 500
          reject(new AxiosError('lost', AxiosError.ETIMEDOUT, config))
        }
      }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[managementPlayerPage('Steve')]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))

  // The manager looks at another tab while it is on its way, and comes back: the page asks the player again.
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(asks).toBe(2))
  await act(async () => lose())
  await waitFor(() => expect(asks).toBe(3))
  await waitFor(() => expect(popup.textContent).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  return popup.textContent!.replace(/\s/g, ' ')
}

it('the fresh balance reads as the present one, also when the answer before it came in the same second', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT'])
  expect(text).toContain('Most 13 000 rúnája van')
})

it('and when it came a second earlier', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:01 GMT'])
  expect(text).toContain('Most 13 000 rúnája van')
})
