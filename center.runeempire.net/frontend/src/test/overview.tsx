import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

import type { Account } from '@/features/auth/api'
import type { MyStats } from '@/features/home/api'
import { HomePage } from '@/features/home/HomePage'
import { PlayerProfilePage } from '@/features/players/PlayerProfilePage'
import { PlayersPage } from '@/features/players/PlayersPage'

import { getMock } from './getMock'

/*
 * The overview, the player search and a profile with the API faked: a test names only the answers it is about. It mocks
 * SkinViewer3D itself (vi.mock works only in the test's own file).
 */

const account = { uuid: 'u-tester', username: 'tester', display_name: 'Tester', registered_at: '2026-01-01T10:00:00Z' } as Account

/** The numbers of a player with nothing yet, except what `change` says. */
export const quietStats = (change: Partial<MyStats> = {}): MyStats => ({
  runes: 0,
  playtime: { total_seconds: 0, week: [0, 0, 0, 0, 0, 0, 0] },
  streak: { current: 0, best: 0, week: ['missed', 'missed', 'missed', 'missed', 'missed', 'missed', 'pending'] },
  rank: { group: 'default', name: 'Játékos', expires_at: null, color: null },
  punishment: null,
  unavailable: [],
  ...change,
})

/**
 * What each address answers: a value, or a function called for every request (it may throw or never resolve). Unnamed, the
 * account and its stats are a quiet player's, friends are none, and anything else fails.
 */
export function serve(answers: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const all: Record<string, unknown> = { '/auth/me': account, '/me/stats': quietStats(), ...answers }
  getMock.mockImplementation(async (url: string) => {
    if (!(url in all) && !url.endsWith('/friends')) throw new Error(`unexpected GET ${url}`)
    const given = all[url] ?? []
    return { data: { data: typeof given === 'function' ? await given() : given }, headers }
  })
}

/** How often an address was asked. */
export const timesAsked = (url: string) => getMock.mock.calls.filter(([asked]) => asked === url).length

/** The three pages at their own addresses, opened at `path`. */
export function renderAt(path: string, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="jatekosok" element={<PlayersPage />} />
          <Route path="jatekosok/:name" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
