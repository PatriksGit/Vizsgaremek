/**
 * Regression test (review 2026-12-19, A24-9). The bug it guards against:
 * a 200 whose body is not the API's (empty, or a proxy's HTML page) takes the whole Napló page down, where the same
 * answer to the player's numbers only leaves that part without data.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

const ACCOUNT = { uuid: 'u', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const STATS: Reply = {
  status: 200,
  data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
}
const EMPTY_LOG: Reply = { status: 200, data: { data: [], meta: { next_cursor: null } } }

function show(stats: Reply, log: Reply) {
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /me/stats': () => stats,
    'GET /me/rune-log': () => log,
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RuneLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

for (const [name, body] of [['an empty body', ''], ['an HTML body', '<!doctype html><p>x</p>']]) {
  it(`repro: ${name} for the log is a failed load`, async () => {
    show(STATS, { status: 200, data: body })
    expect(await screen.findByText('A naplót most nem sikerült betölteni.')).toBeTruthy()
  })

  it(`control: ${name} for the numbers leaves the page and the log standing`, async () => {
    show({ status: 200, data: body }, EMPTY_LOG)
    expect(await screen.findByText(/Még nincs/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Napló' })).toBeTruthy()
  })
}
