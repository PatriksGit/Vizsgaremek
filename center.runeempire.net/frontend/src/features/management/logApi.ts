import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'

import { http } from '@/lib/api'

import { handingOff, type ManagementAction } from './playersApi'

/** The Napló's filters: free text, an action kind, one player's entries (the player page's Előzmények). */
export type ActionsFilters = { q?: string; kind?: string; player?: string }

/** Every Napló query starts with it: a staff action invalidates them all (the Napló, a player's Előzmények). */
export const actionsKey = ['management', 'actions'] as const

type ActionsPage = { data: ManagementAction[]; meta: { next_cursor: string | null } }

/** The query string: only the filters that are set, then the next page's cursor. */
function actionsParams({ q, kind, player }: ActionsFilters, cursor: string | null) {
  return {
    ...(q && { q }),
    ...(kind && { kind }),
    ...(player && { player }),
    ...(cursor && { cursor }),
  }
}

/** GET /api/management/actions: the staff log, newest first, 25 a page by cursor ("Több"). */
export function useManagementActions(filters: ActionsFilters = {}) {
  const client = useQueryClient()
  return useInfiniteQuery({
    queryKey: [...actionsKey, filters],
    queryFn: ({ pageParam }) =>
      handingOff(client, async () => {
        const response = await http.get<ActionsPage>('/management/actions', { params: actionsParams(filters, pageParam) })
        return response.data
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    retry: false,
  })
}
