/**
 * Review 2026-12-20, V4-5: the Napló's day headings are small labels, so they are in normal case like every other one
 * (owner, 2026-12-19): "Ma · 2026. december 3.", not "MA · 2026. DECEMBER 3." with wide letter spacing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementLogPage } from '@/features/management/ManagementLogPage'
import type { ManagementAction } from '@/features/management/logApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const row = (id: number, created_at: string): ManagementAction => ({
  id,
  action: 'email_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: `Player${id}`, type: 'player' },
  old_value: 'old@example.com',
  new_value: 'new@example.com',
  created_at,
})

it('writes the day headings in normal case, without letter spacing', async () => {
  installFakeBackend({
    'GET /management/actions': () => ({
      status: 200,
      headers: { date: 'Sat, 19 Dec 2026 12:00:00 GMT' },
      data: { data: [row(2, '2026-12-19T09:00:00Z'), row(1, '2026-12-03T09:00:00Z')], meta: { next_cursor: null } },
    }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/naplo']}>
        <ManagementLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  const headings = await screen.findAllByRole('heading', { level: 2 })
  expect(headings.map((heading) => heading.textContent)).toEqual(['Ma · 2026. december 19.', '2026. december 3.'])
  for (const heading of headings) expect(heading.className).not.toMatch(/tracking-|uppercase/)
})
