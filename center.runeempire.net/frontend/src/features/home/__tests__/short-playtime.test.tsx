/**
 * The overview rounded each day's seconds to whole minutes (Math.round(seconds / 60)), so a week whose only play is
 * under half a minute added up to 0 and the card said "Még nincs játékidőd
 * ezen a héten", while the streak beside it marked that day "beléptél".
 *
 * Happens when: the player was on the server for 20 seconds this week.
 */
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

beforeEach(() => {
  vi.stubEnv('TZ', 'Europe/Budapest')
  vi.useFakeTimers({ toFake: ['Date'] })
  // Wednesday 2026-11-11 20:00 in Budapest.
  vi.setSystemTime(new Date('2026-11-11T19:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('a week with a short session does not read as no playtime', async () => {
  const mondaySeconds = 20
  serve({
    '/me/stats': quietStats({
      playtime: { total_seconds: mondaySeconds, week: [mondaySeconds, 0, 0, 0, 0, 0, 0] },
      streak: { current: 0, best: 1, week: ['done', 'missed', 'pending', 'future', 'future', 'future', 'future'] },
    }),
  })
  renderAt('/')

  const playtime = await screen.findByRole('region', { name: 'Játékidő ezen a héten' })
  const total = await waitFor(() => within(playtime).getByText(/^Összesen:/))
  // The streak beside it says Monday was played.
  expect(screen.getByText('Hétfő (11.09): beléptél')).toBeTruthy()

  expect({
    total: total.textContent,
    emptyNotice: within(playtime).queryByText('Még nincs játékidőd ezen a héten') !== null,
  }).toEqual({ total: 'Összesen: 1 p', emptyNotice: false })
})
