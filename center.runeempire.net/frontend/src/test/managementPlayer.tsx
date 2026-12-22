/**
 * The Management player page for tests that act through it: Steve, the page over a faked backend, and the way to the rune
 * change's confirm.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { managementPlayerPage } from '@/config/nav'
import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/players/playersApi'
import { installFakeBackend, type Handler, type Reply } from '@/test/fakeBackend'

/** An unlocked player with 2FA on and 12 500 runes, as the backend sends it. */
export const STEVE: ManagementPlayerResponse = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '5.6.7.8',
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  runes: 12500,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

/** The backend's answer with this player. */
export const ok = (player: ManagementPlayerResponse): Reply => ({ status: 200, data: { data: player } })

/** What a player's page asks besides the player: an empty Napló and no shop ranks. */
export const PLAYER_PAGE_ROUTES: Record<string, Handler> = {
  'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
  'GET /ranks': () => ({ status: 200, data: { data: [] } }),
}

/**
 * Steve's page, opened from the players' list ("Lista"); `routes` over the faked answers, `client` for the app's own one. The browser's
 * Back is `router.navigate(-1)`, which an open popup cannot lock.
 */
export function renderPlayerPage(
  routes: Record<string, Handler> = {},
  { client = new QueryClient({ defaultOptions: { queries: { retry: false } } }) }: { client?: QueryClient } = {},
) {
  const calls = installFakeBackend({ 'GET /management/players/Steve': () => ok(STEVE), ...PLAYER_PAGE_ROUTES, ...routes })
  const router = createMemoryRouter(
    [
      { path: 'management/jatekosok/:name', element: <ManagementPlayerPage /> },
      { path: 'management/jatekosok', element: <h1>Lista</h1> },
    ],
    { initialEntries: ['/management/jatekosok', managementPlayerPage('Steve')] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { calls, client, router }
}

export const playerLoaded = () => screen.findByRole('heading', { level: 2, name: 'Fiók' })

/** Opens the rune popup with the pen and gives it back. */
export async function openRunePopup() {
  await playerLoaded()
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  return screen.findByRole('dialog', { name: 'Rúna módosítása' })
}

/** The rune popup filled in and "Tovább" pressed; gives back the popup. */
export async function askRuneChange(direction: 'Jóváírás' | 'Levonás' = 'Jóváírás', amount = '500') {
  const popup = await openRunePopup()
  fireEvent.click(within(popup).getByRole('radio', { name: direction }))
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: amount } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  return popup
}

/** The open confirm's button. */
export const confirmButton = async (name: string) => within(await screen.findByRole('alertdialog')).getByRole('button', { name })

/** Credits Steve 500 runes, up to the confirm's press; gives back the popup. */
export async function creditRunes() {
  const popup = await askRuneChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  return popup
}

/** An answer the test lets go when it wants to. */
export function held() {
  let release: (reply: Reply) => void = () => {}
  const reply = new Promise<Reply>((resolve) => {
    release = resolve
  })
  return { reply, release }
}
