/**
 * Review 2026-12-20, V4-6: the Fiók card's e-mail breaks after its @ first, so a long address on a phone reads
 * "kovacsmester.jatekos@" / "gmail.com", not "kovacsmester.jatekos@gm" / "ail.com" (wrap-anywhere alone broke it
 * wherever the line ended).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const PLAYER: ManagementPlayerResponse = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'kovacsmester.jatekos@gmail.com',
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

it('offers a line break right after the @ of the e-mail', async () => {
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: PLAYER } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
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

  const card = (await screen.findByRole('heading', { level: 2, name: 'Fiók' })).closest('section') as HTMLElement
  const value = within(card).getByText('E-mail').closest('div')?.querySelector('span.font-semibold')
  expect(value?.textContent).toBe('kovacsmester.jatekos@gmail.com')
  expect(value?.innerHTML).toBe('kovacsmester.jatekos@<wbr>gmail.com')
})
