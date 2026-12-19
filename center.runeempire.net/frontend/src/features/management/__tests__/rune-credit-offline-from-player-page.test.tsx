/**
 * Regression test (review 2026-12-18, A2-1). The bug it guards against:
 * a rune credit confirmed while the connection is down is not refused: TanStack holds it and sends it by itself
 * when the connection is back, also after the manager left the page and asked for it again.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { queryClient as client } from '@/queryClient'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  client.clear()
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

/** The browser's Back and Forward. */
let go: (delta: number) => void = () => {}
function Navigator() {
  const navigate = useNavigate()
  useEffect(() => {
    go = (delta) => void navigate(delta)
  }, [navigate])
  return null
}

function renderPage(routes: Record<string, Handler>) {
  installFakeBackend({
    'GET /management/players/Steve': () => ok(STEVE),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    ...routes,
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/jatekosok', managementPlayerPage('Steve')]}>
        <Navigator />
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
          <Route path="management/jatekosok" element={<h1>Lista</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const loaded = () => screen.findByRole('heading', { level: 2, name: 'Fiók' })

/** The Rúna tile's number. */
const runes = () =>
  screen.getAllByText('Rúna').find((node) => node.tagName === 'SPAN' && node.parentElement?.tagName === 'DIV')?.parentElement?.textContent?.replace(/\D/g, '')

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

/** The browser's own events: what TanStack's onlineManager listens to. */
const connection = (type: 'offline' | 'online') => act(async () => void window.dispatchEvent(new Event(type)))
afterEach(() => connection('online'))

function backend() {
  let balance = 12500
  let offline = false
  renderPage({
    'GET /management/players/Steve': () => ok({ ...STEVE, runes: balance }),
    'POST /management/players/Steve/runes': (config) => {
      if (offline) throw new Error('Network Error')
      balance += (JSON.parse(String(config.data)) as { amount: number }).amount
      return ok({ ...STEVE, runes: balance })
    },
  })
  return { balance: () => balance, setOffline: (value: boolean) => (offline = value) }
}

it('a credit confirmed offline is never sent later by itself, also when asked twice', async () => {
  const server = backend()
  await loaded()
  server.setOffline(true)
  await connection('offline')

  // Asked, "Jóváírás…" never ends, so the manager goes back, returns and asks for it again.
  await askChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  await settle()
  act(() => go(-1))
  await screen.findByText('Lista')
  act(() => go(1))
  await loaded()
  await askChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  await settle()

  // Nobody touches anything: the connection comes back.
  server.setOffline(false)
  await connection('online')
  await settle()
  expect(server.balance()).toBe(12500)
})

it('with a connection the credit is sent once', async () => {
  const server = backend()
  await loaded()
  await askChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  await waitFor(() => expect(runes()).toBe('13000'))
  expect(server.balance()).toBe(13000)
})
