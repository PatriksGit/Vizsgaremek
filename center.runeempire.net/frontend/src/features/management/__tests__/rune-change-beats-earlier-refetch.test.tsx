/**
 * Regression test (review 2026-12-18, A2-2). The bug it guards against:
 * a player GET that left before the rune change (the refetch on the window's focus) answers after it, and the
 * old balance replaces the new one on the tile, under the "Rúnák módosítva." toast.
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

/** One change; `late`: the focus refetch's answer, read before the change, comes after the change's own answer. */
async function change(late: boolean) {
  const old = held()
  let asks = 0
  const { client } = renderPage({
    'GET /management/players/Steve': () => (++asks === 2 ? old.reply : ok(asks === 1 ? STEVE : { ...STEVE, runes: 13000 })),
    'POST /management/players/Steve/runes': () => ok({ ...STEVE, runes: 13000 }),
  })
  await loaded()
  await askChange()
  const confirm = await confirmButton('Jóváírás')
  // The manager comes back to the tab (the reason was copied from elsewhere): the page asks the player again.
  act(() => void window.dispatchEvent(new Event('visibilitychange')))
  await waitFor(() => expect(asks).toBe(2))
  if (!late) old.release(ok(STEVE))
  if (!late) await settle()
  fireEvent.click(confirm)
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
  if (late) old.release(ok(STEVE))
  await settle()
  const shown = runes()
  cleanup()
  client.clear()
  toastMock.success.mockClear()
  return shown
}

it('a player asked before the change does not bring the old balance back', async () => {
  const shown: (string | undefined)[] = []
  for (let round = 0; round < 10; round++) shown.push(await change(true))
  expect(shown).toEqual(Array(10).fill('13000'))
})

it('the same player answered before the change', async () => {
  expect(await change(false)).toBe('13000')
})
