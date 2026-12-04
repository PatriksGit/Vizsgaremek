/**
 * Regression test from the frontend review of 2026-12-04 (A1-1); the bug it guards against:
 * the backend commits the rune change, then fails while building its answer and answers 500
 * server_error: ChangePlayerRunesController runs FindManagementPlayerDetails after the commit, whose sameIpAccounts()
 * Auth read on mysql-global is not inside rescue() (the rank, runes and punishments reads are); or MySQL drops in the
 * RunePoints commit itself (ChangeAccountRunes' "Accepted limit": the runes changed, the request fails). The change stands, yet the popup shows a plain
 * error ("Váratlan hiba történt.") instead of "Nem biztos, hogy a módosítás megtörtént...", so the manager may send it
 * again: a second credit.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: { success: vi.fn(), error: vi.fn() },
}))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const STEVE: ManagementPlayerResponse = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '5.6.7.8',
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  runes: 12500,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

const UNKNOWN = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

function renderWith(runes: Handler) {
  let balance = 12500
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: { ...STEVE, runes: balance } } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) => {
      // RunePointsWriter committed the credit.
      balance += 500
      return runes(config)
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[managementPlayerPage('Steve')]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function sendCredit() {
  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  return popup
}

it('repro: a coded 5xx after the commit says the outcome is unknown, not "try again"', async () => {
  // The answer after the commit failed: Laravel's generic 500 body.
  renderWith((): Reply => ({ status: 500, data: { message: 'Server Error', code: 'server_error' } }))
  const popup = await sendCredit()
  await waitFor(() => expect(within(popup).getAllByRole('alert').length).toBeGreaterThan(0))
  expect(within(popup).getAllByRole('alert').map((line) => line.textContent)).toEqual([UNKNOWN])
})

it('control: the same path without the trigger', async () => {
  // The same committed change whose answer was lost on the way (a timeout).
  renderWith((config) => {
    throw new AxiosError('lost', AxiosError.ETIMEDOUT, config)
  })
  const popup = await sendCredit()
  await waitFor(() => expect(within(popup).getAllByRole('alert').length).toBeGreaterThan(0))
  expect(within(popup).getAllByRole('alert').map((line) => line.textContent)).toEqual([UNKNOWN])
})
