/**
 * Regression test. The bug it guards against: the Napló asked again after a refusal ("Túl sok kérés"), against the
 * app's own rule for a 4xx: the second request counts toward the same limit, and the page kept loading a second longer.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { queryClient } from '@/queryClient'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const account = { uuid: 'u', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

afterEach(() => {
  cleanup()
  queryClient.clear()
})

/** How often the log is asked for until the page says that it did not come. */
async function requestsUntilTheError(log: Reply) {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/rune-log': () => log,
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <RuneLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('A naplót most nem sikerült betölteni.', {}, { timeout: 8000 })
  return calls.filter((call) => call === 'GET /me/rune-log').length
}

it('a refusal is not asked again', async () => {
  expect(await requestsUntilTheError({ status: 429, data: { code: 'too_many_requests', message: 'Túl sok kérés.' } })).toBe(1)
})

it('a server error is', async () => {
  expect(await requestsUntilTheError({ status: 503 })).toBeGreaterThan(1)
}, 10_000)
