/**
 * Regression test (review 2026-12-18, A4-1). The bug it guards against:
 * a staff rune change pressed while the connection is down is held by TanStack Query (networkMode 'online',
 * the default) with no word on the screen, and goes out by itself when the connection returns -- also after the manager
 * has left the page. Only the rank purchase and the rune transfer asked for networkMode 'always'.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { queryClient } from '@/queryClient'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}))

const originalAdapter = http.defaults.adapter
let connected = true

function setConnection(up: boolean) {
  connected = up
  window.dispatchEvent(new Event(up ? 'online' : 'offline'))
}

beforeAll(stubBrowserApis)
afterEach(() => {
  act(() => setConnection(true))
  cleanup()
  queryClient.clear()
  http.defaults.adapter = originalAdapter
})

const STEVE: ManagementPlayerResponse = {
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

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

/** Jóváírás of 500 runes on the open player page; `beforeConfirm` runs with the confirm on screen. */
async function credit(beforeConfirm: () => void = () => {}) {
  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  const confirm = await screen.findByRole('alertdialog')
  beforeConfirm()
  fireEvent.click(within(confirm).getByRole('button', { name: 'Jóváírás' }))
  await settle()
}

/** The manager credits 500 runes; returns what reached the server and the router. */
async function pressCredit({ offline }: { offline: boolean }) {
  const credits: unknown[] = []
  installFakeBackend({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: STEVE } }),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) => {
      if (!connected) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
      credits.push(JSON.parse(config.data as string))
      return { status: 200, data: { data: { ...STEVE, runes: 13000 } } }
    },
  })
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>MÁSIK OLDAL</p> },
      { path: 'management/jatekosok/:name', element: <ManagementPlayerPage /> },
    ],
    { initialEntries: ['/', managementPlayerPage('Steve')] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  await credit(() => offline && act(() => setConnection(false)))
  return { credits, router }
}

it('a credit pressed offline is not sent by itself once the connection returns', async () => {
  const { credits, router } = await pressCredit({ offline: true })
  expect(credits).toEqual([])

  // The manager gives up and goes back (the browser's Back); later the connection returns.
  await act(() => router.navigate(-1))
  await screen.findByText('MÁSIK OLDAL')
  act(() => setConnection(true))
  await settle()

  expect(credits).toEqual([])
})

it('a credit given up offline and asked again is not sent twice', async () => {
  const { credits, router } = await pressCredit({ offline: true })
  await act(() => router.navigate(-1))
  await screen.findByText('MÁSIK OLDAL')
  await act(() => router.navigate(1))
  await credit()

  act(() => setConnection(true))
  await settle()
  expect(credits.length).toBeLessThan(2)
})

it('a credit pressed offline says at once that it may not have happened', async () => {
  await pressCredit({ offline: true })
  expect(screen.queryByText(/Nem biztos, hogy a módosítás megtörtént/)).not.toBeNull()
})

it('a credit pressed online is sent once, at the press', async () => {
  const { credits, router } = await pressCredit({ offline: false })
  expect(credits).toEqual([{ change: 'credit', amount: 500, reason: 'Event' }])

  await act(() => router.navigate(-1))
  await settle()
  expect(credits).toHaveLength(1)
})
