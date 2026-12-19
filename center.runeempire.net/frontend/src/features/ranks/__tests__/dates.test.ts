import { describe, expect, it } from 'vitest'

import { addDays, seasonEndText, seasonLastDayText, seasonOver, timeLeft } from '@/features/ranks/dates'
import { ownershipOf } from '@/features/ranks/ownership'
import { budapestDay } from '@/lib/budapest'
import type { MyRank, Rank } from '@/features/ranks/api'

const dragon: Rank = { group: 'dragon', name: 'Dragon', details: '', gifUrl: null, prefixUrl: null, prices: [{ days: 30, runes: 1000 }], seasonEndsAt: null, color: null }
const NOW = new Date('2026-11-16T12:00:00Z')

describe('rank shop dates', () => {
  it('names the Budapest day, even late in the evening in UTC', () => {
    expect(budapestDay(new Date('2026-11-20T10:00:00Z'))).toBe('2026.11.20.')
    expect(budapestDay(new Date('2026-11-20T23:30:00Z'))).toBe('2026.11.21.')
  })

  it('adds 30 and 90 days', () => {
    expect(budapestDay(addDays(NOW, 30))).toBe('2026.12.16.')
    expect(budapestDay(addDays(NOW, 90))).toBe('2027.02.14.')
  })

  it('splits the time left into whole hours, minutes and seconds, never below zero', () => {
    expect(timeLeft(90_061_000)).toEqual({ hours: 25, minutes: 1, seconds: 1 })
    expect(timeLeft(-5000)).toEqual({ hours: 0, minutes: 0, seconds: 0 })
  })

  it('says what the player has of a rank', () => {
    const held: MyRank = { group: 'dragon', expires_at: '2026-11-20T12:00:00Z', permanent: false, pending: false, pending_permanent: false }
    const none = { until: null, permanent: false, pending: false, pendingPermanent: false, unknown: false }

    expect(ownershipOf(dragon, [held], NOW)).toEqual({ ...none, until: new Date('2026-11-20T12:00:00Z') })
    expect(ownershipOf(dragon, [{ ...held, group: 'mage' }], NOW)).toEqual(none)
    expect(ownershipOf(dragon, [{ ...held, expires_at: '2026-11-01T00:00:00Z' }], NOW)).toEqual(none)
    expect(ownershipOf(dragon, [{ ...held, expires_at: null, permanent: true }], NOW)).toEqual({ ...none, permanent: true })
    expect(ownershipOf(dragon, [{ ...held, expires_at: null, pending: true }], NOW)).toEqual({ ...none, pending: true })
    expect(ownershipOf(dragon, undefined, NOW)).toEqual({ ...none, unknown: true })
  })

  it('names the last day a seasonal rank sells, or the exact time when it does not end at midnight', () => {
    // 2026-12-27 00:00 Budapest: the 26th is the last full day.
    expect(seasonEndText('2026-12-26T23:00:00Z')).toBe('2026.12.26-ig')
    // 18:00 Budapest.
    expect(seasonEndText('2026-12-27T17:00:00Z')).toBe('2026.12.27. 18:00-ig')
  })

  it('writes a season last day the way the Management tag does, by the same instant rule', () => {
    // 2026-12-31 00:00 Budapest: the 30th is the last full day.
    expect(seasonLastDayText('2026-12-30T23:00:00Z')).toBe('2026. dec. 30-ig')
    // 18:00 Budapest: that day itself.
    expect(seasonLastDayText('2026-12-27T17:00:00Z')).toBe('2026. dec. 27-ig')
    expect(seasonLastDayText('10000-01-01T00:00:00+00:00')).toBe('—')
  })

  // Review 2026-11-23 (like home K4): Intl threw a RangeError on it, which took the whole rank page to the error page.
  it('writes the dash for a season end that cannot be read (a year after 9999, as Carbon writes it)', () => {
    expect(seasonEndText('10000-01-01T00:00:00+00:00')).toBe('—')
  })

  it('only a seasonal rank past its end is over', () => {
    expect(seasonOver(dragon, NOW)).toBe(false)
    const xmas = { ...dragon, seasonEndsAt: '2026-12-27T00:00:00+01:00' }
    expect(seasonOver(xmas, NOW)).toBe(false)
    expect(seasonOver(xmas, new Date('2026-12-26T23:00:00Z'))).toBe(true)
  })
})
