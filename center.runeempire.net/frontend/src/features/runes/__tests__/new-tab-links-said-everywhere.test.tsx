/**
 * Regression test (review 2026-12-19, A24-8). The bug it guards against:
 * a link that opens a new tab says so to a screen reader everywhere on the site, except in two places: the Napló's "Írj
 * nekünk Discordon" and the 2FA popup's store links.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { AppsStep } from '@/features/account/TwoFactorAppsStep'
import { AppFooter } from '@/features/app/AppFooter'
import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

/** The links that open a new tab without saying so. */
const silent = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('target') === '_blank')
    .filter((link) => !(link.getAttribute('aria-label') ?? link.textContent ?? '').includes('új lapon nyílik'))

it('repro: the failed rank row sends the player to Discord and says it opens a new tab', async () => {
  const failed = {
    id: '1', kind: 'rank', amount: -200, balance_before: 1200, balance_after: 1000, by: null, at: '2026-12-10T19:36:22Z',
    rank: { group: 'dragon', name: 'Dragon', days: 30, status: 'failed' },
  }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: { uuid: 'u', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' } } }),
    'GET /me/rune-log': () => ({ status: 200, data: { data: [failed], meta: { next_cursor: null } } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RuneLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText(/A rangot nem kaptad meg/)
  expect(silent()).toHaveLength(0)
})

it('repro: the store links of the 2FA popup say they open a new tab', () => {
  render(<AppsStep />)
  expect(silent()).toHaveLength(0)
})

it("control: the footer's Discord link says it", () => {
  render(<AppFooter />, { wrapper: MemoryRouter })
  expect(screen.getAllByRole('link').some((link) => link.getAttribute('target') === '_blank')).toBe(true)
  expect(silent()).toHaveLength(0)
})
