/**
 * Regression test (review 2026-12-18, second round, A12-2). The bug it guards against:
 * the manager confirms a staff action and goes Back (the browser's own button) before the answer. A change that
 * failed, or whose outcome is not known, says nothing at all: the manager believes it was done.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const STEVE = {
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

/** Stands for the browser's own Back button, which the open dialog cannot lock. */
function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>Böngésző: vissza</button>
}

async function confirmRunes() {
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
}

async function confirmEmail() {
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  fireEvent.change(screen.getByLabelText('Új e-mail cím'), { target: { value: 'uj@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Átírás' }))
}

async function confirmTwoFactor() {
  fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Kikapcsolás' }))
}

const ACTIONS = [
  { name: 'runes', call: 'POST /management/players/Steve/runes', confirm: confirmRunes },
  { name: 'e-mail', call: 'PUT /management/players/Steve/email', confirm: confirmEmail },
  { name: '2FA', call: 'DELETE /management/players/Steve/two-factor', confirm: confirmTwoFactor },
]

/** The action is refused (503) after the manager went Back, or while they stayed. Gives what they were told. */
async function failed({ call, confirm }: (typeof ACTIONS)[number], back: boolean) {
  let release: () => void = () => {}
  const calls = installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: STEVE } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    [call]: () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve({ status: 503, data: { message: 'Az adatbázis most nem érhető el.', code: 'database_down' } })
      }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/jatekosok', '/management/jatekosok/Steve']}>
        <BrowserBack />
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
          <Route path="management/jatekosok" element={<h1>Játékosok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  await confirm()
  await waitFor(() => expect(calls).toContain(call))
  if (back) {
    fireEvent.click(screen.getByText('Böngésző: vissza'))
    await screen.findByRole('heading', { name: 'Játékosok listája' })
  }
  await act(async () => release())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  const alerts = screen.queryAllByRole('alert', { hidden: true }).map((line) => line.textContent)
  return [...toastMock.error.mock.calls.map(([message]) => message as string), ...alerts].filter(Boolean)
}

it.each(ACTIONS)('a failed $name change after Back is said', async (action) => {
  expect(await failed(action, true)).not.toEqual([])
})

it.each(ACTIONS)('a failed $name change is said on the page', async (action) => {
  expect(await failed(action, false)).not.toEqual([])
})
