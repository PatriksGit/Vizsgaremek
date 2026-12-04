/**
 * Regression test from the frontend review of 2026-12-04 (A5-1 path 2); the bug it guards against:
 * (Back/Forward to the same unknown name within gcTime): the cached 404 query is asked again on mount,
 * its error cleared while isFetched stays true, so the page shows that name's dashboard full of dashes first.
 * Original note -- an unknown player's profile ("Nincs ilyen játékos") turns into the loading dashboard of that name every
 * time the tab gets the focus back: the 404 query has no data, so TanStack refetches it on focus and clears its error
 * while it asks again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { PlayerProfilePage } from '@/features/players/PlayerProfilePage'
import { ApiError } from '@/lib/api'
import { stubBrowserApis } from '@/test/fakeBackend'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, http: { get: getMock } }
})
vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const notFound = () => new ApiError(404, 'Nincs ilyen játékos.', {}, { code: 'players.not_found' })

/** Every answer after the first waits until the test lets it go, so the page is read while the refetch is on its way. */
function serve(first: () => Promise<unknown>) {
  let answered = false
  getMock.mockImplementation((url: string) => {
    if (url === '/discord-widget') return Promise.reject(new Error('down'))
    if (url === '/players/PatrikT/friends') return Promise.resolve({ data: { data: [] } })
    if (url !== '/players/PatrikT/stats') return Promise.reject(new Error(`unexpected GET ${url}`))
    if (answered) return new Promise(() => {})
    answered = true
    return first()
  })
}

function renderProfile(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/jatekosok/PatrikT']}>
        <Routes>
          <Route path="jatekosok/:name" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  stubBrowserApis()
  getMock.mockReset()
})

afterEach(cleanup)

it('repro: Back to a missing player shows "Nincs ilyen játékos" at once', async () => {
  const client = new QueryClient()
  serve(() => Promise.reject(notFound()))
  const first = renderProfile(client)
  expect(await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
  // The player leaves the page and comes back to it (Back), the 404 still in the cache.
  first.unmount()
  renderProfile(client)
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

  // Harm: while it is asked again, a player who does not exist has a dashboard of dashes ("most nem érhető el").
  expect(screen.queryAllByText('(most nem érhető el)', { exact: false })).toHaveLength(0)
  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
})

it('control: the same path without the trigger', async () => {
  const client = new QueryClient()
  serve(() => Promise.reject(notFound()))
  renderProfile(client)
  // The first visit: skeletons until the 404, then the not-found page; no dash claims an outage.
  expect(screen.queryAllByText('(most nem érhető el)', { exact: false })).toHaveLength(0)
  expect(await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
})
