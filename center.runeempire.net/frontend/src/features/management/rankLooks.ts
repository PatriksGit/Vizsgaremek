import { useCallback, useMemo } from 'react'

import { useRanks } from '@/features/ranks/api'

/** How a rank looks in the Management lists: the shop's name for it, its in-game prefix image and its colour. */
export type RankLook = { name: string; prefixUrl: string | null; color: string | null }

/**
 * A group's look, read from the shop's own list (useRanks: GET /api/ranks, key ['ranks'], cached 60 s), so the
 * Áttekintés, the Napló and the player page draw a rank like the shop does without a request of their own. undefined
 * while the list loads, when it failed, or when the shop sells no rank for the group (a staff group, a deleted rank).
 */
export function useRankLooks(): (group: string) => RankLook | undefined {
  const ranks = useRanks().data
  const looks = useMemo(
    () =>
      new Map<string, RankLook>(
        ranks?.map((rank) => [rank.group, { name: rank.name, prefixUrl: rank.prefixUrl, color: rank.color }] as const),
      ),
    [ranks],
  )
  return useCallback((group: string) => looks.get(group), [looks])
}
