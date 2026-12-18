import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import { useAccount } from '@/features/auth/queries'
import { http, serverMoment } from '@/lib/api'
import { postData } from '@/lib/resource'

/** One rune movement of the player, as GET /api/me/rune-log sends it (the backend's FindRuneLog). */
export type RuneMovement = {
  id: string
  /** `purchase`: a shop in game; `other`: a kind the backend does not know. */
  kind: 'credit' | 'debit' | 'purchase' | 'rank' | 'sent' | 'received' | 'set' | 'other'
  /** With its sign; null when only the balance after it is known. */
  amount: number | null
  balance_before: number | null
  balance_after: number
  /** The staff member who did it, or the other player of a payment made on the website; null when not known. */
  by: string | null
  /** The bought rank; null for every other kind, and when RuneWeb could not be read. */
  rank: { group: string; name: string; days: number | null; status: 'pending' | 'delivered' | 'failed' } | null
  at: string
}

/** One page, plus the server's moment of it (its Date header): the Napló says "Ma" on the server's day. */
type RuneLogPage = { data: RuneMovement[]; meta: { next_cursor: string | null }; answeredAt: number }

/** Every account's rune log query starts with it: a rank purchase or a transfer marks them old. */
export const runeLogKey = ['rune-log'] as const

/** The player's rune log, newest first, page by page. */
export function useRuneLog() {
  const { data: account } = useAccount()

  return useInfiniteQuery({
    queryKey: [...runeLogKey, account?.uuid],
    queryFn: async ({ pageParam }): Promise<RuneLogPage> => {
      const response = await http.get<Omit<RuneLogPage, 'answeredAt'>>('/me/rune-log', { params: pageParam === null ? {} : { cursor: pageParam } })
      return { ...response.data, answeredAt: serverMoment(response.headers?.date) }
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: Boolean(account),
    retry: 1,
  })
}

export type RuneTransfer = {
  /** A registered player's name, picked from the search. */
  recipient: string
  amount: number
  /** One per transfer. Sent again it is the same transfer: the server never moves the runes twice. */
  id: string
}

/** POST /api/me/rune-transfers: the runes are the other player's at once. */
export function useSendRunes() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: ({ recipient, amount, id }: RuneTransfer) => postData('/me/rune-transfers', { recipient, amount, transfer_id: id }),
    // Offline it fails at once. By default it would wait, and send whenever the connection comes back.
    networkMode: 'always',
    // Here, not on mutate(): the player may have left the page by the time it answers. A failure too: a lost answer may have been a transfer, and a refusal means this page showed an old balance.
    onSettled: () => {
      for (const queryKey of [['stats'], runeLogKey]) void client.invalidateQueries({ queryKey })
    },
  })
}
