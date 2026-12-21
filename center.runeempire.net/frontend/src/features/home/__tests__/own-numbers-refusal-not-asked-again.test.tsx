/**
 * The overview asked its own numbers once more after every failure, a refusal too: a 429 (asked too often) spent another
 * request of the limit that had just refused it. A 4xx does not change on its own (queryClient.ts); a server error may.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { HomePage } from '@/features/home/HomePage'
import { queryClient } from '@/queryClient'
import { installFakeBackend } from '@/test/fakeBackend'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const account = { uuid: 'uuid-anna', username: 'anna', display_name: 'Anna', registered_at: '2026-01-01T10:00:00Z' }

afterEach(() => {
  cleanup()
  queryClient.clear()
})

/** Opens the overview while /me/stats answers `status`, waits for the dashes and gives how often it was asked. */
async function timesAsked(status: number) {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/friends': () => ({ status: 200, data: { data: [] } }),
    'GET /me/stats': () => ({ status, data: { message: 'Most nem megy.', code: 'refused' } }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getByRole('list', { name: 'Statisztikák' }).textContent).toContain('most nem érhető el'))
  return calls.filter((call) => call === 'GET /me/stats').length
}

it('a refusal (429) is not asked again', async () => {
  expect(await timesAsked(429)).toBe(1)
})

it('a server error (503) is asked once more', async () => {
  expect(await timesAsked(503)).toBe(2)
})
