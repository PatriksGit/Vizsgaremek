/**
 * Regression test (review 2026-12-18, second round, A12-3). The bug it guards against:
 * the e-mail form keeps the last refusal under the field while the manager types another address, so a good
 * address stands in a red field that says it is taken (the rune popup's fields clear on an edit).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { PlayerAccountCard } from '@/features/management/PlayerAccountCard'
import type { ManagementPlayer } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const TAKEN = 'Ez az e-mail cím már foglalt.'
const STEVE = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: null,
  last_login_at: null,
  two_factor_enabled: false,
  protected: false,
  answeredAt: Date.parse('2026-12-18T12:00:00Z'),
} as ManagementPlayer

async function refusedThenTyped(next: string | null) {
  installFakeBackend({
    'PUT /management/players/Steve/email': () => ({
      status: 422,
      data: { message: TAKEN, code: 'validation_failed', errors: { email: [TAKEN] } },
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PlayerAccountCard player={STEVE} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  const field = screen.getByLabelText('Új e-mail cím')
  fireEvent.change(field, { target: { value: 'foglalt@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Átírás' }))
  await screen.findByText(TAKEN)
  if (next) fireEvent.change(field, { target: { value: next } })
  return field
}

it('another address typed is no longer called taken', async () => {
  const field = await refusedThenTyped('szabad@example.com')
  expect(screen.queryByText(TAKEN)).toBeNull()
  expect(field.getAttribute('aria-invalid')).toBe('false')
})

it('the refused address is called taken', async () => {
  const field = await refusedThenTyped(null)
  expect(screen.queryByText(TAKEN)).not.toBeNull()
  expect(field.getAttribute('aria-invalid')).toBe('true')
})
