/**
 * Regression test. The bug it guards against: a rank LuckPerms could not give (null) is the dash in the players table,
 * but the phone and tablet card showed nothing, the same as for the default group: a manager read as a plain player.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementPlayersPage } from '@/features/management/players/ManagementPlayersPage'
import { installFakeBackend } from '@/test/fakeBackend'
import { matchOnly, PHONE } from '@/test/media'

const row = (name: string, rank: { group: string; name: string; color: null } | null) => ({
  name,
  email: 'al•••••@example.com',
  rank,
  two_factor_enabled: false,
  locked: false,
  online: false,
  last_login_at: null,
  registered_at: null,
})

async function renderPlayers() {
  installFakeBackend({
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /management/players': () => ({
      status: 200,
      data: {
        data: [row('Unread', null), row('Plain', { group: 'default', name: 'Játékos', color: null })],
        meta: { page: 1, per_page: 25, total: 2, ranks: [] },
      },
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/jatekosok']}>
        <ManagementPlayersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('link', { name: 'Unread' })
}

const UNREAD = /most nem érhető el/

it('the phone card says that a rank could not be read, and only then', async () => {
  const restore = matchOnly(PHONE)
  try {
    await renderPlayers()
    expect(within(screen.getByRole('link', { name: 'Unread' }).closest('li')!).queryByText(UNREAD)).toBeTruthy()
    expect(within(screen.getByRole('link', { name: 'Plain' }).closest('li')!).queryByText(UNREAD)).toBeNull()
  } finally {
    restore()
  }
})

it('the table says it too', async () => {
  await renderPlayers()
  expect(within(screen.getByRole('link', { name: 'Unread' }).closest('tr')!).queryByText(UNREAD)).toBeTruthy()
  expect(within(screen.getByRole('link', { name: 'Plain' }).closest('tr')!).queryByText(UNREAD)).toBeNull()
})
