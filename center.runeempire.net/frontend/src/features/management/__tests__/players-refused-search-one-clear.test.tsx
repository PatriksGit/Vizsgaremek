/**
 * Regression test. The bug it guards against: over an empty list only its own message offers "Szűrők törlése", but a
 * search the browser refuses (an accent) kept the icon button beside the filters too: the previous search's answer, still
 * there as a placeholder, said there were players.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementPlayersPage } from '@/features/management/players/ManagementPlayersPage'
import { installFakeBackend } from '@/test/fakeBackend'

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

function Address() {
  return <output data-testid="address">{useLocation().search}</output>
}

/** The buttons named "Szűrők törlése" once `text` is searched for. */
async function clearButtonsAfterSearch(text: string) {
  installFakeBackend({
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /management/players': (config) => {
      const rows = config.params?.q === 'nobody' ? [] : [ALEX]
      return { status: 200, data: { data: rows, meta: { page: 1, per_page: 25, total: rows.length, ranks: [] } } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/jatekosok']}>
        <ManagementPlayersPage />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('link', { name: 'Alex' })
  fireEvent.change(screen.getByRole('searchbox', { name: 'Keresés' }), { target: { value: text } })
  await waitFor(() => expect(screen.getByTestId('address').textContent).not.toBe(''))
  await screen.findByText('Nincs találat')
  return screen.getAllByRole('button', { name: 'Szűrők törlése' })
}

it('a refused search has one Szűrők törlése', async () => {
  expect(await clearButtonsAfterSearch('álex')).toHaveLength(1)
})

it('so does a search that finds nobody', async () => {
  expect(await clearButtonsAfterSearch('nobody')).toHaveLength(1)
})
