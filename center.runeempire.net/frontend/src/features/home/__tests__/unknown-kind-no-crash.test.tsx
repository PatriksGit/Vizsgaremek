/**
 * Review 2026-12-20 B4-1: a kind the frontend does not know yet (a later backend: a LiteBans warning as a punishment, a
 * new streak day state) must not take the page down. The rune log and the staff log already read an unknown kind as the
 * plain one ("A kind a later backend sends reads as the plain one, never a crash", MovementRow); the punishment card and
 * the streak looked the kind up without a fallback, so the whole overview became "Valami hiba történt".
 *
 * Kiváltó: /me/stats with punishment.kind 'warn' (repro) or a streak day 'frozen' (repro2). Control: the known kinds.
 * Entered at the overview under a root route with App.tsx's errorElement.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ErrorPage } from '@/components/ErrorPage'
import { HomePage } from '@/features/home/HomePage'
import { stubBrowserApis } from '@/test/fakeBackend'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, http: { get: getMock } }
})
vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const account = { uuid: '00000000-0000-0000-0000-0000000000b4', username: 'kinds', display_name: 'Kinds', registered_at: '2026-01-01T10:00:00Z' }

const stats = (more: Record<string, unknown>) => ({
  runes: 100,
  playtime: { total_seconds: 0, week: [0, 0, 0, 0, 0, 0, 0] },
  streak: { current: 1, best: 1, week: ['done', 'done', 'done', 'done', 'done', 'done', 'pending'] },
  rank: { group: 'default', name: 'Játékos', expires_at: null, color: null },
  punishment: null,
  unavailable: [],
  ...more,
})

const punishment = (kind: string) => ({ kind, until: null, issued_at: '2026-12-01T10:00:00Z', issued_by: 'Runamester', reason: 'Káromkodás' })

function serve(more: Record<string, unknown>) {
  getMock.mockImplementation(async (url: string) => {
    if (url === '/auth/me') return { data: { data: account } }
    if (url === '/me/stats') return { data: { data: stats(more) }, headers: {} }
    if (url === '/me/friends') return { data: { data: [] } }
    if (url === '/discord-widget') return { data: { data: { presence_count: 0, instant_invite: null, members: [] } } }
    throw new Error(`unexpected GET ${url}`)
  })
}

/** Until the stats answered: the overview with its streak record, or the error page that replaced it. */
const settled = () =>
  waitFor(() => expect(screen.queryByText('Valami hiba történt') ?? screen.queryByText('Rekord: 1 nap')).toBeTruthy())

function renderOverview() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/', element: <HomePage />, errorElement: <ErrorPage /> }])
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  stubBrowserApis()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('repro: an unknown punishment kind still shows the overview and the punishment', async () => {
  serve({ punishment: punishment('warn') })
  renderOverview()
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByText('Büntetésed')).toBeTruthy()
  expect(screen.queryByText('Nincsen')).toBeNull()
})

it('repro2: an unknown streak day still shows the overview', async () => {
  serve({ streak: { current: 1, best: 1, week: ['done', 'frozen', 'done', 'done', 'done', 'done', 'pending'] } })
  renderOverview()
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByRole('list', { name: 'Napi sorozat ezen a héten' })).toBeTruthy()
})

it('control: a known punishment and streak show as before', async () => {
  serve({ punishment: punishment('mute') })
  renderOverview()
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByText('Büntetésed')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Végleges/ })).toBeTruthy()
})
