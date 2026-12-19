/**
 * Regression test (review 2026-12-18, A2-7). The bug it guards against:
 * "Több" pressed while Előzmények is asked again after a staff action cancels that refetch: the new entry does
 * not appear.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementAction } from '@/features/management/logApi'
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

/** An answer the test lets go when it wants to. */
function held() {
  let release: (reply: Reply) => void = () => {}
  const reply = new Promise<Reply>((resolve) => {
    release = resolve
  })
  return { reply, release }
}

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

const action = (id: number): ManagementAction => ({
  id,
  action: 'runes_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: 'Steve', type: 'player' },
  old_value: null,
  new_value: `+${id} · Event`,
  created_at: '2026-11-26T09:00:00Z',
})
const page = (ids: number[], next: string | null): Reply => ({ status: 200, data: { data: ids.map(action), meta: { next_cursor: next } } })

async function changeThenMore(during: boolean) {
  const refetch = held()
  let firstPages = 0
  renderPage({
    'POST /management/players/Steve/runes': () => ok({ ...STEVE, runes: 12503 }),
    'GET /management/actions': (config) => {
      if ((config.params as { cursor?: string }).cursor) return page([1], null)
      return ++firstPages === 1 ? page([2], 'older') : refetch.reply
    },
  })
  await loaded()
  await screen.findByText('+2 · Event')
  await askChange('Jóváírás', '3')
  fireEvent.click(await confirmButton('Jóváírás'))
  await waitFor(() => expect(firstPages).toBe(2))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  if (during) fireEvent.click(screen.getByRole('button', { name: 'Több' }))
  await settle()
  refetch.release(page([3, 2], 'older'))
  await settle()
  const more = screen.queryByRole('button', { name: 'Több' })
  if (more) fireEvent.click(more)
  await settle()
}

it('"Több" during a refetch does not lose the new entry', async () => {
  await changeThenMore(true)
  expect(screen.queryByText('+3 · Event')).not.toBeNull()
})

it('"Több" after the refetch shows it', async () => {
  await changeThenMore(false)
  expect(screen.queryByText('+3 · Event')).not.toBeNull()
})
