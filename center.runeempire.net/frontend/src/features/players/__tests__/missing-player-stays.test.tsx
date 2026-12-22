/**
 * Regression test. The bug it guards against:
 * "Nincs ilyen játékos" turned into that name's dashboard full of dashes whenever the missing player was asked about again:
 * the 404 query has no data, so TanStack makes it pending and clears its error while it asks.
 */
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query'
import { act, cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api'
import { quietStats, renderAt, serve, timesAsked } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const PAGE = '/jatekosok/PatrikT'
const STATS = '/players/PatrikT/stats'

/** The first answer; every later one waits for ever, so the page is read while it is asked again. */
function answerOnce(first: () => unknown) {
  serve({ [STATS]: () => (timesAsked(STATS) === 1 ? first() : new Promise(() => {})) })
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** The tab (or the network) goes away and comes back. */
async function away(manager: { set: (on: boolean) => void }) {
  await act(async () => manager.set(false))
  await act(async () => manager.set(true))
  await wait(50)
}
const focusTheTab = () => away({ set: (on) => focusManager.setFocused(on) })
const reconnect = () => away({ set: (on) => onlineManager.setOnline(on) })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

it.each([
  ['the tab gets the focus back', focusTheTab],
  ['the network comes back', reconnect],
  ['a minute passes', () => wait(61_000)],
])('the missing player page stays when %s', async (_name, trigger) => {
  answerOnce(() => {
    throw new ApiError(404, 'Nincs ilyen játékos.', {}, { code: 'players.not_found' })
  })
  renderAt(PAGE)
  await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })

  await trigger()

  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
  expect(timesAsked(STATS)).toBe(1)
})

it('Back to a missing player shows "Nincs ilyen játékos" at once', async () => {
  answerOnce(() => {
    throw new ApiError(404, 'Nincs ilyen játékos.', {}, { code: 'players.not_found' })
  })
  const client = new QueryClient()
  const first = renderAt(PAGE, client)
  await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })
  first.unmount()

  renderAt(PAGE, client)
  await wait(50)

  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
})

it.each([
  ['the tab gets the focus back', focusTheTab],
  ['the network comes back', reconnect],
  ['a minute passes', () => wait(0)],
])('control: an existing player is asked again when %s, the numbers staying', async (_name, trigger) => {
  answerOnce(() => ({ ...quietStats({ runes: 1250 }), name: 'PatrikT', registered_at: null }))
  renderAt(PAGE)
  await screen.findByText('1250')

  await wait(61_000) // stale by then
  await trigger()

  expect(timesAsked(STATS)).toBe(2)
  expect(screen.getByText('1250')).toBeTruthy()
})
