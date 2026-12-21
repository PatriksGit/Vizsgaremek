/**
 * Regression test. The bug it guards against:
 * at the last page Következő (at the first one Előző) got the `disabled` attribute under the keyboard focus, and the
 * browser dropped the focus onto the page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementPlayersPage } from '@/features/management/players/ManagementPlayersPage'
import { installFakeBackend } from '@/test/fakeBackend'

/** Two pages of players: Player1 on the first, Player2 on the second; gives back the list requests' page numbers. */
async function openPage(address: string) {
  const asked: number[] = []
  installFakeBackend({
    'GET /management/players': ({ params }) => {
      const page = Number((params as { oldal?: number }).oldal ?? 1)
      asked.push(page)
      const row = { name: `Player${page}`, email: null, rank: null, two_factor_enabled: false, locked: false, online: false, last_login_at: null, registered_at: null }
      return { status: 200, data: { data: [row], meta: { page, per_page: 1, total: 2, ranks: [] } } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <ManagementPlayersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('link', { name: `Player${address.endsWith('2') ? 2 : 1}` })
  return asked
}

it.each([
  ['/management/jatekosok', 'Következő', 'Player2'],
  ['/management/jatekosok?oldal=2', 'Előző', 'Player1'],
])('from %s, %s keeps the focus at the end, and pressing it again does nothing', async (address, label, arrived) => {
  const asked = await openPage(address)
  const button = screen.getByRole('button', { name: label })
  fireEvent.click(button)
  await screen.findByRole('link', { name: arrived })

  // jsdom keeps the focus on a button that turns disabled, a browser does not: only a focusable one can hold it.
  button.focus()
  expect(document.activeElement).toBe(button)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(button)
  expect(asked).toHaveLength(2)
})

it('the other button takes the focus as before', async () => {
  await openPage('/management/jatekosok')
  const next = screen.getByRole('button', { name: 'Következő' })
  next.focus()
  expect(document.activeElement).toBe(next)
})
