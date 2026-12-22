/**
 * Regression test. The bug it guards against:
 * a profile opened while the backend was down for a moment, left, and opened again: the backend answers by then,
 * but nothing is asked, so the page shows only dashes for a minute more; each new visit starts that minute again.
 */
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api'
import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

let down = false

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  serve({
    '/players/PatrikT/stats': () => {
      if (down) throw new ApiError(503, 'A szerver most nem érhető el, próbáld újra később.')
      return { ...quietStats({ runes: 1234 }), name: 'PatrikT', registered_at: '2026-01-01T10:00:00Z' }
    },
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** One visit of the profile, `seconds` long. */
async function visit(client: QueryClient, seconds: number) {
  const page = renderAt('/jatekosok/PatrikT', client)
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
