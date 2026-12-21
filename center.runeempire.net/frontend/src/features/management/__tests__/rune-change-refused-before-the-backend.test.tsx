/**
 * Regression test. The bug it guards against:
 * a rune change that Cloudflare refused in front of the backend (its rate limit, its check that ran out: a 4xx without
 * the backend's code) was said to have maybe happened, and the text that tells what to do was lost.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import { UNKNOWN_OUTCOME } from '@/features/management/players/runeChange'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { toastMock } from '@/test/toastMock'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const STEVE = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: null,
  registered_at: null,
  registered_ip: null,
  last_login_at: null,
  last_ip: null,
  two_factor_enabled: false,
  locked: false,
  lock: null,
  protected: false,
  online: false,
  rank: null,
  shop_rank: null,
  runes: 1000,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

/** Credits 500 runes, answered with `reply` (`offline`: the network is gone by then); gives back what the popup and the error toast say. */
async function creditAnsweredWith(reply: Reply, offline = false) {
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: STEVE } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'POST /management/players/Steve/runes': () => reply,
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
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  const confirm = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' })
  if (offline) vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  fireEvent.click(confirm)
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  return {
    popup: within(popup).queryAllByRole('alert').map((line) => line.textContent),
    toasts: toastMock.error.mock.calls.map(([text]) => text as string),
  }
}

it("Cloudflare's rate limit is a refusal: its text says when to try again", async () => {
  const said = await creditAnsweredWith({ status: 429, data: 'error code: 1015', headers: { 'retry-after': '10' } })
  expect(said).toEqual({ popup: [], toasts: ['Túl sok kérés érkezett. Próbáld újra 10 másodperc múlva.'] })
})

it("Cloudflare's lapsed check is a refusal: its text says to reload", async () => {
  const said = await creditAnsweredWith({ status: 403, data: '<html>', headers: { 'cf-mitigated': 'challenge' } })
  expect(said).toEqual({ popup: [], toasts: ['A biztonsági ellenőrzés lejárt. Frissítsd az oldalt, aztán próbáld újra.'] })
})

it('a press that never left the device says so, as before', async () => {
  const said = await creditAnsweredWith({ status: 200, data: { data: STEVE } }, true)
  expect(said).toEqual({ popup: [], toasts: ['Nincs internetkapcsolat, így semmi nem ment el. Próbáld újra, ha visszajött.'] })
})

it.each([
  ['a proxy that lost the backend', { status: 502, data: '<html>' }],
  ['a success without its data', { status: 200, data: '<html>' }],
])('%s still leaves the outcome open', async (_case, reply) => {
  expect(await creditAnsweredWith(reply)).toEqual({ popup: [UNKNOWN_OUTCOME], toasts: [] })
})
