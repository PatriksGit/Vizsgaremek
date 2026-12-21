/**
 * Regression test. The bug it guards against:
 * the answer came quickly, and while the confirm was still closing its button could be pressed again: a slow double
 * click credited the runes twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import { installFakeBackend } from '@/test/fakeBackend'

// jsdom plays no animations; one that never ends keeps the closing popup on screen, as a browser does for a moment.
beforeAll(() => {
  Element.prototype.getAnimations = () => [{ finished: new Promise(() => {}) } as unknown as Animation]
})
afterAll(() => {
  Reflect.deleteProperty(Element.prototype, 'getAnimations')
})

const STEVE = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '5.6.7.8',
  two_factor_enabled: false,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  runes: 1000,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

/** Opens the confirm of a 500-rune credit on the player's page; gives back the confirm and the stored balance. */
async function askCredit() {
  let runes = STEVE.runes
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: { ...STEVE, runes } } }),
    'POST /management/players/Steve/runes': () => {
      runes += 500
      return { status: 200, data: { data: { ...STEVE, runes } } }
    },
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/jatekosok/Steve']}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Rúna módosítása' }))
  fireEvent.change(await screen.findByLabelText('Összeg'), { target: { value: '500' } })
  fireEvent.change(screen.getByLabelText('Indok'), { target: { value: 'Esemény' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tovább' }))
  return { confirm: await screen.findByRole('alertdialog'), balance: () => runes }
}

const press = (confirm: HTMLElement) => fireEvent.click(within(confirm).getByText('Jóváírás'))
const settle = () => act(() => new Promise((done) => setTimeout(done, 50)))

it('a second press on the closing confirm does not credit again', async () => {
  const { confirm, balance } = await askCredit()
  press(confirm)
  await waitFor(() => expect(confirm.hasAttribute('data-closed')).toBe(true))
  press(confirm)
  await settle()
  expect(balance()).toBe(1500)
})

it('one press credits once', async () => {
  const { confirm, balance } = await askCredit()
  press(confirm)
  await waitFor(() => expect(confirm.hasAttribute('data-closed')).toBe(true))
  await settle()
  expect(balance()).toBe(1500)
})
