import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAccount } from '@/features/auth/queries'
import type { ApiError } from '@/lib/api'
import { isRefusal } from '@/lib/refusal'

/**
 * The server ends a write within seconds, so after an hour the Napló surely shows whether it was made. The same request
 * is then a new wish: with the old id it would be answered as the old one, and nothing would be sent or bought.
 */
const KEPT_MS = 60 * 60 * 1000

/** The answer to a write whose balance is held, maybe by an earlier try of the same write (isRefusal). */
const BUSY_CODE = { purchases: 'ranks.purchase_busy', transfers: 'runes.transfer_busy' }

type Sent = { sentAt: number; tries: number }
const isRecent = ({ sentAt }: Sent) => Date.now() - sentAt < KEPT_MS

/**
 * The player's rune writes (rank purchases, transfers) that were sent, and nobody has told yet how they ended. The server
 * knows a write by its id, so the same one asked for again must be sent with the id kept here, or it is paid twice.
 *
 * Kept by account in the query cache, not in the page: the player may look at the Napló in between. And in the tab's
 * sessionStorage, so a page refresh does not forget them either; closing the tab does, and so does an hour (KEPT_MS).
 */
export function useUnanswered<Write extends { id: string }>(kind: 'purchases' | 'transfers') {
  const client = useQueryClient()
  const { data: account } = useAccount()
  const queryKey = ['unanswered', kind, account?.uuid]
  const storageKey = queryKey.join(':')
  // Never fetched: only send writes it.
  const { data = [] } = useQuery<(Write & Sent)[]>({
    queryKey,
    queryFn: skipToken,
    initialData: () => load(storageKey),
    staleTime: Infinity,
    gcTime: Infinity,
  })

  const kept = () => client.getQueryData<(Write & Sent)[]>(queryKey) ?? []
  const triesOf = (id: string) => kept().find((write) => write.id === id)?.tries ?? 0
  const others = (id: string) => kept().filter((write) => write.id !== id)
  const keep = (next: (Write & Sent)[]) => {
    client.setQueryData(queryKey, next)
    save(storageKey, next)
  }

  /**
   * Sends a write (`request`) and says how it ended: made, unknown (it is kept, to be sent again with its id), or the
   * server's refusal. `again`: an earlier try of it got no answer.
   */
  const send = async (write: Write, again: boolean, request: () => Promise<unknown>): Promise<'made' | 'unknown' | ApiError> => {
    const tries = triesOf(write.id) + 1
    keep([...others(write.id), { ...write, sentAt: Date.now(), tries }])
    let refusal: ApiError | null = null
    try {
      await request()
    } catch (error) {
      if (!isRefusal(error, again, BUSY_CODE[kind])) return 'unknown'
      refusal = error
    }
    // One sent after it (the player left and came back meanwhile) may end unknown, and is then sent once more: it stays.
    if (tries === triesOf(write.id)) keep(others(write.id))
    return refusal ?? 'made'
  }
  return { writes: data.filter(isRecent), send }
}

// Blocked site data makes sessionStorage throw: a refresh then forgets them, and everything else works.
function load(key: string) {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '[]')
  } catch {
    return []
  }
}

function save(key: string, writes: unknown[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(writes))
  } catch {
    // See load.
  }
}
