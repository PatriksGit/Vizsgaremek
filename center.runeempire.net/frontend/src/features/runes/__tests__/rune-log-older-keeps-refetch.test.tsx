/**
 * Regression test (review 2026-12-18, A1-8). The bug it guards against:
 * the player comes back to the Napló after sending runes. "Régebbiek betöltése" pressed while the log is asked again
 * cancels that request (TanStack: fetchNextPage, cancelRefetch), so the newest movement never shows.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import type { RuneMovement } from '@/features/runes/api'
import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const credit = (id: string, at: string): RuneMovement => ({ id, kind: 'credit', amount: 200, balance_before: 800, balance_after: 1000, by: null, rank: null, at })
const sent: RuneMovement = { ...credit('new', '2026-12-18T10:00:00Z'), kind: 'sent', amount: -800, balance_before: 1000, balance_after: 200, by: 'Steve' }
const page = (data: RuneMovement[], next: string | null): Reply => ({ status: 200, data: { data, meta: { next_cursor: next } } })

/** The Napló seen once, then runes sent, then the Napló opened again: the fresh first page is still on its way. */
async function comeBackAfterATransfer() {
  stubBrowserApis()
  let newest = [credit('1', '2026-12-17T10:00:00Z')]
  let release: () => void = () => {}
  let hold = Promise.resolve()
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 200, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/rune-log': async (config) => {
      if ((config.params as { cursor?: string }).cursor) return page([credit('0', '2026-12-16T10:00:00Z')], null)
      await hold
      return page(newest, 'older')
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const open = () =>
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <RuneLogPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
  const first = open()
  await screen.findByRole('button', { name: 'Régebbiek betöltése' })
  first.unmount()

  newest = [sent, ...newest]
  hold = new Promise((resolve) => (release = resolve))
  open()
  await screen.findByRole('button', { name: 'Régebbiek betöltése' })
  await waitFor(() => expect(client.isFetching({ queryKey: ['rune-log'] })).toBe(1))
  return { release, idle: () => waitFor(() => expect(client.isFetching()).toBe(0)) }
}

const older = () => fireEvent.click(screen.getByRole('button', { name: 'Régebbiek betöltése' }))

afterEach(cleanup)

it('the transfer just made shows, also when the older ones were asked for meanwhile', async () => {
  const { release, idle } = await comeBackAfterATransfer()
  older()
  release()
  await idle()

  expect(screen.queryByText('Rúnát küldtél')).not.toBeNull()
})

it('it shows when the older ones are asked for after the fresh answer', async () => {
  const { release, idle } = await comeBackAfterATransfer()
  release()
  await idle()
  older()
  await idle()

  expect(screen.queryByText('Rúnát küldtél')).not.toBeNull()
})
