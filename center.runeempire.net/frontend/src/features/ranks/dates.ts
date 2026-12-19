import { budapestClock, budapestDay, budapestShortDay, dateOrDash, DAY_MS, endsAtMidnight, lastBudapestDay } from '@/lib/budapest'

import type { Rank } from './api'

/** How long a price gives the rank, inside a sentence: "30 nap", or "örökre" (null days). */
export function durationText(days: number | null) {
  return days === null ? 'örökre' : `${days} nap`
}

export function addDays(from: Date, days: number) {
  return new Date(from.getTime() + days * DAY_MS)
}

/** A countdown's parts (whole hours, so the last day reads 23:59:59 down); zero once the moment has passed. */
export function timeLeft(ms: number) {
  let left = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(left / 3600)
  left -= hours * 3600
  const minutes = Math.floor(left / 60)
  return { hours, minutes, seconds: left - minutes * 60 }
}

/**
 * Until when a seasonal rank sells, as a fixed date: "2026.12.26-ig" when it
 * ends at Budapest midnight (the day before is the last full day), otherwise
 * "2026.12.27. 18:00-ig". A date that cannot be read is the dash, never a RangeError (review 2026-11-23, like K4).
 */
export function seasonEndText(endsAt: string) {
  return dateOrDash(endsAt, (end) => {
    if (endsAtMidnight(end)) return `${budapestDay(lastBudapestDay(end)).slice(0, -1)}-ig`
    return `${budapestDay(end)} ${budapestClock(end)}-ig`
  })
}

/** The season's last day the way the Management's tag writes it: "2026. dec. 30-ig". Unreadable -> the dash. */
export function seasonLastDayText(endsAt: string) {
  return dateOrDash(endsAt, (end) => `${budapestShortDay(lastBudapestDay(end)).slice(0, -1)}-ig`)
}

/** Whether a seasonal rank's buying time is over. */
export function seasonOver(rank: Rank, now: Date) {
  return rank.seasonEndsAt !== null && now >= new Date(rank.seasonEndsAt)
}
