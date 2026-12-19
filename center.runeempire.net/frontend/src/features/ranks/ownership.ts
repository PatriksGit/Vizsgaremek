import type { MyRank, Rank } from './api'
import { seasonOver } from './dates'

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

/** Whether the rank has a line under its name: its season, until when it is the player's, a bought one on its way. */
export function hasStatus(rank: Rank, ownership: Ownership) {
  return rank.seasonEndsAt !== null || isExtending(ownership)
}
