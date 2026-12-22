/**
 * Regression tests. A seasonal rank still on sale never says that no time is left. It did twice: with exactly 24 hours
 * left the countdown showed "Még 00:00:00", and in the last minute its screen-reader name dropped the seconds ("Még 0 óra
 * 0 perc vásárolható").
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { getMock } from '@/test/getMock'
import { account, statsWith } from '@/test/shopper'

const stats = statsWith(50000)

/** RankResource sends whole seconds (toIso8601ZuluString). */
const SEASON_END = new Date('2026-12-26T23:00:00Z')
const DAY_MS = 86_400_000

const xmas = {
  group: 'karacsony',
  name: 'Karácsony',
  details: 'Szöveg.',
  gif_url: null,
  prefix_url: null,
  prices: [
    { days: 30, runes: 1500 },
    { days: 90, runes: 3900 },
  ],
  season_ends_at: '2026-12-26T23:00:00Z',
  color: null
}

beforeEach(() => {
  getMock.mockImplementation(async (url: string) => {
    if (url === '/auth/me') return { data: { data: account } }
    if (url === '/ranks') return { data: { data: [xmas] } }
    if (url === '/me/stats') return { data: { data: stats } }
    throw new Error(`unexpected GET ${url}`)
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** The page opened at this moment: useServerNow starts from it, the ranks arrive well before its first 1 s tick. */
async function cardAt(now: Date) {
  vi.useFakeTimers({ shouldAdvanceTime: true, now })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/rangok']}>
        <RanksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return screen.findByRole('article')
}

describe('a seasonal rank on its last day', { timeout: 15_000 }, () => {
  it('exactly 24 hours left does not show "Még 00:00:00"', async () => {
    const card = await cardAt(new Date(SEASON_END.getTime() - DAY_MS))

    // Harm: 24 hours left, the countdown says none.
    expect(within(card).queryByRole('timer')?.getAttribute('aria-label')).not.toBe('Még 0 óra 0 perc vásárolható')
    expect(card.textContent).not.toContain('00:00:00')
  })

  it('under 24 hours left ticks the countdown', async () => {
    const timer = within(await cardAt(new Date(SEASON_END.getTime() - DAY_MS + 1000))).getByRole('timer')

    expect(timer.getAttribute('aria-label')).toBe('Még 23 óra 59 perc vásárolható')
    expect(timer.textContent).toContain('23:59:59')
  })

  it('two hours left reads its hours and minutes', async () => {
    const card = await cardAt(new Date(SEASON_END.getTime() - 2 * 3_600_000))

    expect(within(card).getByRole('timer').getAttribute('aria-label')).toBe('Még 2 óra 0 perc vásárolható')
  })

  it('45 seconds left is read out in seconds, not as 0 hours 0 minutes', async () => {
    const card = await cardAt(new Date(SEASON_END.getTime() - 45_000))

    expect(card.textContent).toContain('00:00:45') // the visible countdown
    expect(within(card).getByRole('timer').getAttribute('aria-label')).toBe('Még 45 másodperc vásárolható')
  })
})
