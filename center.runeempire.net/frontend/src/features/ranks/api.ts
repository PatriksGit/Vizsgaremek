import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { useMyQuery } from '@/features/home/api'
import { runeLogKey } from '@/features/runes/api'
import { getData, postData } from '@/lib/resource'

import { durationText } from './dates'

/** One way to buy a rank: how many days (null: for good, then it is the rank's only price), for how many runes. */
export type RankPrice = { days: number | null; runes: number }

/** A rank the shop sells (GET /api/ranks, from the database; Management's Gazdaság edits them). */
export type Rank = {
  /** The LuckPerms group it gives, as /api/me/stats names it in rank.group. */
  group: string
  name: string
  /** What the rank gives, as Markdown (RankDetailsDialog). */
  details: string
  gifUrl: string | null
  /** The in-game prefix image (the ItemsAdder glyph), or null. */
  prefixUrl: string | null
  /** The durations it sells for, shortest first (RankResource sends them so). */
  prices: RankPrice[]
  /** A seasonal rank sells until this time (ISO 8601); null for the rest. */
  seasonEndsAt: string | null
  /** The in-game colour (#RRGGBB, set with `/lp group <group> meta set color`), or null. */
  color: string | null
}

/** One rank as the API sends it (RankResource). */
export type RankResponse = {
  group: string
  name: string
  details: string
  gif_url: string | null
  prefix_url: string | null
  prices: RankPrice[]
  season_ends_at: string | null
  color: string | null
}

/** The wire shape to the app's: shared with the management rank editor. */
export function toRank(rank: RankResponse): Rank {
  return {
    group: rank.group,
    name: rank.name,
    details: rank.details,
    gifUrl: rank.gif_url,
    prefixUrl: rank.prefix_url,
    prices: rank.prices,
    seasonEndsAt: rank.season_ends_at,
    color: rank.color,
  }
}

async function fetchRanks(): Promise<Rank[]> {
  const ranks = await getData<RankResponse[]>('/ranks')
  return ranks.map(toRank)
}

/** The ranks on sale, in shop order. */
export function useRanks() {
  return useQuery({ queryKey: ['ranks'], queryFn: fetchRanks, staleTime: 60_000 })
}

/** A shop rank the player holds or has bought and not got yet (GET /api/me/ranks). */
export type MyRank = {
  group: string
  /** When the rank they have now runs out (ISO 8601); null for a permanent or a not yet given one. */
  expires_at: string | null
  permanent: boolean
  /** Bought, and the game has not given it yet: `expires_at` does not hold its days. */
  pending: boolean
  /** The one on its way was bought for good: it cannot be bought again. */
  pending_permanent: boolean
}

/**
 * The player's own shop ranks, every one of them (the stats name only the heaviest). Asked again every minute, so a
 * bought rank that has arrived in game shows without a page refresh.
 */
export const useMyRanks = () => useMyQuery('my-ranks', () => getData<MyRank[]>('/me/ranks'))

type RankPurchase = {
  rank: Pick<Rank, 'group' | 'name'>
  /** null: for good. */
  days: number | null
  /** The price the player said yes to: the server refuses another one. */
  price: number
  /** One per opened purchase popup. Sent again it is the same purchase: the server never charges it twice. */
  purchaseId: string
  /** Sent before, with no answer. */
  again: boolean
}

/** POST /api/ranks/{group}/purchase: takes the runes and orders the rank, which the game gives a little later. */
export function useBuyRank() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: ({ rank, days, price, purchaseId }: RankPurchase) =>
      postData(`/ranks/${encodeURIComponent(rank.group)}/purchase`, { days, price, purchase_id: purchaseId }),
    // Here, not on mutate(): the player may have left the page by the time it answers. It does not say the rank is
    // theirs already: the game gives it when it next takes the order.
    onSuccess: (_, { rank, days, again }) =>
      toast.success(
        `Megvetted: ${rank.name}, ${durationText(days)}. Hamarosan megkapod a szerveren.${again ? ' Összesen egyszer vontuk le az árát.' : ''}`,
      ),
    // A failure too: a lost answer may have been a purchase, and a refusal means this page showed something old.
    onSettled: () => {
      for (const queryKey of [['stats'], ['my-ranks'], ['ranks'], runeLogKey]) void client.invalidateQueries({ queryKey })
    },
  })
}
