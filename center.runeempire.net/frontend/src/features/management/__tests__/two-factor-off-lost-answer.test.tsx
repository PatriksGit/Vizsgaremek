/**
 * Regression test (review 2026-12-18, A2-3). The bug it guards against:
 * switching 2FA off whose answer was lost: the change stands, but the page keeps "Bekapcsolva" with the
 * Kikapcsolás button, and a second try says 2FA is not on while the page still says it is. The rune change asks the player again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
const settle = () => act(() => new Promise((done) => setTimeout(done, 20)))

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

const confirmButton = async (name: string) => within(await screen.findByRole('alertdialog')).getByRole('button', { name })

function backend(lost: boolean) {
  let on = true
  return renderPage({
    'GET /management/players/Steve': () => ok({ ...STEVE, two_factor_enabled: on }),
    'DELETE /management/players/Steve/two-factor': () => {
      if (!on) return { status: 409, data: { message: 'A kétlépcsős azonosítás nincs bekapcsolva.', code: 'two_factor.not_enabled' } }
      on = false
      return lost ? { status: 502 } : ok({ ...STEVE, two_factor_enabled: false })
    },
  })
}

async function switchOff() {
  fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
  fireEvent.click(await confirmButton('Kikapcsolás'))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await settle()
}

it('after a lost answer the page no longer says that 2FA is on', async () => {
  backend(true)
  await loaded()
  await switchOff()
  if (screen.queryByRole('button', { name: 'Kikapcsolás' })) await switchOff()
  expect(screen.queryByText('Bekapcsolva')).toBeNull()
})

it('an answered switch-off shows at once', async () => {
  backend(false)
  await loaded()
  await switchOff()
  expect(screen.queryByText('Bekapcsolva')).toBeNull()
})
