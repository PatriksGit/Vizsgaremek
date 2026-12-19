import { budapestClock, budapestDay, budapestShortDay, dateOrDash, DAY_MS, endsAtMidnight, lastBudapestDay } from '@/lib/budapest'

import type { MyRank, Rank } from './api'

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

/** What the player has of one rank. */
export type Ownership = {
  /** When it runs out; null when they don't have it, or have it for good. */
  until: Date | null
  permanent: boolean
  /** Bought, but the game has not given it yet. */
  pending: boolean
  /** The one on its way was bought for good. */
  pendingPermanent: boolean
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
    pendingPermanent: held?.pending_permanent ?? false,
    unknown: mine === undefined,
  }
}

/** Whether the player has it for good, or has bought it for good: nothing is left to buy of it. */
export function isForGood({ permanent, pendingPermanent }: Ownership) {
  return permanent || pendingPermanent
}

/**
 * Whether the BuyBox ends in its button. A permanent rank the player has keeps it, switched off (owner, 2026-12-19); a
 * timed one they have for good, and one whose season is over, get a line in its place.
 */
export function hasBuyButton(rank: Rank, ownership: Ownership, now: Date) {
  return !seasonOver(rank, now) && (!isForGood(ownership) || rank.prices[0]?.days === null)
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
