/**
 * Regression test (review 2026-12-18, A2-5). The bug it guards against:
 * the confirm counts its "Egyenleg" line from the balance on the page, not from the one the question was asked
 * with: when the refetch on focus brings the credited balance before the POST answers, it shows a change twice as large.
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

const balanceLine = () => screen.getByRole('alertdialog').textContent?.match(/Egyenleg: (.*) rúna/)?.[1].replace(/\s/g, '')

async function sendThenRefetch(focus: boolean) {
  let balance = 12500
  let asks = 0
  renderPage({
    'GET /management/players/Steve': () => {
      asks++
      return ok({ ...STEVE, runes: balance })
    },
    'POST /management/players/Steve/runes': () => {
      balance = 13000
      return held().reply
    },
  })
  await loaded()
  await askChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  await waitFor(() => expect(balance).toBe(13000))
  if (focus) {
    act(() => void window.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(asks).toBe(2))
  }
  await settle()
}

it('the confirm keeps the balance it asked with', async () => {
  await sendThenRefetch(true)
  expect(balanceLine()).toBe('12500→13000')
})

it('without a refetch it shows the same', async () => {
  await sendThenRefetch(false)
  expect(balanceLine()).toBe('12500→13000')
})
