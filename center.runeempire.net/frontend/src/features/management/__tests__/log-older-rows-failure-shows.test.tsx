/**
 * Regression test from the frontend review of 2026-12-04 (A1-4); the bug it guards against:
 * "Régebbiek betöltése" whose request fails (a 429 from throttle:management-actions, a timeout, a 5xx)
 * shows nothing: the button comes back as it was, no line says why the older rows did not come. ManagementLog shows
 * a failure only while it has no rows at all (`!actions`). The same holds for Előzmények' "Több" (PlayerHistoryCard).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementLogPage } from '@/features/management/ManagementLogPage'
import type { ManagementAction } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const action = (id: number): ManagementAction => ({
  id,
  action: 'email_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: `Player${id}`, type: 'player' },
  old_value: 'old@example.com',
  new_value: 'new@example.com',
  created_at: '2026-11-26T09:00:00Z',
})

function renderLog(older: Reply) {
  let olderAsked = false
  installFakeBackend({
    'GET /management/actions': (config: InternalAxiosRequestConfig) => {
      if (config.params?.cursor !== 'next-1') {
        return { status: 200, data: { data: [action(3), action(2)], meta: { next_cursor: 'next-1' } } }
      }
      olderAsked = true
      return older
    },
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/naplo']}>
        <ManagementLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return () => olderAsked
}

it('repro: a failed "Régebbiek betöltése" says why', async () => {
  const olderAsked = renderLog({ status: 429, data: { message: 'Túl sok próbálkozás, próbáld újra később.', code: 'too_many_requests' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Régebbiek betöltése' }))
  await waitFor(() => expect(olderAsked()).toBe(true))
  await waitFor(() => expect((screen.getByRole('button', { name: 'Régebbiek betöltése' }) as HTMLButtonElement).disabled).toBe(false))
  // The manager must be told why the older rows did not come.
  expect(screen.queryByText('Túl sok próbálkozás, próbáld újra később.')).not.toBeNull()
})

it('control: the same path without the trigger', async () => {
  renderLog({ status: 200, data: { data: [action(1)], meta: { next_cursor: null } } })
  fireEvent.click(await screen.findByRole('button', { name: 'Régebbiek betöltése' }))
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
})
