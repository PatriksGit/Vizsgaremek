/**
 * Regression test (review 2026-12-18, A2-6). The bug it guards against:
 * "Nincs ennyi rúnája." stays under the amount after the manager switches the refused debit to a credit.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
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

const ok = (player: ManagementPlayerResponse): Reply => ({ status: 200, data: { data: player } })

function renderPage(routes: Record<string, Handler>) {
  const calls = installFakeBackend({
    'GET /management/players/Steve': () => ok(STEVE),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    ...routes,
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/jatekosok', managementPlayerPage('Steve')]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
          <Route path="management/jatekosok" element={<h1>Lista</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { calls, client }
}

const loaded = () => screen.findByRole('heading', { level: 2, name: 'Fiók' })

/** The pen, the form, "Tovább", up to the open confirm. */
async function askChange(direction: 'Jóváírás' | 'Levonás' = 'Jóváírás', amount = '500') {
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.click(within(popup).getByRole('radio', { name: direction }))
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: amount } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  return popup
}
const confirmButton = async (name: string) => within(await screen.findByRole('alertdialog')).getByRole('button', { name })

it('switching a refused debit to a credit takes the refusal away', async () => {
  renderPage({})
  await loaded()
  const popup = await askChange('Levonás', '20000')
  expect(within(popup).getByText('Nincs ennyi rúnája.')).toBeTruthy()
  fireEvent.click(within(popup).getByRole('radio', { name: 'Jóváírás' }))
  expect(within(popup).queryByText('Nincs ennyi rúnája.')).toBeNull()
})

it('after the switch the credit goes on to its confirm', async () => {
  renderPage({})
  await loaded()
  const popup = await askChange('Levonás', '20000')
  fireEvent.click(within(popup).getByRole('radio', { name: 'Jóváírás' }))
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  await confirmButton('Jóváírás')
  expect(within(popup).queryByText('Nincs ennyi rúnája.')).toBeNull()
})
