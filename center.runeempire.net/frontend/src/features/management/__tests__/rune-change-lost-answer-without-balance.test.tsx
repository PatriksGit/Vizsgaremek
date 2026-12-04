/**
 * Regression test from the frontend review of 2026-12-04 (A1-2); the bug it guards against:
 * a rune change whose answer is lost (a dropped connection) asks the player again; when that answer has no
 * balance (RunePoints unreadable for a moment: runes null, unavailable ['runes']), the Rúna tile switches to the dash,
 * and the change popup -- rendered inside the tile -- unmounts with its "Nem biztos, hogy a módosítás megtörtént..."
 * line: the manager is left with no word on whether the runes changed.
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
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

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

/** `after`: the player as the refetch after the lost answer gives it. */
async function loseTheAnswer(after: ManagementPlayerResponse) {
  let sent = false
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: sent ? after : STEVE } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) => {
      sent = true
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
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

  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
  // The refetch after the failure has landed: the tile shows its answer.
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

it('repro: the popup and its unknown-outcome line stay when the refetch has no balance', async () => {
  await loseTheAnswer({ ...STEVE, runes: null, unavailable: ['runes'] })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Rúna módosítása' })).toBeNull())
  // The manager must still be told that the change may have landed.
  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})

it('control: the same path without the trigger', async () => {
  await loseTheAnswer({ ...STEVE, runes: 13000 })
  await waitFor(() => expect(document.body.textContent).toContain(countFormat.format(13000)))
  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})
