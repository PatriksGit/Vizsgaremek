/**
 * The Management's short dates (Task 20; the 2026-12-03 canvas): the list time ("Ma 12:56", "nov. 26. 10:48": "Ma"
 * when the moment and the server's now are the same Budapest day, else the short day and time; the year only when it
 * differs), the short day ("2026. aug. 2.") and the "until" day ("dec. 28-ig"). Budapest days whatever zone the browser
 * is in.
 */
import { afterEach, expect, it, vi } from 'vitest'

import { budapestDayAndTime, budapestRecent, budapestShortDay, budapestUntil, isBudapestToday } from '@/lib/budapest'

afterEach(() => {
  vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-03T10:00:00Z')

function check() {
  // 00:30 on 3 December in Budapest (UTC+1): the server's today.
  expect(isBudapestToday(new Date('2026-12-02T23:30:00Z'), NOW)).toBe(true)
  expect(budapestRecent(new Date('2026-12-02T23:30:00Z'), NOW)).toBe('Ma 0:30')
  // 23:30 on 2 December in Budapest: yesterday, so the short day and time.
  expect(isBudapestToday(new Date('2026-12-02T22:30:00Z'), NOW)).toBe(false)
  expect(budapestRecent(new Date('2026-12-02T22:30:00Z'), NOW)).toBe('dec. 2. 23:30')
}

it("today is decided on the server's day", () => {
  check()
  vi.stubEnv('TZ', 'America/New_York')
  check()
})

it('another year shows its year', () => {
  expect(budapestRecent(new Date('2025-11-26T09:48:00Z'), NOW)).toBe('2025. nov. 26. 10:48')
  expect(budapestRecent(new Date('2026-11-26T09:48:00Z'), NOW)).toBe('nov. 26. 10:48')
})

it("the list time's clock is the day-and-time formatter's own", () => {
  const halfPastMidnight = new Date('2026-12-02T23:30:00Z')
  expect(budapestDayAndTime(halfPastMidnight)).toBe('2026. dec. 3. 0:30')
  expect(budapestRecent(halfPastMidnight, NOW)).toBe('Ma 0:30')
})

it('the short day is the Budapest day', () => {
  expect(budapestShortDay(new Date('2026-08-02T10:00:00Z'))).toBe('2026. aug. 2.')
  // 00:30 on 3 December in Budapest, still 2 December in UTC.
  expect(budapestShortDay(new Date('2026-12-02T23:30:00Z'))).toBe('2026. dec. 3.')
  vi.stubEnv('TZ', 'America/New_York')
  expect(budapestShortDay(new Date('2026-12-02T23:30:00Z'))).toBe('2026. dec. 3.')
})

it('until a day: the year only in another year, an end at midnight is the day before', () => {
  expect(budapestUntil(new Date('2026-12-28T14:00:00Z'), NOW)).toBe('dec. 28-ig')
  expect(budapestUntil(new Date('2027-01-05T14:00:00Z'), NOW)).toBe('2027. jan. 5-ig')
  // A season stored as the Budapest midnight after its last day (2026-12-30 -> 2026-12-30 23:00 UTC).
  expect(budapestUntil(new Date('2026-12-30T23:00:00Z'), NOW)).toBe('dec. 30-ig')
  // Its last day in this year, though the midnight after it is in the next.
  expect(budapestUntil(new Date('2026-12-31T23:00:00Z'), NOW)).toBe('dec. 31-ig')
})
