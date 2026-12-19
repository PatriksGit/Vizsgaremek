/**
 * Regression test (review 2026-12-18, second round, A16-2). The bug it guards against:
 * a profile opened while the backend was down for a moment, left, and opened again: the backend answers by then,
 * but nothing is asked, so the page shows only dashes for a minute more; each new visit starts that minute again.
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

const stats = {
  name: 'PatrikT',
  registered_at: '2026-01-01T10:00:00Z',
  runes: 1234,
  playtime: { total_seconds: 7200, week: [0, 0, 0, 0, 0, 0, 0] },
  streak: { current: 3, best: 5, week: ['done', 'done', 'pending', 'future', 'future', 'future', 'future'] },
  rank: { group: 'default', name: 'Játékos', expires_at: null, color: null },
  punishment: null,
  unavailable: [],
}

let down = false

beforeEach(() => {
  stubBrowserApis()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  getMock.mockReset()
  getMock.mockImplementation((url: string) => {
    if (url === '/discord-widget') return Promise.reject(new Error('down'))
    if (down) return Promise.reject(new ApiError(503, 'A szerver most nem érhető el, próbáld újra később.'))
    if (url === '/players/PatrikT/friends') return Promise.resolve({ data: { data: [] } })
    if (url === '/players/PatrikT/stats') return Promise.resolve({ data: { data: stats } })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** One visit of the profile, `seconds` long. */
async function visit(client: QueryClient, seconds: number) {
  const page = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/jatekosok/PatrikT']}>
        <Routes>
          <Route path="jatekosok/:name" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
  return page
}

const dashes = () => screen.queryAllByText('(most nem érhető el)', { exact: false }).length

it('opened again after a short outage, the profile shows the numbers', { timeout: 15_000 }, async () => {
  const client = new QueryClient()
  down = true
  const first = await visit(client, 5)
  expect(dashes()).toBeGreaterThan(0)
  first.unmount()

  down = false
  const second = await visit(client, 40)
  second.unmount()
  await visit(client, 40)

  // Two visits, 80 seconds with a working backend.
  expect({ dashes: dashes(), runes: screen.queryByText(/1234|1\s234/) !== null }).toEqual({ dashes: 0, runes: true })
})

it('opened again after a good visit, the profile shows the numbers', { timeout: 15_000 }, async () => {
  const client = new QueryClient()
  down = false
  const first = await visit(client, 5)
  expect(dashes()).toBe(0)
  first.unmount()

  const second = await visit(client, 40)
  second.unmount()
  await visit(client, 40)

  expect({ dashes: dashes(), runes: screen.queryByText(/1234|1\s234/) !== null }).toEqual({ dashes: 0, runes: true })
})
