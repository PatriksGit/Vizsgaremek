/**
 * Regression test. The bug it guards against:
 * "UUID másolása" pressed again while it cannot copy must replace its error, like every other failure of the site
 * (lib/toastError: one error toast at a time), not pile a second one on it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { PlayerAccountCard } from '@/features/management/players/PlayerAccountCard'
import { installFakeBackend } from '@/test/fakeBackend'
import { STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'

afterEach(() => {
  toast.dismiss()
  cleanup()
})

const PLAYER = { ...STEVE, answeredAt: Date.now() }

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
        <PlayerAccountCard player={PLAYER} />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('repro: a copy that fails twice says it once', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    configurable: true,
  })
  show()
  fireEvent.click(screen.getByRole('button', { name: 'UUID másolása' }))
  await waitFor(() => expect(screen.getAllByText('A másolás nem sikerült.')).toHaveLength(1))
  fireEvent.click(screen.getByRole('button', { name: 'UUID másolása' }))
  await settle(50)
  expect(screen.getAllByText('A másolás nem sikerült.')).toHaveLength(1)
})

it('control: a 2FA switch-off that fails twice says it once', async () => {
  show()
  for (let press = 1; press <= 2; press += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click([...confirm.querySelectorAll('button')].find((button) => button.textContent === 'Kikapcsolás')!)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await settle(50)
  }
  expect(screen.getAllByText('Az adatbázis most nem érhető el.')).toHaveLength(1)
})
