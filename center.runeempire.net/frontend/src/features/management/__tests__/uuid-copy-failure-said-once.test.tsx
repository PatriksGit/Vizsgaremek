/**
 * Regression test (review 2026-12-19, A22-2). The bug it guards against:
 * "UUID másolása" pressed again while it cannot copy must replace its error, like every other failure of the site
 * (lib/toastError: one error toast at a time), not pile a second one on it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { PlayerAccountCard } from '@/features/management/PlayerAccountCard'
import type { ManagementPlayer } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  toast.dismiss()
  cleanup()
  http.defaults.adapter = originalAdapter
})

const STEVE: ManagementPlayer = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: null,
  last_ip: null,
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  runes: 0,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
  answeredAt: Date.now(),
}

function show() {
  installFakeBackend({
    'DELETE /management/players/Steve/two-factor': () => ({
      status: 503,
      data: { message: 'Az adatbázis most nem érhető el.', code: 'database_down' },
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PlayerAccountCard player={STEVE} />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

it('repro: a copy that fails twice says it once', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    configurable: true,
  })
  show()
  fireEvent.click(screen.getByRole('button', { name: 'UUID másolása' }))
  await waitFor(() => expect(screen.getAllByText('A másolás nem sikerült.')).toHaveLength(1))
  fireEvent.click(screen.getByRole('button', { name: 'UUID másolása' }))
  await settle()
  expect(screen.getAllByText('A másolás nem sikerült.')).toHaveLength(1)
})

it('control: a 2FA switch-off that fails twice says it once', async () => {
  show()
  for (let press = 1; press <= 2; press += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click([...confirm.querySelectorAll('button')].find((button) => button.textContent === 'Kikapcsolás')!)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await settle()
  }
  expect(screen.getAllByText('Az adatbázis most nem érhető el.')).toHaveLength(1)
})
