import { useInfiniteQuery } from '@tanstack/react-query'

import { useAccount } from '@/features/auth/queries'
import { http } from '@/lib/api'

/** One rune movement of the player, as GET /api/me/rune-log sends it (the backend's FindRuneLog). */
export type RuneMovement = {
  id: string
  /** `purchase`: a shop in game; `other`: a kind the backend does not know. */
  kind: 'credit' | 'debit' | 'purchase' | 'rank' | 'sent' | 'received' | 'set' | 'other'
  /** With its sign; null when only the balance after it is known. */
  amount: number | null
  balance_before: number | null
  balance_after: number
  /** The staff member who did it, or null. */
  by: string | null
  /** The bought rank; null for every other kind, and when RuneWeb could not be read. */
  rank: { group: string; name: string; days: number | null; status: 'pending' | 'delivered' | 'failed' } | null
  at: string
}

type RuneLogPage = { data: RuneMovement[]; meta: { next_cursor: string | null } }

/** Every account's rune log query starts with it: a rank purchase marks them old. */
export const runeLogKey = ['rune-log'] as const

/** The player's rune log, newest first, page by page. */
export function useRuneLog() {
  const { data: account } = useAccount()

  return useInfiniteQuery({
    queryKey: [...runeLogKey, account?.uuid],
    queryFn: async ({ pageParam }) =>
      (await http.get<RuneLogPage>('/me/rune-log', { params: pageParam === null ? {} : { cursor: pageParam } })).data,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: Boolean(account),
    retry: 1,
  })
}
