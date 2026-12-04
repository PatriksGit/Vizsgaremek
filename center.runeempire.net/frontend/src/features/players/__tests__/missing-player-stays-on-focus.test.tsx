/**
 * Regression test from the frontend review of 2026-12-04 (A5-1); the bug it guards against:
 * an unknown player's profile ("Nincs ilyen játékos") turns into the loading dashboard of that name every
 * time the tab gets the focus back: the 404 query has no data, so TanStack refetches it on focus and clears its error
 * while it asks again.
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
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

const profile = {
  name: 'PatrikT',
  registered_at: '2026-10-01T09:30:00+00:00',
  runes: 1250,
  playtime: { total_seconds: 7200, week: [0, 0, 0, 0, 0, 0, 0] },
  streak: { current: 0, best: 0, week: ['missed', 'missed', 'missed', 'missed', 'missed', 'missed', 'pending'] },
  rank: { group: 'default', name: 'Játékos', expires_at: null, color: null },
  punishment: null,
  unavailable: [],
}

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

function renderProfile() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/jatekosok/PatrikT']}>
        <Routes>
          <Route path="jatekosok/:name" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const statsAsked = () => getMock.mock.calls.filter(([url]) => url === '/players/PatrikT/stats').length

/** The player comes back to the tab; a refetch it starts is held (see serve), so the page is read while it is on its way. */
async function refocus() {
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    // TanStack reaches the queries after an await (resumePausedMutations): let that chain run.
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
}

beforeEach(() => {
  stubBrowserApis()
  getMock.mockReset()
})

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

it('repro: the missing player page stays when the tab gets the focus back', async () => {
  serve(() => Promise.reject(notFound()))
  renderProfile()
  expect(await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()

  await refocus()

  // Harm: while the 404 is asked again, the not-found page is gone: the dashboard of a player who does not exist stands
  // in its place, every number a dash ("most nem érhető el").
  expect(screen.queryByText('Rúnái')).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
})

it('control: the same path without the trigger', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  serve(() => Promise.resolve({ data: { data: profile } }))
  renderProfile()
  expect(await screen.findByText('1250')).toBeTruthy()

  // A minute later the numbers are stale, so the focus asks again, like the 404 above.
  vi.setSystemTime(Date.now() + 61_000)
  await refocus()

  // An existing player's numbers stay on screen while they are asked again.
  expect(statsAsked()).toBe(2)
  expect(screen.getByText('1250')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeNull()
})
