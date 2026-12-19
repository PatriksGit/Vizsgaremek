/**
 * Regression test (review 2026-12-18, A2-4). The bug it guards against:
 * the previous filter's empty answer stands in for the next one: after "Szűrők törlése" over "Nincs találat" the
 * page says "Még nincs játékos" until the players arrive. The Napló shows skeletons there.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementPlayersPage } from '@/features/management/ManagementPlayersPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const ALEX = {
  name: 'Alex',
  email: 'al•••••@example.com',
  rank: null,
  two_factor_enabled: false,
  locked: false,
  online: false,
  last_login_at: null,
  registered_at: null,
}

/** The 2FA filter finds nobody, then "Szűrők törlése"; the unfiltered players answer only when released. */
async function clearFromNoMatch() {
  let release = () => {}
  const everyone = new Promise<Reply>((resolve) => {
    release = () => resolve({ status: 200, data: { data: [ALEX], meta: { page: 1, per_page: 25, total: 1, ranks: [] } } })
  })
  const calls = installFakeBackend({
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /management/players': (config) =>
      (config.params as Record<string, string>)['2fa']
        ? { status: 200, data: { data: [], meta: { page: 1, per_page: 25, total: 0, ranks: [] } } }
        : everyone,
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/jatekosok?2fa=be']}>
        <ManagementPlayersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('Nincs találat')
  fireEvent.click(screen.getByRole('button', { name: 'Szűrők törlése' }))
  await waitFor(() => expect(calls.filter((call) => call === 'GET /management/players')).toHaveLength(2))
  return release
}

it('clearing the filter never claims that there are no players', async () => {
  await clearFromNoMatch()
  expect(screen.queryByText('Még nincs játékos')).toBeNull()
})

it('the players show once they arrive', async () => {
  const release = await clearFromNoMatch()
  release()
  await screen.findByRole('link', { name: 'Alex' })
  expect(screen.queryByText('Még nincs játékos')).toBeNull()
})
