import { budapestClock, budapestDay, budapestShortDay, dateOrDash, DAY_MS } from '@/lib/budapest'

import type { MyRank, Rank } from './api'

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

/** What the player has of one rank. */
export type Ownership = {
  /** When it runs out; null when they don't have it, or have it for good. */
  until: Date | null
  permanent: boolean
  /** Bought, but the game has not given it yet. */
  pending: boolean
  /** The player's ranks could not be read (or are on their way): the rest says "no" only for want of an answer. */
  unknown: boolean
}

/** What the player has of this rank, from GET /api/me/ranks (undefined: not read). */
export function ownershipOf(rank: Rank, mine: MyRank[] | undefined, now: Date): Ownership {
  const held = mine?.find((own) => own.group === rank.group)
  const until = held?.expires_at ? new Date(held.expires_at) : null
  return {
    until: until !== null && until > now ? until : null,
    permanent: held?.permanent ?? false,
    pending: held?.pending ?? false,
    unknown: mine === undefined,
  }
}

/** Whether buying it adds days to a rank they have, or have bought already. */
export function isExtending({ until, pending }: Ownership) {
  return until !== null || pending
}

/**
 * Until when a seasonal rank sells, as a fixed date: "2026.12.26-ig" when it
 * ends at Budapest midnight (the day before is the last full day), otherwise
 * "2026.12.27. 18:00-ig". A date that cannot be read is the dash, never a RangeError (review 2026-11-23, like K4).
 */
export function seasonEndText(endsAt: string) {
  return dateOrDash(endsAt, (end) => {
    const clock = budapestClock(end)
    if (clock === '00:00') return `${budapestDay(new Date(end.getTime() - 1000)).slice(0, -1)}-ig`
    return `${budapestDay(end)} ${clock}-ig`
  })
}

/**
 * The season's last day the way the Management's tag writes it: "2026. dec. 30-ig". The same instant rule as
 * seasonEndText: an end at exactly Budapest midnight is the day before (the stored end is the midnight after the last
 * day); any other end names its own day. Unreadable -> the dash.
 */
export function seasonLastDayText(endsAt: string) {
  return dateOrDash(endsAt, (end) => {
    const last = budapestClock(end) === '00:00' ? new Date(end.getTime() - 1000) : end
    return `${budapestShortDay(last).slice(0, -1)}-ig`
  })
}

/** Whether a seasonal rank's buying time is over. */
export function seasonOver(rank: Rank, now: Date) {
  return rank.seasonEndsAt !== null && now >= new Date(rank.seasonEndsAt)
}
