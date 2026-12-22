/**
 * A kind the frontend does not know yet (a later backend: a LiteBans warning as a punishment, a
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
import type { MyStats } from '@/features/home/api'
import { HomePage } from '@/features/home/HomePage'
import { quietStats, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const punishment = (kind: string) => ({ kind, until: null, issued_at: '2026-12-01T10:00:00Z', issued_by: 'Runamester', reason: 'Káromkodás' }) as MyStats['punishment']

/** Until the stats answered: the overview with its streak record, or the error page that replaced it. */
const settled = () =>
  waitFor(() => expect(screen.queryByText('Valami hiba történt') ?? screen.queryByText('Rekord: 1 nap')).toBeTruthy())

/** The overview with these stats, under App.tsx's errorElement. */
function renderOverview(change: Partial<MyStats>) {
  serve({ '/me/stats': quietStats({ streak: { current: 1, best: 1, week: ['done', 'done', 'done', 'done', 'done', 'done', 'pending'] }, ...change }) })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/', element: <HomePage />, errorElement: <ErrorPage /> }])
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('repro: an unknown punishment kind still shows the overview and the punishment', async () => {
  renderOverview({ punishment: punishment('warn') })
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByText('Büntetésed')).toBeTruthy()
  expect(screen.queryByText('Nincsen')).toBeNull()
})

it('repro2: an unknown streak day still shows the overview', async () => {
  renderOverview({ streak: { current: 1, best: 1, week: ['done', 'frozen' as 'done', 'done', 'done', 'done', 'done', 'pending'] } })
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByRole('list', { name: 'Napi sorozat ezen a héten' })).toBeTruthy()
})

it('control: a known punishment and streak show as before', async () => {
  renderOverview({ punishment: punishment('mute') })
  await settled()
  expect(screen.queryByText('Valami hiba történt')).toBeNull()
  expect(screen.getByText('Büntetésed')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Végleges/ })).toBeTruthy()
})
