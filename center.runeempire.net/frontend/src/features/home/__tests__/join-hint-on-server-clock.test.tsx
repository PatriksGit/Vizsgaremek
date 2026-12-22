/**
 * Regression test: the "new player" checks (the 7-day JoinCard and
 * the first-day greeting) counted the account's age on the VISITOR's clock (Date.now()), so a device clock days off
 * showed the join hint to an old player or hid it from a new one. They count against the server's moment, the stats'
 * Date header (answeredAt), like the week.
 *
 * Fakes only the edges: the API (answering with a Date header) and the clock.
 */
import { act, cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

/** Wednesday 18 November 2026, 12:00 in Budapest: the server's moment. */
const SERVER_NOW = new Date('2026-11-18T11:00:00Z')

beforeEach(() => {
  vi.stubEnv('TZ', 'Europe/Budapest')
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** The overview of an account made at `registered`, with the browser's clock at `clock`: is the join hint there, and the greeting. */
async function overview(registered: string, clock: Date) {
  const account = { uuid: 'u-newbie', username: 'newbie', display_name: 'Newbie', registered_at: registered }
  serve({ '/auth/me': account }, { date: SERVER_NOW.toUTCString() })
  vi.setSystemTime(clock)
  renderAt('/')
  await act(() => vi.advanceTimersByTimeAsync(100))
  return {
    // The JoinCard is the region labelled by its title, #join-title.
    joinHint: document.getElementById('join-title') !== null,
    greeting: screen.getByText(/^Üdv/).textContent,
  }
}

/** Three days before the server's moment: a new player. */
const THREE_DAYS_OLD = '2026-11-15T11:00:00Z'
/** Ten days before it: no longer new. */
const TEN_DAYS_OLD = '2026-11-08T11:00:00Z'
/** Two hours before it: the first day. */
const TWO_HOURS_OLD = '2026-11-18T09:00:00Z'

it('a new player sees the join hint even with a device clock a month ahead', async () => {
  expect(await overview(THREE_DAYS_OLD, new Date('2026-12-18T11:00:00Z'))).toEqual({ joinHint: true, greeting: 'Üdv újra a birodalomban,' })
}, 15_000)

it('an old player gets no join hint even with a device clock a week behind', async () => {
  expect(await overview(TEN_DAYS_OLD, new Date('2026-11-11T11:00:00Z'))).toEqual({ joinHint: false, greeting: 'Üdv újra a birodalomban,' })
}, 15_000)

it('a player on their first day is welcomed, not welcomed back, even with a device clock two days ahead', async () => {
  expect(await overview(TWO_HOURS_OLD, new Date('2026-11-20T11:00:00Z'))).toEqual({ joinHint: true, greeting: 'Üdv a birodalomban,' })
}, 15_000)

it('control: the device clock equals the server\'s', async () => {
  expect(await overview(THREE_DAYS_OLD, SERVER_NOW)).toEqual({ joinHint: true, greeting: 'Üdv újra a birodalomban,' })
  cleanup()
  expect(await overview(TEN_DAYS_OLD, SERVER_NOW)).toEqual({ joinHint: false, greeting: 'Üdv újra a birodalomban,' })
}, 15_000)
